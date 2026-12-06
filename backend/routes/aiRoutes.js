const express = require("express");
const { requireAuth } = require("../middleware/authMiddleware");
const {
  formatIstDate,
  getCurrentIstMonth,
  getIstMonthRange,
} = require("../utils/dateIst");
const {
  getMonthSummaryData,
  getMonthInsightsData,
  getMonthBudgetRunwayData,
} = require("../utils/analyticsService");

const router = express.Router();

const DAILY_AI_LIMIT = 5;
const AI_REQUEST_TIMEOUT_MS = 10000;

// In-memory per-user daily counter: Map<userId, { dateIst: "YYYY-MM-DD", count: number }>
const dailyAiUsageMap = new Map();

function resetAiRateLimit() {
  dailyAiUsageMap.clear();
}

function isConfiguredEnvValue(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (/^(your_|replace_|enter_|changeme)/i.test(trimmed)) return false;
  return true;
}

function consumeUserDailyQuota(userId, now = new Date()) {
  const todayIst = formatIstDate(now);
  const key = String(userId);
  let entry = dailyAiUsageMap.get(key);

  if (!entry || entry.dateIst !== todayIst) {
    entry = { dateIst: todayIst, count: 0 };
  }

  if (entry.count >= DAILY_AI_LIMIT) {
    return { allowed: false, remainingToday: 0, limit: DAILY_AI_LIMIT };
  }

  entry.count += 1;
  dailyAiUsageMap.set(key, entry);

  return {
    allowed: true,
    remainingToday: DAILY_AI_LIMIT - entry.count,
    limit: DAILY_AI_LIMIT,
  };
}

function parseSuggestionBullets(rawText) {
  const lines = String(rawText || "")
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*\d.)\s]+/, "").trim())
    .filter(Boolean);
  return lines.slice(0, 5);
}

router.use(requireAuth);

// POST /api/ai/suggestions
router.post("/suggestions", async (req, res) => {
  try {
    const month =
      typeof req.body?.month === "string" && req.body.month.trim()
        ? req.body.month.trim()
        : getCurrentIstMonth();

    if (!getIstMonthRange(month)) {
      return res.status(400).json({ error: "Invalid month. Use YYYY-MM format." });
    }

    // 0. For shared demo account, NEVER call external Gemini API or consume real user quota
    if (req.isDemo) {
      const [summary, budgetData] = await Promise.all([
        getMonthSummaryData(req.userId, month),
        getMonthBudgetRunwayData(req.userId, month),
      ]);
      const topCat = summary.categoryTotals[0];
      const topLine = topCat
        ? `${topCat.category} par abhi tak Rs ${topCat.total} kharch hua hai; yahan 15-20% cut karne se mahine ka balance aasani se bachega.`
        : "Is mahine abhi kharcha kam hai, roz ke chhote expenses track karte raho.";

      const demoTips = [
        topLine,
        `Aapka daily allowance abhi Rs ${budgetData.runway.dailyAllowance}/day hai aur daily burn rate Rs ${budgetData.runway.dailyBurnRate}/day hai.`,
        "Sample demo mode mein real Gemini API call band rehti hai; apna account banake live AI tips le sakte ho.",
      ];
      return res.json({
        month,
        suggestionsText: demoTips.map((tip, i) => `${i + 1}. ${tip}`).join("\n"),
        suggestions: demoTips,
        remainingToday: null,
        isDemoSample: true,
      });
    }

    const apiKey = process.env.AI_API_KEY;
    const model = process.env.AI_MODEL;

    // 1. Check backend AI env configuration before using quota
    if (!isConfiguredEnvValue(apiKey) || !isConfiguredEnvValue(model)) {
      return res.status(503).json({ error: "suggestions abhi available nahi" });
    }

    // 2. Enforce per-user daily limit (5 requests per IST day)
    const quota = consumeUserDailyQuota(req.userId);
    if (!quota.allowed) {
      return res.status(429).json({
        error: "Daily limit reached (5 AI suggestion requests per day).",
        remainingToday: 0,
      });
    }

    // 3. Build aggregate-only numbers using existing summary, insights & runway code
    const [summary, insights, budgetData] = await Promise.all([
      getMonthSummaryData(req.userId, month),
      getMonthInsightsData(req.userId, month),
      getMonthBudgetRunwayData(req.userId, month),
    ]);

    // Strictly aggregate numbers only (zero name, email, userId, or expense notes)
    const aggregateStats = {
      month: summary.month,
      monthTotalSpent: summary.monthTotal,
      categoryTotals: summary.categoryTotals.map((c) => ({
        category: c.category,
        total: c.total,
        count: c.count,
      })),
      previousMonth: insights.previousMonth,
      previousMonthTotalSpent: insights.previousTotal,
      overallChangePercent: insights.overallChangePercent,
      categoryChanges: insights.categoryChanges.map((c) => ({
        category: c.category,
        currentTotal: c.currentTotal,
        previousTotal: c.previousTotal,
        changePercent: c.changePercent,
      })),
      budget: {
        monthlyLimit: budgetData.runway.monthlyLimit,
        remainingBudget: budgetData.runway.remainingBudget,
        dailyBurnRate: budgetData.runway.dailyBurnRate,
        dailyAllowance: budgetData.runway.dailyAllowance,
        daysLeft: budgetData.runway.daysLeft,
        status: budgetData.runway.status,
      },
    };

    const prompt = [
      "Neeche diye numbers hi use karo, koi naya number mat banao. Student ke liye 3 chhoti, practical salah do, simple Hinglish mein.",
      "",
      `Aggregate numbers (INR): ${JSON.stringify(aggregateStats)}`,
    ].join("\n");

    // 4. Call Google Gemini official REST endpoint with x-goog-api-key header & 10s timeout
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model.trim()
    )}:generateContent`;

    const aiResponse = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey.trim(),
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: 350,
        },
      }),
      signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
    });

    if (!aiResponse.ok) {
      return res.status(503).json({ error: "suggestions abhi available nahi" });
    }

    const aiData = await aiResponse.json();
    const suggestionsText =
      aiData?.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || "";

    if (!suggestionsText) {
      return res.status(503).json({ error: "suggestions abhi available nahi" });
    }

    return res.json({
      month,
      suggestionsText,
      suggestions: parseSuggestionBullets(suggestionsText),
      remainingToday: quota.remainingToday,
      aggregateUsed: aggregateStats,
    });
  } catch (err) {
    return res.status(503).json({ error: "suggestions abhi available nahi" });
  }
});

module.exports = router;
module.exports.resetAiRateLimit = resetAiRateLimit;
