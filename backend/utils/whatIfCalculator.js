const { getCurrentIstMonth } = require("./dateIst");
const { calculateBudgetRunway } = require("./runwayCalculator");

/**
 * Pure math What-If Simulator.
 * Reuses calculateBudgetRunway() directly so daysRemaining, daysElapsed,
 * remainingBudget, and baseline runway stay 100% consistent with Daily Allowance.
 *
 * @param {object} params
 * @param {string} params.category - Expense category user wants to cut (e.g. "Food")
 * @param {number} params.reductionPercent - Reduction % between 0 and 100 (e.g. 20)
 * @param {number} params.categorySpent - Total INR spent in that category so far this month
 * @param {number} params.totalSpent - Total INR spent across all categories so far this month
 * @param {number} params.monthlyLimit - User's monthly budget in INR (0 if not set)
 * @param {string} [params.month] - Target "YYYY-MM" month (defaults to current IST month)
 * @param {Date} [params.referenceDate] - Injectable reference clock for deterministic tests
 * @returns {object} Baseline vs simulated burn rate, projected savings, and runway gain days
 */
function simulateCategoryWhatIf({
  category,
  reductionPercent,
  categorySpent,
  totalSpent,
  monthlyLimit,
  month = getCurrentIstMonth(),
  referenceDate = new Date(),
}) {
  // 1. Reuse calculateBudgetRunway() so daysRemaining (including today) & remainingBudget match Daily Allowance
  const baseline = calculateBudgetRunway({
    monthlyLimit,
    totalSpent,
    month,
    referenceDate,
  });

  // 2. Normalize spend and reduction % safely into clean numbers
  const spentTotal = Math.max(0, Number(totalSpent) || 0);
  const catSpent = Math.min(spentTotal, Math.max(0, Number(categorySpent) || 0));
  const reduction = Math.max(0, Math.min(100, Number(reductionPercent) || 0));
  const reductionRatio = reduction / 100;

  // 3. Compute this category's daily average spend so far using the exact same daysElapsed
  const categoryDailyAvgRaw = catSpent / baseline.daysElapsed;
  const dailySavingsRaw = categoryDailyAvgRaw * reductionRatio;

  const categoryDailyAvg = Number(categoryDailyAvgRaw.toFixed(2));
  const dailySavings = Number(dailySavingsRaw.toFixed(2));

  // Shared baseline snapshot returned in every response
  const baseFields = {
    month: baseline.month,
    category,
    reductionPercent: reduction,
    monthlyLimit: baseline.monthlyLimit,
    totalSpent: baseline.totalSpent,
    categorySpent: Number(catSpent.toFixed(2)),
    remainingBudget: baseline.remainingBudget,
    daysElapsed: baseline.daysElapsed,
    daysRemaining: baseline.daysRemaining,
    categoryDailyAvg,
    currentDailyBurnRate: baseline.dailyBurnRate,
    currentDaysLeft: baseline.daysLeft,
  };

  // 4. Case A: Month is already over (daysRemaining === 0 -> 0 future savings possible)
  if (baseline.daysRemaining <= 0) {
    return {
      ...baseFields,
      dailySavings: 0,
      projectedSavings: 0,
      newDailyBurnRate: baseline.dailyBurnRate,
      newDaysLeft: baseline.daysLeft,
      runwayGainDays: 0,
      status: "MONTH_ENDED",
      message: "This month has ended, so future category cuts cannot change remaining days.",
    };
  }

  // 5. Project money saved over remaining days (using unrounded daily savings to avoid drift)
  const projectedSavings = Number((dailySavingsRaw * baseline.daysRemaining).toFixed(2));
  const newBurnRaw = Math.max(
    0,
    (spentTotal - catSpent * reductionRatio) / baseline.daysElapsed
  );
  const newDailyBurnRate = Number(newBurnRaw.toFixed(2));

  // 6. Case B: Selected category has 0 spend so far
  if (catSpent <= 0) {
    return {
      ...baseFields,
      dailySavings: 0,
      projectedSavings: 0,
      newDailyBurnRate: baseline.dailyBurnRate,
      newDaysLeft: baseline.daysLeft,
      runwayGainDays: 0,
      status: "ZERO_CATEGORY_SPEND",
      message: `No spending in ${category} yet this month, so a ${reduction}% cut saves Rs 0.`,
    };
  }

  // 7. Case C: 0% reduction -> no change in burn rate or runway
  if (reduction === 0) {
    return {
      ...baseFields,
      dailySavings: 0,
      projectedSavings: 0,
      newDailyBurnRate: baseline.dailyBurnRate,
      newDaysLeft: baseline.daysLeft,
      runwayGainDays: 0,
      status: "NO_CHANGE",
      message: `0% reduction keeps ${category} spending and runway unchanged.`,
    };
  }

  // 8. Case D: Monthly budget not set -> still report projected savings, runway stays 0
  if (baseline.status === "NO_BUDGET") {
    return {
      ...baseFields,
      dailySavings,
      projectedSavings,
      newDailyBurnRate,
      newDaysLeft: 0,
      runwayGainDays: 0,
      status: "NO_BUDGET",
      message: `Cutting ${category} by ${reduction}% saves ~Rs ${projectedSavings} over ${baseline.daysRemaining} days. Set a budget to compute runway gain.`,
    };
  }

  // 9. Case E: Budget already exhausted/overspent -> savings still count, runway cannot extend from <= 0 balance
  if (baseline.status === "EXHAUSTED") {
    return {
      ...baseFields,
      dailySavings,
      projectedSavings,
      newDailyBurnRate,
      newDaysLeft: 0,
      runwayGainDays: 0,
      status: "EXHAUSTED",
      message: `Budget is already exhausted. Cutting ${category} by ${reduction}% reduces remaining spend by ~Rs ${projectedSavings}.`,
    };
  }

  // 10. Case F: 100% cut eliminates 100% of total burn rate (newBurnRaw === 0 -> avoid divide-by-zero)
  if (newBurnRaw <= 0) {
    return {
      ...baseFields,
      dailySavings,
      projectedSavings,
      newDailyBurnRate: 0,
      newDaysLeft: null, // Burn rate is Rs 0/day, so remaining budget would not run out
      runwayGainDays: null,
      status: "ZERO_PROJECTED_BURN",
      message: `A ${reduction}% cut on ${category} reduces daily burn to Rs 0/day and saves ~Rs ${projectedSavings} by month-end.`,
    };
  }

  // 11. Case G: Normal active simulation -> newDaysLeft = remainingBudget / newDailyBurnRate
  const newDaysLeft = Number((baseline.remainingBudget / newBurnRaw).toFixed(1));
  const baselineDays = typeof baseline.daysLeft === "number" ? baseline.daysLeft : 0;
  const runwayGainDays = Number((newDaysLeft - baselineDays).toFixed(1));

  return {
    ...baseFields,
    dailySavings,
    projectedSavings,
    newDailyBurnRate,
    newDaysLeft,
    runwayGainDays,
    status: "SIMULATED",
    message: `Cutting ${category} by ${reduction}% saves ~Rs ${projectedSavings} over ${baseline.daysRemaining} days and adds +${runwayGainDays} days to your runway.`,
  };
}

module.exports = {
  simulateCategoryWhatIf,
};
