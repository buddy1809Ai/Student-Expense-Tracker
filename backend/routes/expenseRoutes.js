const express = require("express");
const mongoose = require("mongoose");
const Expense = require("../models/Expense");
const { EXPENSE_CATEGORIES } = Expense;
const { requireAuth, requireNonDemo } = require("../middleware/authMiddleware");
const {
  formatIstDate,
  getCurrentIstMonth,
  getIstMonthRange,
  parseIstDate,
} = require("../utils/dateIst");
const {
  getMonthSummaryData,
  getMonthInsightsData,
} = require("../utils/analyticsService");

const router = express.Router();

// All expense endpoints require a valid JWT
router.use(requireAuth);

function serializeExpense(doc) {
  return {
    id: String(doc._id),
    amount: doc.amount,
    category: doc.category,
    date: doc.date,
    dateIst: formatIstDate(doc.date),
    note: doc.note,
    createdAt: doc.createdAt,
  };
}

function resolveRequestedMonth(rawMonth) {
  if (typeof rawMonth === "string" && rawMonth.trim()) {
    return rawMonth.trim();
  }
  return getCurrentIstMonth();
}

// GET /api/expenses/summary?month=YYYY-MM
router.get("/summary", async (req, res) => {
  try {
    const month = resolveRequestedMonth(req.query.month);
    const summary = await getMonthSummaryData(req.userId, month);
    if (!summary) {
      return res.status(400).json({ error: "Invalid month. Use YYYY-MM format." });
    }
    return res.json(summary);
  } catch (err) {
    return res.status(500).json({ error: "Could not compute expense summary." });
  }
});

// GET /api/expenses/insights?month=YYYY-MM
router.get("/insights", async (req, res) => {
  try {
    const currentMonth = resolveRequestedMonth(req.query.month);
    const insights = await getMonthInsightsData(req.userId, currentMonth);
    if (!insights) {
      return res.status(400).json({ error: "Invalid month. Use YYYY-MM format." });
    }
    return res.json(insights);
  } catch (err) {
    return res.status(500).json({ error: "Could not compute expense insights." });
  }
});

// GET /api/expenses?month=YYYY-MM&category=Food
router.get("/", async (req, res) => {
  try {
    const filter = { userId: req.userId };

    if (req.query.month) {
      const range = getIstMonthRange(req.query.month);
      if (!range) {
        return res.status(400).json({ error: "Invalid month filter. Use YYYY-MM." });
      }
      filter.date = { $gte: range.start, $lt: range.end };
    }

    if (req.query.category && req.query.category !== "All") {
      if (!EXPENSE_CATEGORIES.includes(req.query.category)) {
        return res.status(400).json({ error: "Invalid category filter." });
      }
      filter.category = req.query.category;
    }

    const expenses = await Expense.find(filter).sort({ date: -1, createdAt: -1 });
    return res.json({ expenses: expenses.map(serializeExpense) });
  } catch (err) {
    return res.status(500).json({ error: "Could not fetch expenses." });
  }
});

// POST /api/expenses
router.post("/", requireNonDemo, async (req, res) => {
  try {
    const amount = Number(req.body?.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return res.status(400).json({ error: "Amount must be a positive number." });
    }

    const category = req.body?.category || "Uncategorized";
    if (!EXPENSE_CATEGORIES.includes(category)) {
      return res.status(400).json({ error: "Invalid expense category." });
    }

    const parsedDate = parseIstDate(req.body?.date);
    if (!parsedDate) {
      return res.status(400).json({ error: "Valid date (YYYY-MM-DD) is required." });
    }

    const note = typeof req.body?.note === "string" ? req.body.note.trim() : "";

    const expense = await Expense.create({
      userId: req.userId,
      amount: Number(amount.toFixed(2)),
      category,
      date: parsedDate,
      note,
    });

    return res.status(201).json({ expense: serializeExpense(expense) });
  } catch (err) {
    return res.status(500).json({ error: "Could not create expense." });
  }
});

// PUT /api/expenses/:id
router.put("/:id", requireNonDemo, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid expense ID." });
    }

    const updates = {};
    if (req.body?.amount !== undefined) {
      const amount = Number(req.body.amount);
      if (!Number.isFinite(amount) || amount <= 0) {
        return res.status(400).json({ error: "Amount must be a positive number." });
      }
      updates.amount = Number(amount.toFixed(2));
    }

    if (req.body?.category !== undefined) {
      if (!EXPENSE_CATEGORIES.includes(req.body.category)) {
        return res.status(400).json({ error: "Invalid expense category." });
      }
      updates.category = req.body.category;
    }

    if (req.body?.date !== undefined) {
      const parsedDate = parseIstDate(req.body.date);
      if (!parsedDate) {
        return res.status(400).json({ error: "Valid date (YYYY-MM-DD) is required." });
      }
      updates.date = parsedDate;
    }

    if (req.body?.note !== undefined) {
      updates.note = typeof req.body.note === "string" ? req.body.note.trim() : "";
    }

    const updated = await Expense.findOneAndUpdate(
      { _id: req.params.id, userId: req.userId },
      { $set: updates },
      { new: true, runValidators: true }
    );

    if (!updated) {
      return res.status(404).json({ error: "Expense not found." });
    }

    return res.json({ expense: serializeExpense(updated) });
  } catch (err) {
    return res.status(500).json({ error: "Could not update expense." });
  }
});

// DELETE /api/expenses/:id
router.delete("/:id", requireNonDemo, async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(400).json({ error: "Invalid expense ID." });
    }

    const deleted = await Expense.findOneAndDelete({
      _id: req.params.id,
      userId: req.userId,
    });

    if (!deleted) {
      return res.status(404).json({ error: "Expense not found." });
    }

    return res.json({ deletedId: String(deleted._id) });
  } catch (err) {
    return res.status(500).json({ error: "Could not delete expense." });
  }
});

module.exports = router;
