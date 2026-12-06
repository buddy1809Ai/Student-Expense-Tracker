const {
  formatIstDate,
  getCurrentIstDay,
  getCurrentIstMonth,
  getDaysInMonth,
  parseIstDate,
} = require("./dateIst");

/**
 * Computes how much the student can safely spend per day for the remaining days of the month.
 * Formula: (remainingBudget) / (daysRemaining)
 */
function calculateDailyAllowance({ monthlyLimit, remainingBudget, daysRemaining }) {
  // 1. If monthly budget is not set (0 or missing), daily allowance is 0
  if (!Number.isFinite(monthlyLimit) || monthlyLimit <= 0) {
    return 0;
  }
  // 2. If month is already finished (0 days left), daily allowance is 0 (avoids divide-by-zero)
  if (!Number.isFinite(daysRemaining) || daysRemaining <= 0) {
    return 0;
  }
  // 3. If budget is exhausted or overspent (remaining <= 0), allowance is 0
  if (!Number.isFinite(remainingBudget) || remainingBudget <= 0) {
    return 0;
  }
  // 4. Otherwise spread remaining money evenly across remaining days
  return Number((remainingBudget / daysRemaining).toFixed(2));
}

/**
 * Pure math Budget Runway & Daily Allowance calculator for Indian students.
 *
 * @param {object} params
 * @param {number} params.monthlyLimit - User's monthly budget in INR (0 or missing if not set)
 * @param {number} params.totalSpent - Total INR spent in that month so far
 * @param {string} [params.month] - Target month in "YYYY-MM" (defaults to current IST month)
 * @param {Date} [params.referenceDate] - Current date/time reference (injectable for tests)
 * @returns {object} Runway summary with burn rate, daily allowance, remaining budget, daysLeft, exhaustion date, and status
 */
function calculateBudgetRunway({
  monthlyLimit,
  totalSpent,
  month = getCurrentIstMonth(),
  referenceDate = new Date(),
}) {
  // 1. Normalize input numbers safely so NaN/negative bugs cannot propagate
  const limit = Number(monthlyLimit) || 0;
  const spent = Math.max(0, Number(totalSpent) || 0);

  // 2. Find current IST calendar month and total days in the requested month
  const currentIstMonth = getCurrentIstMonth(referenceDate);
  const daysInMonth = getDaysInMonth(month);

  // 3. Compute elapsed days (min 1 for burn rate) and remaining days (including today!) in IST
  let daysElapsed = 1;
  let daysRemaining = daysInMonth;
  let anchorIstDateStr = `${month}-01`;

  if (month === currentIstMonth) {
    const todayNum = getCurrentIstDay(referenceDate);
    daysElapsed = Math.max(1, todayNum);
    // Include today in remaining days so student knows how much they can spend starting today
    daysRemaining = Math.max(0, daysInMonth - todayNum + 1);
    anchorIstDateStr = formatIstDate(referenceDate);
  } else if (month < currentIstMonth) {
    // Past month is over: all days elapsed, 0 days left
    daysElapsed = daysInMonth;
    daysRemaining = 0;
    anchorIstDateStr = `${month}-${String(daysInMonth).padStart(2, "0")}`;
  }

  // 4. Average spend per day so far (simple burn rate formula: totalSpent / daysElapsed)
  const dailyBurnRate = Number((spent / daysElapsed).toFixed(2));

  // 5. Case A: User has not set a positive monthly budget yet
  if (!Number.isFinite(limit) || limit <= 0) {
    return {
      month,
      monthlyLimit: 0,
      totalSpent: Number(spent.toFixed(2)),
      remainingBudget: 0,
      overspentBy: 0,
      daysElapsed,
      daysRemaining,
      daysInMonth,
      dailyBurnRate,
      dailyAllowance: 0,
      daysLeft: 0,
      estimatedExhaustionDate: null,
      willLastMonth: false,
      status: "NO_BUDGET",
      message: "Set a monthly budget to see your daily allowance and runway.",
    };
  }

  // 6. Calculate how much budget money is left (negative if user overspent)
  const remainingBudget = Number((limit - spent).toFixed(2));
  const overspentBy = spent > limit ? Number((spent - limit).toFixed(2)) : 0;

  // 7. Compute today's safe daily allowance (returns 0 if budget exhausted or month finished)
  const dailyAllowance = calculateDailyAllowance({
    monthlyLimit: limit,
    remainingBudget,
    daysRemaining,
  });

  // 8. Case B: Budget is already finished or exceeded (spent >= monthlyLimit)
  if (spent >= limit) {
    return {
      month,
      monthlyLimit: Number(limit.toFixed(2)),
      totalSpent: Number(spent.toFixed(2)),
      remainingBudget,
      overspentBy,
      daysElapsed,
      daysRemaining,
      daysInMonth,
      dailyBurnRate,
      dailyAllowance: 0,
      daysLeft: 0,
      estimatedExhaustionDate: null,
      willLastMonth: false,
      status: "EXHAUSTED",
      message:
        overspentBy > 0
          ? `Budget exceeded by Rs ${overspentBy}.`
          : "You have spent 100% of this month's budget.",
    };
  }

  // 9. Case C: Zero spend so far (e.g. first day of the month before spending anything)
  if (spent === 0) {
    return {
      month,
      monthlyLimit: Number(limit.toFixed(2)),
      totalSpent: 0,
      remainingBudget: Number(limit.toFixed(2)),
      overspentBy: 0,
      daysElapsed,
      daysRemaining,
      daysInMonth,
      dailyBurnRate: 0,
      dailyAllowance,
      daysLeft: null, // No depletion estimate when daily burn rate is 0 (avoids divide-by-zero / Infinity)
      estimatedExhaustionDate: null,
      willLastMonth: true,
      status: "NO_SPEND_YET",
      message:
        daysRemaining > 0
          ? `No expenses yet. You can spend Rs ${dailyAllowance}/day for the rest of the month.`
          : "Month is over with no expenses recorded.",
    };
  }

  // 10. Case D: Normal active burn (0 < spent < limit) -> daysLeft = remainingBudget / dailyBurnRate
  const daysLeft = Number((remainingBudget / dailyBurnRate).toFixed(1));

  // 11. Project the estimated calendar date by adding whole remaining days onto the IST anchor date
  const anchorDate = parseIstDate(anchorIstDateStr);
  const wholeDaysLeft = Math.floor(daysLeft);
  const projectedDate = new Date(anchorDate.getTime() + wholeDaysLeft * 24 * 60 * 60 * 1000);
  const estimatedExhaustionDate = formatIstDate(projectedDate);

  // 12. Compare estimated runway days against remaining days after today
  const remainingDaysAfterToday = Math.max(0, daysInMonth - daysElapsed);
  const willLastMonth = daysLeft >= remainingDaysAfterToday;
  const status = willLastMonth ? "ON_TRACK" : "AT_RISK";

  return {
    month,
    monthlyLimit: Number(limit.toFixed(2)),
    totalSpent: Number(spent.toFixed(2)),
    remainingBudget,
    overspentBy: 0,
    daysElapsed,
    daysRemaining,
    daysInMonth,
    dailyBurnRate,
    dailyAllowance,
    daysLeft,
    estimatedExhaustionDate,
    willLastMonth,
    status,
    message: `At Rs ${dailyBurnRate}/day, budget lasts ~${daysLeft} days (until ${estimatedExhaustionDate}).`,
  };
}

module.exports = {
  calculateDailyAllowance,
  calculateBudgetRunway,
};
