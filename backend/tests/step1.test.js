const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { createApp } = require("../server");

describe("Step 1 — Models, Auth (JWT) & Expense CRUD", () => {
  let mongod;
  let server;
  let baseUrl = "";
  let tokenA = "";
  let tokenB = "";
  let createdExpenseId = "";

  before(async () => {
    process.env.JWT_SECRET = "test_only_jwt_secret_for_step1_suite";
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.disconnect();
    if (mongod) {
      await mongod.stop();
    }
  });

  it("1. Rejects password shorter than 8 chars and registers a student user cleanly", async () => {
    const shortRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Rohan",
        email: "rohan@college.edu",
        password: "1234567",
      }),
    });
    assert.equal(shortRes.status, 400);

    const okRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Rohan",
        email: "rohan@college.edu",
        password: "password123",
      }),
    });
    assert.equal(okRes.status, 201);
    const data = await okRes.json();
    assert.ok(data.token);
    assert.equal(data.user.email, "rohan@college.edu");
    assert.equal(data.user.passwordHash, undefined);
    tokenA = data.token;

    // Duplicate email rejected
    const dupRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Rohan 2",
        email: "ROHAN@college.edu",
        password: "password123",
      }),
    });
    assert.equal(dupRes.status, 409);
  });

  it("2. Authenticates login, rejects bad credentials/missing token, and returns /api/auth/me", async () => {
    const badLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "rohan@college.edu", password: "wrongpassword" }),
    });
    assert.equal(badLogin.status, 401);

    const goodLogin = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "rohan@college.edu", password: "password123" }),
    });
    assert.equal(goodLogin.status, 200);
    const loginData = await goodLogin.json();
    assert.ok(loginData.token);

    const noTokenMe = await fetch(`${baseUrl}/api/auth/me`);
    assert.equal(noTokenMe.status, 401);

    const meRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: `Bearer ${loginData.token}` },
    });
    assert.equal(meRes.status, 200);
    const meData = await meRes.json();
    assert.equal(meData.user.name, "Rohan");
    assert.equal(meData.user.passwordHash, undefined);
  });

  it("3. Creates expenses and filters accurately by IST (+05:30) month and category", async () => {
    const res1 = await fetch(`${baseUrl}/api/expenses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        amount: 120,
        category: "Food",
        date: "2026-12-01",
        note: "Mess lunch",
      }),
    });
    assert.equal(res1.status, 201);
    const d1 = await res1.json();
    assert.equal(d1.expense.dateIst, "2026-12-01");
    createdExpenseId = d1.expense.id;

    // 2026-11-30T19:00:00.000Z is 2026-12-01 00:30 AM IST -> belongs to Dec 2026 in IST
    const res2 = await fetch(`${baseUrl}/api/expenses`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({
        amount: 45,
        category: "Travel",
        date: "2026-11-30T19:00:00.000Z",
        note: "Late night metro",
      }),
    });
    assert.equal(res2.status, 201);
    const d2 = await res2.json();
    assert.equal(d2.expense.dateIst, "2026-12-01");

    const novRes = await fetch(`${baseUrl}/api/expenses?month=2026-11`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const novData = await novRes.json();
    assert.equal(novData.expenses.length, 0);

    const decRes = await fetch(`${baseUrl}/api/expenses?month=2026-12&category=Food`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const decData = await decRes.json();
    assert.equal(decData.expenses.length, 1);
    assert.equal(decData.expenses[0].note, "Mess lunch");
  });

  it("4. Updates and deletes own expenses while isolating other users' records", async () => {
    // Register second student
    const regB = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Priya",
        email: "priya@college.edu",
        password: "password123",
      }),
    });
    const dataB = await regB.json();
    tokenB = dataB.token;

    // User B cannot edit or delete User A's expense
    const forbiddenEdit = await fetch(`${baseUrl}/api/expenses/${createdExpenseId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenB}`,
      },
      body: JSON.stringify({ amount: 999 }),
    });
    assert.equal(forbiddenEdit.status, 404);

    // User A edits own expense
    const okEdit = await fetch(`${baseUrl}/api/expenses/${createdExpenseId}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${tokenA}`,
      },
      body: JSON.stringify({ amount: 150, category: "Education", note: "Notebook + pen" }),
    });
    assert.equal(okEdit.status, 200);
    const edited = await okEdit.json();
    assert.equal(edited.expense.amount, 150);
    assert.equal(edited.expense.category, "Education");

    // User A deletes own expense
    const okDelete = await fetch(`${baseUrl}/api/expenses/${createdExpenseId}`, {
      method: "DELETE",
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    assert.equal(okDelete.status, 200);

    const remainingRes = await fetch(`${baseUrl}/api/expenses`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const remainingData = await remainingRes.json();
    assert.equal(remainingData.expenses.length, 1);
  });

  it("5. Allows Vercel production origin and OPTIONS preflight with Authorization header", async () => {
    const vercelOrigin = "https://student-expense-tracker-two-lac.vercel.app";
    const preflightRes = await fetch(`${baseUrl}/api/expenses`, {
      method: "OPTIONS",
      headers: {
        Origin: vercelOrigin,
        "Access-Control-Request-Method": "GET",
        "Access-Control-Request-Headers": "authorization,content-type",
      },
    });
    assert.equal(preflightRes.status, 204);
    assert.equal(preflightRes.headers.get("access-control-allow-origin"), vercelOrigin);
    const allowedHeaders = (preflightRes.headers.get("access-control-allow-headers") || "").toLowerCase();
    assert.equal(allowedHeaders.includes("authorization"), true);
    assert.equal(allowedHeaders.includes("content-type"), true);

    const prevClientUrl = process.env.CLIENT_URL;
    let customServer;
    try {
      process.env.CLIENT_URL = "https://custom-preview.vercel.app/ , https://student-expense-tracker-two-lac.vercel.app/";
      customServer = http.createServer(createApp());
      await new Promise((resolve) => customServer.listen(0, "127.0.0.1", resolve));
      const customBase = `http://127.0.0.1:${customServer.address().port}`;

      const allowedRes = await fetch(`${customBase}/api/health`, {
        headers: { Origin: "https://custom-preview.vercel.app" },
      });
      assert.equal(allowedRes.status, 200);
      assert.equal(
        allowedRes.headers.get("access-control-allow-origin"),
        "https://custom-preview.vercel.app"
      );

      const blockedRes = await fetch(`${customBase}/api/health`, {
        headers: { Origin: "https://evil.example.com" },
      });
      assert.equal(blockedRes.headers.get("access-control-allow-origin"), null);
    } finally {
      if (customServer) {
        await new Promise((resolve) => customServer.close(resolve));
      }
      if (prevClientUrl === undefined) {
        delete process.env.CLIENT_URL;
      } else {
        process.env.CLIENT_URL = prevClientUrl;
      }
    }
  });
});
