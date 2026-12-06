const mongoose = require("mongoose");
const Expense = require("../models/Expense");
const Budget = require("../models/Budget");
const { getIstMonthRange, shiftMonthString } = require("./dateIst");
const { calculateBudgetRunway } = require("./runwayCalculator");

/**
 * Shared MongoDB aggregation helper to compute category-wise totals inside an IST date range.
 */
async function aggregateCategoryTotals(userId, startDate, endDate) {
  // Aggregation pipelines do not auto-cast strings inside $match, so convert userId to ObjectId
  const ownerObjectId = new mongoose.Types.ObjectId(userId);

  return Expense.aggregate([
    // Line 1 ($match): Keep only this user's expenses falling inside the IST [start, end) window
    {
      $match: {
        userId: ownerObjectId,
        date: { $gte: startDate, $lt: endDate },
      },
    },
    // Line 2 ($group): Bucket documents by "$category", sum their rupee amounts, and count entries
    {
      $group: {
        _id: "$category", // Output _id becomes each category name (e.g. "Food", "Travel")
        total: { $sum: "$amount" }, // Add up rupees spent in that category
        count: { $sum: 1 }, // Count transactions in each category
      },
    },
    // Line 3 ($sort): Order categories from highest total spend to lowest
    { $sort: { total: -1 } },
    // Line 4 ($project): Rename _id to category and round totals cleanly to 2 decimal places
    {
      $project: {
        _id: 0,
        category: "$_id",
        total: { $round: ["$total", 2] },
        count: 1,
      },
    },
  ]);
}

/**
 * Computes category-wise Pie data and 6-month IST Bar data for a user.
 */
async function getMonthSummaryData(userId, month) {
  const monthRange = getIstMonthRange(month);
  if (!monthRange) return null;

  const categoryTotals = await aggregateCategoryTotals(
    userId,
    monthRange.start,
    monthRange.end
  );
  const monthTotal = Number(
    categoryTotals.reduce((sum, item) => sum + item.total, 0).toFixed(2)
  );

  const windowMonths = [];
  for (let offset = -5; offset <= 0; offset++) {
    windowMonths.push(shiftMonthString(month, offset));
  }
  const windowStartRange = getIstMonthRange(windowMonths[0]);
  const ownerObjectId = new mongoose.Types.ObjectId(userId);

  const monthlyRows = await Expense.aggregate([
    // Filter user's expenses across the 6-month IST date window
    {
      $match: {
        userId: ownerObjectId,
        date: { $gte: windowStartRange.start, $lt: monthRange.end },
      },
    },
    // Group by "YYYY-MM" computed strictly in Asia/Kolkata (+05:30) timezone
    {
      $group: {
        _id: {
          $dateToString: {
            format: "%Y-%m",
            date: "$date",
            timezone: "Asia/Kolkata",
          },
        },
        total: { $sum: "$amount" },
      },
    },
    // Sort months chronologically ascending
    { $sort: { _id: 1 } },
  ]);

  const monthlyMap = new Map(
    monthlyRows.map((row) => [row._id, Number(row.total.toFixed(2))])
  );
  const monthlyTotals = windowMonths.map((m) => ({
    month: m,
    total: monthlyMap.get(m) || 0,
  }));

  return {
    month,
    monthTotal,
    categoryTotals,
    monthlyTotals,
  };
}

/**
 * Compares current month vs previous month category totals without divide-by-zero errors.
 */
async function getMonthInsightsData(userId, currentMonth) {
  const currentRange = getIstMonthRange(currentMonth);
  if (!currentRange) return null;

  const previousMonth = shiftMonthString(currentMonth, -1);
  const previousRange = getIstMonthRange(previousMonth);

  const [currentRows, previousRows] = await Promise.all([
    aggregateCategoryTotals(userId, currentRange.start, currentRange.end),
    aggregateCategoryTotals(userId, previousRange.start, previousRange.end),
  ]);

  const currentMap = new Map(currentRows.map((r) => [r.category, r.total]));
  const previousMap = new Map(previousRows.map((r) => [r.category, r.total]));

  const currentTotal = Number(
    currentRows.reduce((sum, r) => sum + r.total, 0).toFixed(2)
  );
  const previousTotal = Number(
    previousRows.reduce((sum, r) => sum + r.total, 0).toFixed(2)
  );
  const overallDifference = Number((currentTotal - previousTotal).toFixed(2));

  // Handle previousTotal === 0 cleanly to prevent divide-by-zero (Infinity / NaN)
  let overallChangePercent = 0;
  let overallStatus = "unchanged";
  if (previousTotal === 0) {
    if (currentTotal === 0) {
      overallChangePercent = 0;
      overallStatus = "no_spend";
    } else {
      overallChangePercent = null;
      overallStatus = "new_spend";
    }
  } else {
    overallChangePercent = Number(
      (((currentTotal - previousTotal) / previousTotal) * 100).toFixed(1)
    );
    overallStatus =
      overallChangePercent > 0
        ? "increased"
        : overallChangePercent < 0
        ? "decreased"
        : "unchanged";
  }

  const allCategories = new Set([...currentMap.keys(), ...previousMap.keys()]);
  const categoryChanges = Array.from(allCategories)
    .map((category) => {
      const curr = currentMap.get(category) || 0;
      const prev = previousMap.get(category) || 0;
      const difference = Number((curr - prev).toFixed(2));

      let changePercent = 0;
      let isNewCategorySpend = false;
      if (prev === 0) {
        if (curr > 0) {
          changePercent = null;
          isNewCategorySpend = true;
        }
      } else {
        changePercent = Number((((curr - prev) / prev) * 100).toFixed(1));
      }

      return {
        category,
        currentTotal: curr,
        previousTotal: prev,
        difference,
        changePercent,
        isNewCategorySpend,
      };
    })
    .sort((a, b) => Math.abs(b.difference) - Math.abs(a.difference));

  return {
    currentMonth,
    previousMonth,
    currentTotal,
    previousTotal,
    overallDifference,
    overallChangePercent,
    overallStatus,
    categoryChanges,
  };
}

/**
 * Fetches user's monthly budget + calculates spent total and runway/daily allowance.
 */
async function getMonthBudgetRunwayData(userId, month) {
  const range = getIstMonthRange(month);
  if (!range) return null;

  const ownerObjectId = new mongoose.Types.ObjectId(userId);
  const [budget, rows] = await Promise.all([
    Budget.findOne({ userId, month }),
    Expense.aggregate([
      {
        $match: {
          userId: ownerObjectId,
          date: { $gte: range.start, $lt: range.end },
        },
      },
      {
        $group: {
          _id: null,
          totalSpent: { $sum: "$amount" },
        },
      },
    ]),
  ]);

  const monthlyLimit = budget ? budget.monthlyLimit : 0;
  const totalSpent = rows.length > 0 ? Number(rows[0].totalSpent.toFixed(2)) : 0;
  const runway = calculateBudgetRunway({ monthlyLimit, totalSpent, month });

  return {
    budget: budget
      ? { id: String(budget._id), month: budget.month, monthlyLimit: budget.monthlyLimit }
      : { month, monthlyLimit: 0 },
    totalSpent,
    runway,
  };
}

module.exports = {
  aggregateCategoryTotals,
  getMonthSummaryData,
  getMonthInsightsData,
  getMonthBudgetRunwayData,
};
