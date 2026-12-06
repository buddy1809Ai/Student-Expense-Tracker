const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const dotenv = require("dotenv");
const User = require("../models/User");
const Expense = require("../models/Expense");
const Budget = require("../models/Budget");
const {
  getCurrentIstDay,
  getCurrentIstMonth,
  parseIstDate,
  shiftMonthString,
} = require("../utils/dateIst");

const DEMO_USER_EMAIL = "demo@student.local";
const DEMO_USER_NAME = "Aarav (Demo Student)";
const DEMO_MONTHLY_LIMIT = 8500;

function formatDayDate(monthStr, dayNum) {
  return `${monthStr}-${String(dayNum).padStart(2, "0")}`;
}

/**
 * Builds ~22 realistic Indian student expenses across current IST month and previous month.
 * Ensures expenses stay on or before today so burn-rate and What-If numbers stay realistic.
 */
function buildSampleExpenses(demoUserId, now = new Date()) {
  const currMonth = getCurrentIstMonth(now);
  const prevMonth = shiftMonthString(currMonth, -1);
  const todayDay = Math.max(1, getCurrentIstDay(now));
  const safeCurrDay = (frac) => Math.max(1, Math.min(todayDay, Math.round(todayDay * frac) || 1));

  const rawRows = [
    // Current month entries (12 entries covering realistic student spending)
    { month: currMonth, day: safeCurrDay(0.05), amount: 2200, category: "Rent & PG", note: "Hostel room share" },
    { month: currMonth, day: safeCurrDay(0.1), amount: 420, category: "Bills & Recharge", note: "Jio 28-day recharge" },
    { month: currMonth, day: safeCurrDay(0.15), amount: 650, category: "Food", note: "Weekly mess coupon" },
    { month: currMonth, day: safeCurrDay(0.25), amount: 180, category: "Travel", note: "Metro card top-up" },
    { month: currMonth, day: safeCurrDay(0.32), amount: 340, category: "Education", note: "Semester lab printout & notes" },
    { month: currMonth, day: safeCurrDay(0.45), amount: 490, category: "Food", note: "Swiggy biryani night" },
    { month: currMonth, day: safeCurrDay(0.55), amount: 140, category: "Health", note: "Medical store vitamin strips" },
    { month: currMonth, day: safeCurrDay(0.65), amount: 260, category: "Entertainment", note: "College fest movie ticket" },
    { month: currMonth, day: safeCurrDay(0.72), amount: 380, category: "Food", note: "Chai, maggi & canteen snacks" },
    { month: currMonth, day: safeCurrDay(0.8), amount: 120, category: "Travel", note: "Auto to railway station" },
    { month: currMonth, day: safeCurrDay(0.9), amount: 520, category: "Shopping", note: "USB cable & notebook" },
    { month: currMonth, day: todayDay, amount: 210, category: "Food", note: "Tiffin lunch" },

    // Previous month entries (11 entries for comparison insights & 6-month bar chart)
    { month: prevMonth, day: 1, amount: 2200, category: "Rent & PG", note: "Hostel rent" },
    { month: prevMonth, day: 4, amount: 399, category: "Bills & Recharge", note: "WiFi split with roommate" },
    { month: prevMonth, day: 7, amount: 600, category: "Food", note: "Mess monthly pass" },
    { month: prevMonth, day: 10, amount: 850, category: "Education", note: "DSA textbook" },
    { month: prevMonth, day: 13, amount: 240, category: "Travel", note: "Bus + metro pass" },
    { month: prevMonth, day: 16, amount: 310, category: "Food", note: "Dosa & filter coffee" },
    { month: prevMonth, day: 19, amount: 450, category: "Shopping", note: "Flipkart hoodie" },
    { month: prevMonth, day: 22, amount: 220, category: "Entertainment", note: "Spotify + weekend snack" },
    { month: prevMonth, day: 25, amount: 280, category: "Food", note: "Hostel late night canteen" },
    { month: prevMonth, day: 27, amount: 190, category: "Travel", note: "Cab share back to campus" },
    { month: prevMonth, day: 28, amount: 160, category: "Other", note: "Laundry & stationary" },
  ];

  return rawRows.map((row) => ({
    userId: demoUserId,
    amount: row.amount,
    category: row.category,
    date: parseIstDate(formatDayDate(row.month, row.day)),
    note: row.note,
  }));
}

/**
 * Seeds ONLY the isolated demo user (never modifies or deletes real user accounts or data).
 * Idempotent: populates sample month + budget when demo user is missing or has no expenses for current month.
 */
async function ensureDemoUserSeeded({ forceReset = false, now = new Date() } = {}) {
  let demoUser = await User.findOne({ email: DEMO_USER_EMAIL });

  if (!demoUser) {
    // Non-guessable local hash; demo users log in strictly via POST /api/auth/demo
    const demoPassHash = await bcrypt.hash("demo_account_not_for_password_login", 10);
    demoUser = await User.create({
      name: DEMO_USER_NAME,
      email: DEMO_USER_EMAIL,
      passwordHash: demoPassHash,
      isDemo: true,
    });
  } else if (!demoUser.isDemo) {
    demoUser.isDemo = true;
    await demoUser.save();
  }

  const currMonth = getCurrentIstMonth(now);
  const existingBudget = await Budget.findOne({ userId: demoUser._id, month: currMonth });
  const existingExpenseCount = await Expense.countDocuments({ userId: demoUser._id });

  if (forceReset || !existingBudget || existingExpenseCount === 0) {
    await Expense.deleteMany({ userId: demoUser._id });
    await Budget.deleteMany({ userId: demoUser._id });

    await Budget.create({
      userId: demoUser._id,
      month: currMonth,
      monthlyLimit: DEMO_MONTHLY_LIMIT,
    });
    const docs = buildSampleExpenses(demoUser._id, now);
    await Expense.insertMany(docs);
  }

  return demoUser;
}

if (require.main === module) {
  dotenv.config();
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.error("MONGO_URI is missing in environment variables.");
    process.exit(1);
  }
  mongoose
    .connect(mongoUri)
    .then(async () => {
      const demoUser = await ensureDemoUserSeeded({ forceReset: true });
      const count = await Expense.countDocuments({ userId: demoUser._id });
      console.log(`Demo account (${demoUser.email}) seeded with ${count} sample expenses.`);
      await mongoose.disconnect();
    })
    .catch((err) => {
      console.error("Demo seed failed:", err.message);
      process.exit(1);
    });
}

module.exports = {
  DEMO_USER_EMAIL,
  DEMO_USER_NAME,
  DEMO_MONTHLY_LIMIT,
  ensureDemoUserSeeded,
};
