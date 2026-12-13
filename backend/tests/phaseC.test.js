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

  it("2. Sends curated facts JSON-mode request with x-goog-api-key and no PII/missing-prev-month facts", async (t) => {
    process.env.AI_API_KEY = "fake_test_api_key_value";
    process.env.AI_MODEL = "test-model-from-env";

    let capturedUrl = "";
    let capturedHeaders = null;
    let capturedBodyText = "";

    const validTipsPayload = {
      tips: [
        { title: "Food Cut", text: "Is mahine Food par ₹2100 gaya; is hafte 20% kam karke mess meals lo." },
        { title: "Budget Pace", text: "Is mahine ₹7000 budget ka 30% use hua hai; bahar ke snacks skip karo." },
        { title: "What-If Save", text: "Food ko 20% kam karne par lagbhag ₹1209 bachega; chai-coffee hostel mein lo." },
      ],
    };

    t.mock.method(globalThis, "fetch", async (url, options) => {
      capturedUrl = String(url);
      capturedHeaders = options?.headers || {};
      capturedBodyText = String(options?.body || "");

      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [{ text: JSON.stringify(validTipsPayload) }],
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
    assert.equal(res.body.suggestions[0].title, "Food Cut");
    assert.ok(res.body.suggestions[0].text.includes("2100"));

    // Official Gemini endpoint & x-goog-api-key header check
    assert.equal(
      capturedUrl,
      "https://generativelanguage.googleapis.com/v1beta/models/test-model-from-env:generateContent"
    );
    assert.equal(capturedUrl.includes("fake_test_api_key_value"), false);
    assert.equal(capturedHeaders["x-goog-api-key"], "fake_test_api_key_value");

    // JSON mode generationConfig & prompt check
    const capturedJson = JSON.parse(capturedBodyText);
    assert.equal(capturedJson.generationConfig.responseMimeType, "application/json");
    assert.equal(capturedJson.generationConfig.responseSchema.type, "OBJECT");
    const promptSent = capturedJson.contents[0].parts[0].text;

    // Facts & rule checks: includes computed facts, skips unavailable previous-month fact, no PII
    assert.ok(promptSent.includes("Neeche diye facts hi use karo"));
    assert.ok(promptSent.includes("Har tip ek fact par based ho"));
    assert.ok(promptSent.includes("Facts (INR):"));
    assert.ok(promptSent.includes("2100"));
    assert.ok(promptSent.includes("30%"));
    assert.ok(promptSent.includes("20% kam karo"));
    assert.equal(promptSent.includes("Pichle mahine"), false);
    assert.equal(capturedBodyText.includes(secretUserName), false);
    assert.equal(capturedBodyText.includes(secretUserEmail), false);
    assert.equal(capturedBodyText.includes(secretExpenseNote), false);
  });

  it("3. Retries once on invalid JSON/intro/count, and returns 503 on repeated bad output or API fail", async (t) => {
    process.env.AI_API_KEY = "fake_test_api_key_value";
    process.env.AI_MODEL = "test-model-from-env";

    const validTipsJson = JSON.stringify({
      tips: [
        { title: "Food Cut", text: "Is mahine Food par ₹2100 gaya hai, is hafte bahar ka order skip karo." },
        { title: "Budget Pace", text: "Is mahine ₹7000 budget ka 30% use hua hai, extra snacks mat lo." },
        { title: "Daily Cap", text: "Is hafte daily allowance ke andar rehne ke liye hostel mess use karo." },
      ],
    });

    // 3a. Intro text before JSON triggers 1 retry and succeeds if 2nd response is valid JSON
    let retryOnceCalls = 0;
    t.mock.method(globalThis, "fetch", async () => {
      retryOnceCalls += 1;
      const text =
        retryOnceCalls === 1
          ? `Sure! Here are your tips:\n${validTipsJson}`
          : validTipsJson;
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const recoveredRes = await jsonRequest(port, "/api/ai/suggestions", {
      method: "POST",
      token,
      body: { month: "2026-12" },
    });
    assert.equal(retryOnceCalls, 2);
    assert.equal(recoveredRes.status, 200);
    assert.equal(recoveredRes.body.suggestions.length, 3);

    // 3b. Repeated intro text output returns 503 after 1 retry
    let introFailCalls = 0;
    t.mock.method(globalThis, "fetch", async () => {
      introFailCalls += 1;
      return new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: `Intro text here:\n${validTipsJson}` }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const introFailRes = await jsonRequest(port, "/api/ai/suggestions", {
      method: "POST",
      token,
      body: { month: "2026-12" },
    });
    assert.equal(introFailCalls, 2);
    assert.equal(introFailRes.status, 503);
    assert.equal(introFailRes.body.error, "suggestions abhi available nahi");

    // 3c. Wrong item count (not 3 items) returns 503 after 1 retry
    let wrongCountCalls = 0;
    t.mock.method(globalThis, "fetch", async () => {
      wrongCountCalls += 1;
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      tips: [{ title: "Only One", text: "Is mahine Food par ₹2100 gaya hai." }],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const wrongCountRes = await jsonRequest(port, "/api/ai/suggestions", {
      method: "POST",
      token,
      body: { month: "2026-12" },
    });
    assert.equal(wrongCountCalls, 2);
    assert.equal(wrongCountRes.status, 503);
    assert.equal(wrongCountRes.body.error, "suggestions abhi available nahi");

    // 3d. API fail (500) and timeout safely return 503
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

  it("4. Rejects banned vague phrases, retries once, and returns 503 if vague phrase persists", async (t) => {
    process.env.AI_API_KEY = "fake_test_api_key_value";
    process.env.AI_MODEL = "test-model-from-env";

    const vagueTipsJson = JSON.stringify({
      tips: [
        { title: "Food Spend", text: "Is mahine Food par ₹2100 hua hai, isko check karo." },
        { title: "Bills Spend", text: "Budget ₹7000 hai, dhyan rakho." },
        { title: "Save Plan", text: "Apna kharcha note karo." },
      ],
    });
    const cleanTipsJson = JSON.stringify({
      tips: [
        { title: "Food Cut", text: "Is mahine Food par ₹2100 gaya hai; is hafte 20% order kam karo." },
        { title: "Budget Pace", text: "Is mahine ₹7000 ka 30% use hua hai; tiffin pack karke le jao." },
        { title: "Snacks Skip", text: "Is hafte evening canteen coffee skip karke daily allowance bachao." },
      ],
    });

    // Vague first, valid on retry -> 200
    let vagueThenCleanCalls = 0;
    t.mock.method(globalThis, "fetch", async () => {
      vagueThenCleanCalls += 1;
      const text = vagueThenCleanCalls === 1 ? vagueTipsJson : cleanTipsJson;
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const recovered = await jsonRequest(port, "/api/ai/suggestions", {
      method: "POST",
      token,
      body: { month: "2026-12" },
    });
    assert.equal(vagueThenCleanCalls, 2);
    assert.equal(recovered.status, 200);
    assert.equal(recovered.body.suggestions.length, 3);

    // Vague on both attempts -> 503
    let repeatedVagueCalls = 0;
    t.mock.method(globalThis, "fetch", async () => {
      repeatedVagueCalls += 1;
      return new Response(
        JSON.stringify({ candidates: [{ content: { parts: [{ text: vagueTipsJson }] } }] }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      );
    });

    const failed = await jsonRequest(port, "/api/ai/suggestions", {
      method: "POST",
      token,
      body: { month: "2026-12" },
    });
    assert.equal(repeatedVagueCalls, 2);
    assert.equal(failed.status, 503);
    assert.equal(failed.body.error, "suggestions abhi available nahi");
  });

  it("5. Enforces per-user rate limit of 5 requests per IST day (returns 429 on 6th)", async (t) => {
    process.env.AI_API_KEY = "fake_test_api_key_value";
    process.env.AI_MODEL = "test-model-from-env";

    t.mock.method(globalThis, "fetch", async () => {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      tips: [
                        { title: "One", text: "Tip one within limit." },
                        { title: "Two", text: "Tip two within limit." },
                        { title: "Three", text: "Tip three within limit." },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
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
