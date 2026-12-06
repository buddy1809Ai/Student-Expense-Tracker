const { describe, it, before, after } = require("node:test");
const assert = require("node:assert/strict");
const http = require("node:http");
const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { createApp } = require("../server");
const { simulateCategoryWhatIf } = require("../utils/whatIfCalculator");

describe("Phase B — What-If Simulator Pure Logic & HTTP Route", () => {
  const dec10 = new Date("2026-12-10T14:00:00.000+05:30");

  it("1. Simulates worked example cleanly using identical daysRemaining & remainingBudget definitions", () => {
    const res = simulateCategoryWhatIf({
      category: "Food",
      reductionPercent: 25,
      categorySpent: 2000,
      totalSpent: 4000,
      monthlyLimit: 9000,
      month: "2026-12",
      referenceDate: dec10,
    });

    assert.equal(res.daysElapsed, 10);
    assert.equal(res.daysRemaining, 22); // Dec 10..31 inclusive (same as calculateDailyAllowance)
    assert.equal(res.remainingBudget, 5000);
    assert.equal(res.categoryDailyAvg, 200);
    assert.equal(res.dailySavings, 50);
    assert.equal(res.projectedSavings, 1100);
    assert.equal(res.currentDailyBurnRate, 400);
    assert.equal(res.newDailyBurnRate, 350);
    assert.equal(res.currentDaysLeft, 12.5);
    assert.equal(res.newDaysLeft, 14.3);
    assert.equal(res.runwayGainDays, 1.8);
    assert.equal(res.status, "SIMULATED");
  });

  it("2. Handles zero spend in category and 0% / 100% reductions safely (no divide-by-zero)", () => {
    const zeroCat = simulateCategoryWhatIf({
      category: "Shopping",
      reductionPercent: 30,
      categorySpent: 0,
      totalSpent: 4000,
      monthlyLimit: 9000,
      month: "2026-12",
      referenceDate: dec10,
    });
    assert.equal(zeroCat.status, "ZERO_CATEGORY_SPEND");
    assert.equal(zeroCat.projectedSavings, 0);
    assert.equal(zeroCat.runwayGainDays, 0);

    const zeroPct = simulateCategoryWhatIf({
      category: "Food",
      reductionPercent: 0,
      categorySpent: 2000,
      totalSpent: 4000,
      monthlyLimit: 9000,
      month: "2026-12",
      referenceDate: dec10,
    });
    assert.equal(zeroPct.status, "NO_CHANGE");
    assert.equal(zeroPct.projectedSavings, 0);
    assert.equal(zeroPct.runwayGainDays, 0);

    // 100% cut when other categories still burn money
    const partial100 = simulateCategoryWhatIf({
      category: "Food",
      reductionPercent: 100,
      categorySpent: 2000,
      totalSpent: 4000,
      monthlyLimit: 9000,
      month: "2026-12",
      referenceDate: dec10,
    });
    assert.equal(partial100.newDailyBurnRate, 200);
    assert.equal(partial100.newDaysLeft, 25);
    assert.equal(partial100.runwayGainDays, 12.5);

    // 100% cut when 100% of spending was in that single category -> burn drops to 0 cleanly
    const full100 = simulateCategoryWhatIf({
      category: "Food",
      reductionPercent: 100,
      categorySpent: 2000,
      totalSpent: 2000,
      monthlyLimit: 9000,
      month: "2026-12",
      referenceDate: dec10,
    });
    assert.equal(full100.newDailyBurnRate, 0);
    assert.equal(full100.newDaysLeft, null);
    assert.equal(full100.runwayGainDays, null);
    assert.equal(full100.status, "ZERO_PROJECTED_BURN");
  });

  it("3. Handles unset monthly budget and finished month edge cases", () => {
    const noBudget = simulateCategoryWhatIf({
      category: "Food",
      reductionPercent: 20,
      categorySpent: 2000,
      totalSpent: 4000,
      monthlyLimit: 0,
      month: "2026-12",
      referenceDate: dec10,
    });
    assert.equal(noBudget.status, "NO_BUDGET");
    assert.equal(noBudget.projectedSavings, 880);
    assert.equal(noBudget.runwayGainDays, 0);

    const monthEnded = simulateCategoryWhatIf({
      category: "Food",
      reductionPercent: 20,
      categorySpent: 2000,
      totalSpent: 4000,
      monthlyLimit: 9000,
      month: "2026-11",
      referenceDate: dec10,
    });
    assert.equal(monthEnded.daysRemaining, 0);
    assert.equal(monthEnded.projectedSavings, 0);
    assert.equal(monthEnded.runwayGainDays, 0);
    assert.equal(monthEnded.status, "MONTH_ENDED");
  });

  describe("GET /api/budget/whatif integration", () => {
    let mongod;
    let server;
    let baseUrl = "";
    let token = "";

    before(async () => {
      process.env.JWT_SECRET = "test_only_jwt_secret_for_phaseB_suite";
      mongod = await MongoMemoryServer.create();
      await mongoose.connect(mongod.getUri());
      server = http.createServer(createApp());
      await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
      baseUrl = `http://127.0.0.1:${server.address().port}`;

      const reg = await fetch(`${baseUrl}/api/auth/register`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: "Kabir",
          email: "kabir@college.edu",
          password: "password123",
        }),
      });
      token = (await reg.json()).token;
    });

    after(async () => {
      if (server) await new Promise((resolve) => server.close(resolve));
      await mongoose.disconnect();
      if (mongod) await mongod.stop();
    });

    it("4. Validates query params and simulates reduction on live MongoDB expenses and budget", async () => {
      const badCat = await fetch(`${baseUrl}/api/budget/whatif?category=InvalidCat&reduction=20`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      assert.equal(badCat.status, 400);

      await fetch(`${baseUrl}/api/budget`, {
        method: "PUT",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ month: "2026-12", monthlyLimit: 8000 }),
      });

      await fetch(`${baseUrl}/api/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ amount: 1200, category: "Food", date: "2026-12-03", note: "Canteen" }),
      });
      await fetch(`${baseUrl}/api/expenses`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ amount: 800, category: "Travel", date: "2026-12-04", note: "Auto" }),
      });

      const okRes = await fetch(
        `${baseUrl}/api/budget/whatif?category=Food&reduction=25&month=2026-12`,
        { headers: { Authorization: `Bearer ${token}` } }
      );
      assert.equal(okRes.status, 200);
      const { simulation } = await okRes.json();
      assert.equal(simulation.category, "Food");
      assert.equal(simulation.reductionPercent, 25);
      assert.equal(simulation.categorySpent, 1200);
      assert.equal(simulation.totalSpent, 2000);
      assert.equal(simulation.remainingBudget, 6000);
    });
  });
});
