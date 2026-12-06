const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { createApp } = require("../server");
const { calculateBudgetRunway } = require("../utils/runwayCalculator");

describe("Step 2 — $group Aggregation Summary, Insights & Budget Runway", () => {
  let mongod;
  let server;
  let baseUrl = "";
  let token = "";

  before(async () => {
    process.env.JWT_SECRET = "test_only_jwt_secret_for_step2_suite";
    mongod = await MongoMemoryServer.create();
    await mongoose.connect(mongod.getUri());

    const app = createApp();
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
    const addr = server.address();
    baseUrl = `http://127.0.0.1:${addr.port}`;

    const regRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: "Ananya",
        email: "ananya@college.edu",
        password: "password123",
      }),
    });
    const regData = await regRes.json();
    token = regData.token;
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

  it("1. Runway calculator handles zero spend (day 1), active burn, and overspent cases cleanly", () => {
    const decDay1 = new Date("2026-12-01T09:00:00.000+05:30");
    const zeroSpend = calculateBudgetRunway({
      monthlyLimit: 6000,
      totalSpent: 0,
      month: "2026-12",
      referenceDate: decDay1,
    });
    assert.equal(zeroSpend.dailyBurnRate, 0);
    assert.equal(zeroSpend.daysLeft, null);
    assert.equal(zeroSpend.remainingBudget, 6000);
    assert.equal(zeroSpend.status, "NO_SPEND_YET");

    const decDay6 = new Date("2026-12-06T14:00:00.000+05:30");
    const active = calculateBudgetRunway({
      monthlyLimit: 6000,
      totalSpent: 3000,
      month: "2026-12",
      referenceDate: decDay6,
    });
    assert.equal(active.dailyBurnRate, 500);
    assert.equal(active.remainingBudget, 3000);
    assert.equal(active.daysLeft, 6);
    assert.equal(active.estimatedExhaustionDate, "2026-12-12");
    assert.equal(active.status, "AT_RISK");

    const overspent = calculateBudgetRunway({
      monthlyLimit: 6000,
      totalSpent: 7200,
      month: "2026-12",
      referenceDate: decDay6,
    });
    assert.equal(overspent.dailyBurnRate, 1200);
    assert.equal(overspent.remainingBudget, -1200);
    assert.equal(overspent.overspentBy, 1200);
    assert.equal(overspent.daysLeft, 0);
    assert.equal(overspent.status, "EXHAUSTED");
  });

  it("2. Computes $group category totals and monthly bar series respecting IST bounds", async () => {
    const entries = [
      { amount: 1000, category: "Food", date: "2026-11-10", note: "Nov mess" },
      { amount: 1500, category: "Food", date: "2026-12-02", note: "Dec canteen" },
      // 2026-11-30T19:00Z = 2026-12-01 00:30 AM IST -> belongs to 2026-12 bucket
      { amount: 500, category: "Food", date: "2026-11-30T19:00:00.000Z", note: "Midnight snack" },
      { amount: 600, category: "Travel", date: "2026-12-05", note: "Metro pass" },
    ];

    for (const item of entries) {
      const res = await fetch(`${baseUrl}/api/expenses`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(item),
      });
      assert.equal(res.status, 201);
    }

    const sumRes = await fetch(`${baseUrl}/api/expenses/summary?month=2026-12`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(sumRes.status, 200);
    const summary = await sumRes.json();

    assert.equal(summary.month, "2026-12");
    assert.equal(summary.monthTotal, 2600);
    assert.equal(summary.categoryTotals[0].category, "Food");
    assert.equal(summary.categoryTotals[0].total, 2000);
    assert.equal(summary.categoryTotals[1].category, "Travel");
    assert.equal(summary.categoryTotals[1].total, 600);

    assert.equal(summary.monthlyTotals.length, 6);
    const novEntry = summary.monthlyTotals.find((m) => m.month === "2026-11");
    const decEntry = summary.monthlyTotals.find((m) => m.month === "2026-12");
    assert.equal(novEntry.total, 1000);
    assert.equal(decEntry.total, 2600);
  });

  it("3. Computes month-over-month insights and avoids divide-by-zero when previous spend is 0", async () => {
    const insRes = await fetch(`${baseUrl}/api/expenses/insights?month=2026-12`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(insRes.status, 200);
    const ins = await insRes.json();

    assert.equal(ins.currentMonth, "2026-12");
    assert.equal(ins.previousMonth, "2026-11");
    assert.equal(ins.currentTotal, 2600);
    assert.equal(ins.previousTotal, 1000);
    assert.equal(ins.overallDifference, 1600);
    assert.equal(ins.overallChangePercent, 160);

    const foodChange = ins.categoryChanges.find((c) => c.category === "Food");
    assert.equal(foodChange.changePercent, 100);

    // Travel had 0 in Nov and 600 in Dec -> changePercent must be null, not Infinity/NaN
    const travelChange = ins.categoryChanges.find((c) => c.category === "Travel");
    assert.equal(travelChange.previousTotal, 0);
    assert.equal(travelChange.changePercent, null);
    assert.equal(travelChange.isNewCategorySpend, true);

    // Month whose previous month has 0 total spent overall (2026-11 vs 2026-10)
    const zeroPrevRes = await fetch(`${baseUrl}/api/expenses/insights?month=2026-11`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const zeroPrev = await zeroPrevRes.json();
    assert.equal(zeroPrev.previousTotal, 0);
    assert.equal(zeroPrev.overallChangePercent, null);
    assert.equal(zeroPrev.overallStatus, "new_spend");
  });

  it("4. Saves monthly budget (PUT /api/budget) and returns live DB runway (GET /api/budget)", async () => {
    const putRes = await fetch(`${baseUrl}/api/budget`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ month: "2026-12", monthlyLimit: 5000 }),
    });
    assert.equal(putRes.status, 200);
    const putData = await putRes.json();
    assert.equal(putData.budget.monthlyLimit, 5000);
    assert.equal(putData.totalSpent, 2600);
    assert.equal(putData.runway.remainingBudget, 2400);

    const getRes = await fetch(`${baseUrl}/api/budget?month=2026-12`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    assert.equal(getRes.status, 200);
    const getData = await getRes.json();
    assert.equal(getData.budget.monthlyLimit, 5000);
    assert.equal(getData.totalSpent, 2600);
    assert.equal(getData.runway.remainingBudget, 2400);
  });
});
