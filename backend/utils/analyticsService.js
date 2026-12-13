const mongoose = require("mongoose");
const Expense = require("../models/Expense");
const Budget = require("../models/Budget");
const { getIstMonthRange, shiftMonthString } = require("./dateIst");
const { calculateBudgetRunway } = require("./runwayCalculator");
const { simulateCategoryWhatIf } = require("./whatIfCalculator");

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

/**
 * Builds concise, factual statements strictly from existing analytics, runway, insights, and what-if helpers.
 * Omits unavailable metrics (such as budget % when unset or previous month % when previous month had zero spend).
 */
async function buildAiFactsData(userId, month) {
  const [summary, insights, budgetData] = await Promise.all([
    getMonthSummaryData(userId, month),
    getMonthInsightsData(userId, month),
    getMonthBudgetRunwayData(userId, month),
  ]);

  if (!summary || !insights || !budgetData) return null;

  const { runway } = budgetData;
  const facts = [];

  // 1. Month total spent and % of budget used (when budget is set)
  if (runway.monthlyLimit > 0) {
    const budgetUsedPercent = Math.round((runway.totalSpent / runway.monthlyLimit) * 100);
    facts.push(
      `Is mahine ab tak total ₹${runway.totalSpent} kharch hua hai, jo ₹${runway.monthlyLimit} monthly budget ka ${budgetUsedPercent}% hai (remaining budget ₹${runway.remainingBudget}).`
    );
  } else {
    facts.push(
      `Is mahine ab tak total ₹${runway.totalSpent} kharch hua hai (monthly budget abhi set nahi hai).`
    );
  }

  // 2. Top category and share % of total (only when there is spending)
  const topCat = summary.categoryTotals[0] || null;
  if (topCat && summary.monthTotal > 0) {
    const topSharePercent = Math.round((topCat.total / summary.monthTotal) * 100);
    facts.push(
      `Sabse badi category ${topCat.category} hai: is mahine ₹${topCat.total} (total spend ka ${topSharePercent}%).`
    );

    const secondCat = summary.categoryTotals[1] || null;
    if (secondCat) {
      const secondSharePercent = Math.round((secondCat.total / summary.monthTotal) * 100);
      facts.push(
        `Doosri category ${secondCat.category} hai: is mahine ₹${secondCat.total} (total spend ka ${secondSharePercent}%).`
      );
    }
  }

  // 3. Daily allowance & daily burn rate (only include available parts)
  if (runway.monthlyLimit > 0) {
    if (runway.dailyBurnRate > 0 && runway.daysLeft !== null) {
      facts.push(
        `Daily burn rate ₹${runway.dailyBurnRate}/day hai aur baaki dinon ke liye daily allowance ₹${runway.dailyAllowance}/day hai (estimated runway ${runway.daysLeft} days).`
      );
    } else if (runway.status === "EXHAUSTED") {
      facts.push(
        `Daily burn rate ₹${runway.dailyBurnRate}/day hai aur budget exhaust ho chuka hai (daily allowance ₹0/day).`
      );
    } else {
      facts.push(`Daily allowance ₹${runway.dailyAllowance}/day hai.`);
    }
  } else if (runway.dailyBurnRate > 0) {
    facts.push(`Abhi tak daily burn rate ₹${runway.dailyBurnRate}/day hai.`);
  }

  // 4. What-If 20% reduction impact on top category using simulateCategoryWhatIf
  if (topCat && topCat.total > 0 && runway.daysRemaining > 0) {
    const topWhatIf = simulateCategoryWhatIf({
      category: topCat.category,
      reductionPercent: 20,
      categorySpent: topCat.total,
      totalSpent: runway.totalSpent,
      monthlyLimit: runway.monthlyLimit,
      month,
    });

    if (topWhatIf.projectedSavings > 0) {
      if (runway.monthlyLimit > 0 && topWhatIf.runwayGainDays > 0) {
        facts.push(
          `Agar ${topWhatIf.category} ko 20% kam karo toh month-end tak ₹${topWhatIf.projectedSavings} bachega aur runway +${topWhatIf.runwayGainDays} days badh kar ${topWhatIf.newDaysLeft} days ho jayega.`
        );
      } else {
        facts.push(
          `Agar ${topWhatIf.category} ko 20% kam karo toh month-end tak ₹${topWhatIf.projectedSavings} bachega.`
        );
      }
    }
  }

  // 5. Previous month % change (only when previous month had recorded spend)
  if (insights.previousTotal > 0 && insights.overallChangePercent !== null) {
    const changeText =
      insights.overallChangePercent > 0
        ? `${insights.overallChangePercent}% zyada`
        : insights.overallChangePercent < 0
        ? `${Math.abs(insights.overallChangePercent)}% kam`
        : "0% (barabar)";
    facts.push(
      `Pichle mahine (₹${insights.previousTotal}) ke mukable is mahine total spend (₹${insights.currentTotal}) ${changeText} hai.`
    );
  }

  return {
    summary,
    insights,
    budgetData,
    facts,
  };
}

module.exports = {
  aggregateCategoryTotals,
  getMonthSummaryData,
  getMonthInsightsData,
  getMonthBudgetRunwayData,
  buildAiFactsData,
};
