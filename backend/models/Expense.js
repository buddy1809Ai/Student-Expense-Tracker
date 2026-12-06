const mongoose = require("mongoose");

const EXPENSE_CATEGORIES = [
  "Food",
  "Travel",
  "Rent & PG",
  "Education",
  "Bills & Recharge",
  "Shopping",
  "Entertainment",
  "Health",
  "Other",
  "Uncategorized",
];

const expenseSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    category: {
      type: String,
      enum: EXPENSE_CATEGORIES,
      required: true,
      default: "Uncategorized",
    },
    // Stored as MongoDB Date (UTC), anchored to IST (+05:30) calendar day for YYYY-MM-DD inputs
    date: {
      type: Date,
      required: true,
      index: true,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 200,
      default: "",
    },
  },
  { timestamps: true }
);

expenseSchema.index({ userId: 1, date: -1 });

const Expense = mongoose.model("Expense", expenseSchema);

module.exports = Expense;
module.exports.EXPENSE_CATEGORIES = EXPENSE_CATEGORIES;
