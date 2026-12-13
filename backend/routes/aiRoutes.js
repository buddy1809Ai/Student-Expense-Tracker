const express = require("express");
const { requireAuth } = require("../middleware/authMiddleware");
const {
  formatIstDate,
  getCurrentIstMonth,
  getIstMonthRange,
} = require("../utils/dateIst");
const {
  getMonthSummaryData,
  getMonthBudgetRunwayData,
  buildAiFactsData,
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

const MAX_TIP_TEXT_LENGTH = 160;
const EXPECTED_TIPS_COUNT = 3;
const BANNED_VAGUE_PHRASES = [
  "check karo",
  "check kar lo",
  "check karein",
  "dhyan rakho",
  "dhyan rakhein",
  "dhyaan rakho",
  "dhyaan rakhein",
  "dhyan do",
  "dhyaan do",
  "dhyan dein",
  "note karo",
  "note kar lo",
  "note karein",
  "limit mein rakho",
  "control mein rakho",
];

function containsBannedVaguePhrase(value) {
  const lower = String(value || "").toLowerCase();
  return BANNED_VAGUE_PHRASES.some((phrase) => lower.includes(phrase));
}

const TIPS_RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    tips: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          title: { type: "STRING" },
          text: { type: "STRING" },
        },
        required: ["title", "text"],
      },
    },
  },
  required: ["tips"],
};

function parseAndValidateAiTips(rawText) {
  if (typeof rawText !== "string") return null;

  let parsed;
  try {
    parsed = JSON.parse(rawText.trim());
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    return null;
  }
  if (!Array.isArray(parsed.tips) || parsed.tips.length !== EXPECTED_TIPS_COUNT) {
    return null;
  }

  const cleaned = [];
  for (const item of parsed.tips) {
    if (!item || typeof item !== "object" || Array.isArray(item)) return null;
    if (typeof item.title !== "string" || typeof item.text !== "string") return null;

    const title = item.title.trim();
    const text = item.text.trim();
    if (!title || !text || text.length > MAX_TIP_TEXT_LENGTH) return null;
    if (containsBannedVaguePhrase(title) || containsBannedVaguePhrase(text)) return null;

    cleaned.push({ title, text });
  }

  return cleaned;
}

async function callGeminiTipsApi(endpoint, apiKey, prompt) {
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
        maxOutputTokens: 500,
        responseMimeType: "application/json",
        responseSchema: TIPS_RESPONSE_SCHEMA,
      },
    }),
    signal: AbortSignal.timeout(AI_REQUEST_TIMEOUT_MS),
  });

  if (!aiResponse.ok) {
    throw new Error(`Gemini request failed (${aiResponse.status})`);
  }

  const aiData = await aiResponse.json();
  return aiData?.candidates?.[0]?.content?.parts?.[0]?.text || "";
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
        {
          title: topCat ? `${topCat.category} Spend Check` : "Track Small Spends",
          text: topCat
            ? `${topCat.category} par abhi tak Rs ${topCat.total} kharch hua hai; aaj extra order skip karke balance bachao.`
            : "Is mahine abhi kharcha kam hai, roz ke chhote expenses add karte raho.",
        },
        {
          title: "Daily Allowance Pace",
          text: `Aapka daily allowance Rs ${budgetData.runway.dailyAllowance}/day hai aur burn rate Rs ${budgetData.runway.dailyBurnRate}/day hai; aaj limit ke andar raho.`,
        },
        {
          title: "Try Your Account",
          text: "Demo mode mein sample tips dikhte hain; apna account banake live Gemini tips generate kar sakte ho.",
        },
      ];
      return res.json({
        month,
        suggestionsText: demoTips.map((tip, i) => `${i + 1}. ${tip.title}: ${tip.text}`).join("\n"),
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

    // 3. Build facts strictly from existing summary, insights, runway & what-if helpers
    const factsBundle = await buildAiFactsData(req.userId, month);
    const { summary, insights, budgetData, facts } = factsBundle;

    // Strictly aggregate stats snapshot (zero name, email, userId, or expense notes)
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
      facts,
    };

    const prompt = [
      "Neeche diye facts hi use karo, koi naya number mat banao.",
      "Har tip ek fact par based ho. Har tip mein ek chhota, specific kaam ho jo student is hafte kar sake (jaise 'Food ko 20% kam karo, isse ₹X bachenge'), aur number sirf facts se aaye.",
      "'check karo', 'dhyan rakho', 'note karo' jaise vague phrases mat likho.",
      "Month ke totals ke liye 'is mahine' likho, 'aaj' nahi. Title text ke topic se match kare. Simple Hinglish, koi intro ya markdown nahi.",
      'Strict JSON object return karo: {"tips":[{"title":"...","text":"..."}]} exactly 3 tips ke saath (har text max 160 characters).',
      "",
      "Facts (INR):",
      ...facts.map((fact, idx) => `${idx + 1}. ${fact}`),
    ].join("\n");

    // 4. Call Google Gemini official REST endpoint with JSON mode; retry once if output validation fails
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      model.trim()
    )}:generateContent`;

    let validatedTips = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const rawText = await callGeminiTipsApi(endpoint, apiKey, prompt);
      validatedTips = parseAndValidateAiTips(rawText);
      if (validatedTips) break;
    }

    if (!validatedTips) {
      return res.status(503).json({ error: "suggestions abhi available nahi" });
    }

    const suggestionsText = validatedTips
      .map((tip, i) => `${i + 1}. ${tip.title}: ${tip.text}`)
      .join("\n");

    return res.json({
      month,
      suggestionsText,
      suggestions: validatedTips,
      remainingToday: quota.remainingToday,
      aggregateUsed: aggregateStats,
    });
  } catch (err) {
    return res.status(503).json({ error: "suggestions abhi available nahi" });
  }
});

module.exports = router;
module.exports.resetAiRateLimit = resetAiRateLimit;
