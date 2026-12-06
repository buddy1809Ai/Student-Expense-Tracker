const { describe, it } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const {
  calculateDailyAllowance,
  calculateBudgetRunway,
} = require("../utils/runwayCalculator");
const Expense = require("../models/Expense");

describe("Phase A — Cleanup & Daily Allowance Edge Cases", () => {
  it("1. Confirms CSV files/dependencies and Expense.source field are removed cleanly", () => {
    const csvParserPath = path.join(__dirname, "..", "utils", "csvParser.js");
    assert.equal(fs.existsSync(csvParserPath), false);
    assert.equal(Expense.schema.path("source"), undefined);

    const pkg = require("../package.json");
    assert.equal(pkg.dependencies["csv-parse"], undefined);
  });

  it("2. Computes (remainingBudget / daysRemaining) daily allowance during an active month", () => {
    const dec6 = new Date("2026-12-06T12:00:00.000+05:30");
    // Dec has 31 days; on Dec 6 there are 26 days left including today (31 - 6 + 1)
    const runway = calculateBudgetRunway({
      monthlyLimit: 5200,
      totalSpent: 2600,
      month: "2026-12",
      referenceDate: dec6,
    });

    assert.equal(runway.daysRemaining, 26);
    assert.equal(runway.remainingBudget, 2600);
    assert.equal(runway.dailyAllowance, 100);
  });

  it("3. Returns 0 daily allowance when month is finished (daysRemaining === 0)", () => {
    const dec6 = new Date("2026-12-06T12:00:00.000+05:30");
    const pastMonthRunway = calculateBudgetRunway({
      monthlyLimit: 5000,
      totalSpent: 2000,
      month: "2026-11",
      referenceDate: dec6,
    });

    assert.equal(pastMonthRunway.daysRemaining, 0);
    assert.equal(pastMonthRunway.dailyAllowance, 0);

    // Direct helper check for explicit daysRemaining = 0
    assert.equal(
      calculateDailyAllowance({ monthlyLimit: 5000, remainingBudget: 3000, daysRemaining: 0 }),
      0
    );
  });

  it("4. Returns 0 daily allowance when budget is exhausted or not set", () => {
    const dec6 = new Date("2026-12-06T12:00:00.000+05:30");

    const exhausted = calculateBudgetRunway({
      monthlyLimit: 3000,
      totalSpent: 3500,
      month: "2026-12",
      referenceDate: dec6,
    });
    assert.equal(exhausted.status, "EXHAUSTED");
    assert.equal(exhausted.dailyAllowance, 0);

    const noBudget = calculateBudgetRunway({
      monthlyLimit: 0,
      totalSpent: 1200,
      month: "2026-12",
      referenceDate: dec6,
    });
    assert.equal(noBudget.status, "NO_BUDGET");
    assert.equal(noBudget.dailyAllowance, 0);
  });
});
