const express = require("express");
const mongoose = require("mongoose");
const Budget = require("../models/Budget");
const Expense = require("../models/Expense");
const { EXPENSE_CATEGORIES } = Expense;
const { requireAuth, requireNonDemo } = require("../middleware/authMiddleware");
const { getCurrentIstMonth, getIstMonthRange } = require("../utils/dateIst");
const { getMonthBudgetRunwayData } = require("../utils/analyticsService");
const { simulateCategoryWhatIf } = require("../utils/whatIfCalculator");

const router = express.Router();

router.use(requireAuth);

// GET /api/budget?month=YYYY-MM
router.get("/", async (req, res) => {
  try {
    const month =
      typeof req.query.month === "string" && req.query.month.trim()
        ? req.query.month.trim()
        : getCurrentIstMonth();

    const data = await getMonthBudgetRunwayData(req.userId, month);
    if (!data) {
      return res.status(400).json({ error: "Invalid month. Use YYYY-MM format." });
    }

    return res.json(data);
  } catch (err) {
    return res.status(500).json({ error: "Could not fetch budget and runway." });
  }
});

// PUT /api/budget
router.put("/", requireNonDemo, async (req, res) => {
  try {
    const month =
      typeof req.body?.month === "string" && req.body.month.trim()
        ? req.body.month.trim()
        : getCurrentIstMonth();

    if (!getIstMonthRange(month)) {
      return res.status(400).json({ error: "Invalid month. Use YYYY-MM format." });
    }

    const monthlyLimit = Number(req.body?.monthlyLimit);
    if (!Number.isFinite(monthlyLimit) || monthlyLimit < 0) {
      return res
        .status(400)
        .json({ error: "monthlyLimit must be a non-negative number." });
    }

    await Budget.findOneAndUpdate(
      { userId: req.userId, month },
      { $set: { monthlyLimit: Number(monthlyLimit.toFixed(2)) } },
      { new: true, upsert: true, runValidators: true }
    );

    const data = await getMonthBudgetRunwayData(req.userId, month);
    return res.json(data);
  } catch (err) {
    return res.status(500).json({ error: "Could not save monthly budget." });
  }
});

// GET /api/budget/whatif?category=Food&reduction=20&month=YYYY-MM
router.get("/whatif", async (req, res) => {
  try {
    const category =
      typeof req.query.category === "string" ? req.query.category.trim() : "";
    if (!category || !EXPENSE_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: "Valid expense category is required." });
    }

    const reduction = Number(req.query.reduction);
    if (!Number.isFinite(reduction) || reduction < 0 || reduction > 100) {
      return res
        .status(400)
        .json({ error: "reduction must be a number between 0 and 100." });
    }

    const month =
      typeof req.query.month === "string" && req.query.month.trim()
        ? req.query.month.trim()
        : getCurrentIstMonth();

    const range = getIstMonthRange(month);
    if (!range) {
      return res.status(400).json({ error: "Invalid month. Use YYYY-MM format." });
    }

    const ownerObjectId = new mongoose.Types.ObjectId(req.userId);
    const [budget, categoryRows] = await Promise.all([
      Budget.findOne({ userId: req.userId, month }),
      Expense.aggregate([
        {
          $match: {
            userId: ownerObjectId,
            date: { $gte: range.start, $lt: range.end },
          },
        },
        {
          $group: {
            _id: "$category",
            total: { $sum: "$amount" },
          },
        },
      ]),
    ]);

    let totalSpent = 0;
    let categorySpent = 0;
    for (const row of categoryRows) {
      totalSpent += row.total;
      if (row._id === category) {
        categorySpent = row.total;
      }
    }

    const simulation = simulateCategoryWhatIf({
      category,
      reductionPercent: reduction,
      categorySpent: Number(categorySpent.toFixed(2)),
      totalSpent: Number(totalSpent.toFixed(2)),
      monthlyLimit: budget ? budget.monthlyLimit : 0,
      month,
    });

    return res.json({ simulation });
  } catch (err) {
    return res.status(500).json({ error: "Could not run what-if simulation." });
  }
});

module.exports = router;
