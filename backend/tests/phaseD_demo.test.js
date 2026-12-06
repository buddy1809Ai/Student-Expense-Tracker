const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { createApp } = require("../server");

function jsonRequest(port, path, { method = "GET", token = "", body = null } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {};
    if (payload) {
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = Buffer.byteLength(payload);
    }
    if (token) headers.Authorization = `Bearer ${token}`;

    const req = http.request(
      { host: "127.0.0.1", port, path, method, headers },
      (res) => {
        let raw = "";
        res.on("data", (c) => {
          raw += c;
        });
        res.on("end", () => {
          resolve({ status: res.statusCode, body: raw ? JSON.parse(raw) : {} });
        });
      }
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

describe("Phase D Demo Isolation — Read-only Demo Route & Zero External AI", () => {
  let mongod;
  let server;
  let port = 0;
  let realUserToken = "";
  let demoToken = "";
  let demoExpenseId = "";

  before(async () => {
    process.env.JWT_SECRET = "test_only_jwt_secret_for_demo_suite";
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    server = http.createServer(createApp());
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = server.address().port;

    // Create real user with real expense before triggering demo login/seed
    const reg = await jsonRequest(port, "/api/auth/register", {
      method: "POST",
      body: { name: "RealStudent", email: "real@college.edu", password: "password123" },
    });
    realUserToken = reg.body.token;

    const addReal = await jsonRequest(port, "/api/expenses", {
      method: "POST",
      token: realUserToken,
      body: { amount: 500, category: "Education", date: "2026-12-02", note: "Real textbook" },
    });
    assert.equal(addReal.status, 201);
  });

  after(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it("1. POST /api/auth/demo takes no input, seeds isolated demo user, and never touches real user data", async () => {
    const demoRes = await jsonRequest(port, "/api/auth/demo", {
      method: "POST",
      body: { email: "real@college.edu", name: "Hacker" },
    });
    assert.equal(demoRes.status, 200);
    assert.ok(demoRes.body.token);
    assert.equal(demoRes.body.user.email, "demo@student.local");
    assert.equal(demoRes.body.user.isDemo, true);
    demoToken = demoRes.body.token;

    const demoList = await jsonRequest(port, "/api/expenses", { token: demoToken });
    assert.equal(demoList.status, 200);
    assert.ok(demoList.body.expenses.length >= 20);
    demoExpenseId = demoList.body.expenses[0].id;

    // Real user data remains untouched
    const realList = await jsonRequest(port, "/api/expenses", { token: realUserToken });
    assert.equal(realList.status, 200);
    assert.equal(realList.body.expenses.length, 1);
    assert.equal(realList.body.expenses[0].note, "Real textbook");
  });

  it("2. Blocks demo account writes with 403 while allowing read-only analytics & sample AI tips without calling Gemini", async (t) => {
    let externalFetchCalled = false;
    t.mock.method(globalThis, "fetch", async () => {
      externalFetchCalled = true;
      return new Response("{}", { status: 200 });
    });

    const addBlocked = await jsonRequest(port, "/api/expenses", {
      method: "POST",
      token: demoToken,
      body: { amount: 99, category: "Food", date: "2026-12-06", note: "Should fail" },
    });
    assert.equal(addBlocked.status, 403);

    const editBlocked = await jsonRequest(port, `/api/expenses/${demoExpenseId}`, {
      method: "PUT",
      token: demoToken,
      body: { amount: 1 },
    });
    assert.equal(editBlocked.status, 403);

    const delBlocked = await jsonRequest(port, `/api/expenses/${demoExpenseId}`, {
      method: "DELETE",
      token: demoToken,
    });
    assert.equal(delBlocked.status, 403);

    const budgetBlocked = await jsonRequest(port, "/api/budget", {
      method: "PUT",
      token: demoToken,
      body: { monthlyLimit: 99999 },
    });
    assert.equal(budgetBlocked.status, 403);

    // Demo AI suggestions returns saved Hinglish tips without any external API call
    const aiRes = await jsonRequest(port, "/api/ai/suggestions", {
      method: "POST",
      token: demoToken,
      body: {},
    });
    assert.equal(aiRes.status, 200);
    assert.equal(aiRes.body.isDemoSample, true);
    assert.equal(aiRes.body.suggestions.length, 3);
    assert.equal(externalFetchCalled, false);
  });
});
