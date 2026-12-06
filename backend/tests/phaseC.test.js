const { describe, it, before, after, beforeEach } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { createApp } = require("../server");
const { resetAiRateLimit } = require("../routes/aiRoutes");

function jsonRequest(port, path, { method = "GET", token = "", body = null } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {};
    if (payload) {
      headers["Content-Type"] = "application/json";
      headers["Content-Length"] = Buffer.byteLength(payload);
    }
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const req = http.request(
      { host: "127.0.0.1", port, path, method, headers },
      (res) => {
        let raw = "";
        res.on("data", (chunk) => {
          raw += chunk;
        });
        res.on("end", () => {
          resolve({
            status: res.statusCode,
            body: raw ? JSON.parse(raw) : {},
          });
        });
      }
    );
    req.on("error", reject);
    if (payload) req.write(payload);
    req.end();
  });
}

describe("Phase C — POST /api/ai/suggestions (Mocked Gemini API)", () => {
  let mongod;
  let server;
  let port = 0;
  let token = "";
  let tokenUser2 = "";

  const secretUserName = "AmanSecretName";
  const secretUserEmail = "aman.private@college.edu";
  const secretExpenseNote = "Private secret canteen note 9876";

  before(async () => {
    process.env.JWT_SECRET = "test_only_jwt_secret_for_phaseC_suite";
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());
    server = http.createServer(createApp());
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    port = server.address().port;

    const r1 = await jsonRequest(port, "/api/auth/register", {
      method: "POST",
      body: { name: secretUserName, email: secretUserEmail, password: "password123" },
    });
    token = r1.body.token;

    const r2 = await jsonRequest(port, "/api/auth/register", {
      method: "POST",
      body: { name: "SecondUser", email: "user2@college.edu", password: "password123" },
    });
    tokenUser2 = r2.body.token;

    await jsonRequest(port, "/api/budget", {
      method: "PUT",
      token,
      body: { month: "2026-12", monthlyLimit: 7000 },
    });
    await jsonRequest(port, "/api/expenses", {
      method: "POST",
      token,
      body: {
        amount: 2100,
        category: "Food",
        date: "2026-12-04",
        note: secretExpenseNote,
      },
    });
  });

  beforeEach(() => {
    resetAiRateLimit();
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;
  });

  after(async () => {
    delete process.env.AI_API_KEY;
    delete process.env.AI_MODEL;
    if (server) await new Promise((resolve) => server.close(resolve));
    await mongoose.disconnect();
    if (mongod) await mongod.stop();
  });

  it("1. Returns 503 with friendly message when AI_API_KEY or AI_MODEL is missing", async (t) => {
    let called = false;
    t.mock.method(globalThis, "fetch", async () => {
      called = true;
      return new Response("{}", { status: 200 });
    });

    const missingBoth = await jsonRequest(port, "/api/ai/suggestions", {
      method: "POST",
      token,
      body: { month: "2026-12" },
    });
    assert.equal(missingBoth.status, 503);
    assert.equal(missingBoth.body.error, "suggestions abhi available nahi");
    assert.equal(called, false);

    // Also reject placeholder env values without calling external API
    process.env.AI_API_KEY = "your_gemini_api_key_here";
    process.env.AI_MODEL = "custom-test-model";
    const placeholderRes = await jsonRequest(port, "/api/ai/suggestions", {
      method: "POST",
      token,
      body: { month: "2026-12" },
    });
    assert.equal(placeholderRes.status, 503);
    assert.equal(placeholderRes.body.error, "suggestions abhi available nahi");
    assert.equal(called, false);
  });

  it("2. Calls official Gemini format with x-goog-api-key and sends ONLY aggregate numbers (no PII/notes)", async (t) => {
    process.env.AI_API_KEY = "fake_test_api_key_value";
    process.env.AI_MODEL = "test-model-from-env";

    let capturedUrl = "";
    let capturedHeaders = null;
    let capturedBodyText = "";

    t.mock.method(globalThis, "fetch", async (url, options) => {
      capturedUrl = String(url);
      capturedHeaders = options?.headers || {};
      capturedBodyText = String(options?.body || "");

      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: "1. Food spend Rs 2100 hai, mess meals prefer karo.\n2. Daily limit ke andar raho.\n3. Extra snacks cut karo.",
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const res = await jsonRequest(port, "/api/ai/suggestions", {
      method: "POST",
      token,
      body: { month: "2026-12" },
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.remainingToday, 4);
    assert.equal(res.body.suggestions.length, 3);

    // Official Gemini endpoint & x-goog-api-key header check
    assert.equal(
      capturedUrl,
      "https://generativelanguage.googleapis.com/v1beta/models/test-model-from-env:generateContent"
    );
    assert.equal(capturedUrl.includes("fake_test_api_key_value"), false);
    assert.equal(capturedHeaders["x-goog-api-key"], "fake_test_api_key_value");

    // Privacy check: prompt must contain Hinglish prompt + aggregate numbers, NEVER name/email/notes
    assert.ok(capturedBodyText.includes("Neeche diye numbers hi use karo"));
    assert.ok(capturedBodyText.includes("2100"));
    assert.equal(capturedBodyText.includes(secretUserName), false);
    assert.equal(capturedBodyText.includes(secretUserEmail), false);
    assert.equal(capturedBodyText.includes(secretExpenseNote), false);
  });

  it("3. Returns 503 safely without crashing when Gemini API fails or times out", async (t) => {
    process.env.AI_API_KEY = "fake_test_api_key_value";
    process.env.AI_MODEL = "test-model-from-env";

    t.mock.method(globalThis, "fetch", async () => {
      return new Response(JSON.stringify({ error: { message: "Upstream failure" } }), {
        status: 500,
      });
    });

    const apiErrRes = await jsonRequest(port, "/api/ai/suggestions", {
      method: "POST",
      token,
      body: { month: "2026-12" },
    });
    assert.equal(apiErrRes.status, 503);
    assert.equal(apiErrRes.body.error, "suggestions abhi available nahi");

    t.mock.method(globalThis, "fetch", async () => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    });

    const timeoutRes = await jsonRequest(port, "/api/ai/suggestions", {
      method: "POST",
      token,
      body: { month: "2026-12" },
    });
    assert.equal(timeoutRes.status, 503);
    assert.equal(timeoutRes.body.error, "suggestions abhi available nahi");
  });

  it("4. Enforces per-user rate limit of 5 requests per IST day (returns 429 on 6th)", async (t) => {
    process.env.AI_API_KEY = "fake_test_api_key_value";
    process.env.AI_MODEL = "test-model-from-env";

    t.mock.method(globalThis, "fetch", async () => {
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "1. Tip one\n2. Tip two\n3. Tip three" }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    for (let i = 1; i <= 5; i++) {
      const ok = await jsonRequest(port, "/api/ai/suggestions", {
        method: "POST",
        token,
        body: { month: "2026-12" },
      });
      assert.equal(ok.status, 200);
      assert.equal(ok.body.remainingToday, 5 - i);
    }

    const blocked6th = await jsonRequest(port, "/api/ai/suggestions", {
      method: "POST",
      token,
      body: { month: "2026-12" },
    });
    assert.equal(blocked6th.status, 429);
    assert.equal(blocked6th.body.remainingToday, 0);

    // Different user still has separate 5/day allowance
    const user2Ok = await jsonRequest(port, "/api/ai/suggestions", {
      method: "POST",
      token: tokenUser2,
      body: { month: "2026-12" },
    });
    assert.equal(user2Ok.status, 200);
    assert.equal(user2Ok.body.remainingToday, 4);
  });
});
