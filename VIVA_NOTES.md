# VIVA_NOTES - PocketLedger

Quick viva reference: exact file paths, function/route names, and 2-3 line flow (`request -> processing -> DB change`).

---

## 1. Authentication (Register, Login, Auth Middleware)
- **Files & Functions:**
  - `backend/routes/authRoutes.js` -> `POST /register`, `POST /login`, `GET /me`, `createAuthToken()`
  - `backend/middleware/authMiddleware.js` -> `requireAuth()`
  - `backend/models/User.js` -> `User` schema
- **Flow:**
  - Request lands on `POST /api/auth/register` or `/login` (`authRoutes.js`). Register checks minimum 8-character password, hashes it with `bcryptjs`, and creates a `User` document in MongoDB.
  - On success, `createAuthToken()` signs a 7-day JWT with `JWT_SECRET`; protected routes run `requireAuth()`, which verifies the `Authorization: Bearer <token>` header and sets `req.userId`.

---

## 2. Expense CRUD & IST Date Handling
- **Files & Functions:**
  - `backend/routes/expenseRoutes.js` -> `GET /`, `POST /`, `PUT /:id`, `DELETE /:id`
  - `backend/utils/dateIst.js` -> `parseIstDate()`, `getIstMonthRange()`, `formatIstDate()`
  - `backend/models/Expense.js` -> `Expense` schema
- **Flow:**
  - Every request passes `requireAuth` and scopes MongoDB queries strictly by `userId: req.userId`.
  - `parseIstDate()` anchors `"YYYY-MM-DD"` dates to `T00:00:00.000+05:30` (IST midnight) before saving to MongoDB `Expense`, and `GET /api/expenses?month=YYYY-MM` filters using IST `[start, end)` bounds via `getIstMonthRange()`.

---

## 3. MongoDB `$group` Summary & Month-over-Month Insights
- **Files & Functions:**
  - `backend/utils/analyticsService.js` -> `aggregateCategoryTotals()`, `getMonthSummaryData()`, `getMonthInsightsData()`
  - `backend/routes/expenseRoutes.js` -> `GET /summary`, `GET /insights`
- **Flow:**
  - `GET /api/expenses/summary` calls `getMonthSummaryData()`: first `$match` (userId + IST month bounds) + `$group` by `"$category"` for the Pie chart, then a 6-month `$group` using `$dateToString` (`timezone: "Asia/Kolkata"`) for the Bar chart.
  - `GET /api/expenses/insights` calls `getMonthInsightsData()` to compare current month vs `shiftMonthString(currentMonth, -1)` and computes `%` changes in JS, returning `null` (status `"new_spend"`) instead of dividing by zero when the previous month total is `0`.
  - Read-only queries - no documents are modified in MongoDB.

---

## 4. Monthly Budget, Runway & Daily Allowance
- **Files & Functions:**
  - `backend/routes/budgetRoutes.js` -> `GET /`, `PUT /`
  - `backend/utils/analyticsService.js` -> `getMonthBudgetRunwayData()`
  - `backend/utils/runwayCalculator.js` -> `calculateDailyAllowance()`, `calculateBudgetRunway()`
  - `backend/models/Budget.js` -> `Budget` schema (`{ userId, month }` unique index)
- **Flow:**
  - `PUT /api/budget` upserts `{ userId, month, monthlyLimit }` in `budgets` (`findOneAndUpdate` with `upsert: true`), and `GET /api/budget` runs `getMonthBudgetRunwayData()` to sum the month's spent total via `$group`.
  - `calculateDailyAllowance()` divides `(remainingBudget / daysRemaining)` (`daysInMonth - today + 1` in IST), returning `0` if budget is unset, exhausted, or the month is finished (`daysRemaining === 0`); `calculateBudgetRunway()` computes `dailyBurnRate = totalSpent / daysElapsed` and `daysLeft = remainingBudget / dailyBurnRate` (avoiding divide-by-zero when `totalSpent === 0`).
  - **Aaj ka kharcha allowance mein kaise count hota hai:** Aaj ka kharcha `totalSpent` mein gina jaata hai jo `remainingBudget` (`monthlyLimit - totalSpent`) ko turant kam karta hai, jabki `daysRemaining` mein aaj ka din shamil rehta hai, isliye `dailyAllowance` hamesha aaj samet bache dinon ka safe average batata hai bina double-counting ke.

---

## 5. What-If Category Reduction Simulator
- **Files & Functions:**
  - `backend/routes/budgetRoutes.js` -> `GET /api/budget/whatif`
  - `backend/utils/whatIfCalculator.js` -> `simulateCategoryWhatIf()`
- **Flow:**
  - Request lands on `GET /api/budget/whatif?category=Food&reduction=20`; route queries MongoDB `Budget` (`monthlyLimit`) and aggregates `Expense` by `$category` via `$group` to get both `categorySpent` and `totalSpent` in one call.
  - `simulateCategoryWhatIf()` calls `calculateBudgetRunway()` so it uses the exact same `daysElapsed`, `daysRemaining`, `remainingBudget`, and baseline `daysLeft` definitions, then computes daily category savings, month-end projected savings, new burn rate, and extra runway days (read-only query, no DB writes).
- **Worked Example (Numbers):**
  - Maan lo **Dec 10** hai (December mein `31` din): `daysElapsed = 10`, aur `daysRemaining = 31 - 10 + 1 = 22` din (aaj samet).
  - Student ka `monthlyLimit = Rs 9,000`, `totalSpent = Rs 4,000` (`remainingBudget = Rs 5,000`), aur `Food = Rs 2,000`.
  - **Baseline:** `currentDailyBurnRate = 4000 / 10 = Rs 400/day`, `currentDaysLeft = 5000 / 400 = 12.5` days, aur `dailyAllowance = 5000 / 22 = Rs 227.27/day`.
  - **User selects `Food`, `reduction = 25%`:**
    1. `categoryDailyAvg = 2000 / 10 = Rs 200/day`
    2. `dailySavings = 200 * 0.25 = Rs 50/day`
    3. `projectedSavings = 50 * 22 = Rs 1,100` (mahine ke end tak itna bachega)
    4. `newDailyBurnRate = 400 - 50 = Rs 350/day`
    5. `newDaysLeft = 5000 / 350 = 14.3` days -> **Runway gain = `14.3 - 12.5 = +1.8` days**!

---

## 6. AI Suggestions (Google Gemini REST API)
- **Files & Functions:**
  - `backend/routes/aiRoutes.js` -> `POST /suggestions`, `consumeUserDailyQuota()`, `isConfiguredEnvValue()`, `parseSuggestionBullets()`
  - `backend/utils/analyticsService.js` -> `getMonthSummaryData()`, `getMonthInsightsData()`, `getMonthBudgetRunwayData()`
- **Flow:**
  - `POST /api/ai/suggestions` checks `AI_API_KEY` and `AI_MODEL` from `process.env` (never hardcoded; returns `503` if missing) and enforces `5` requests per IST day per `userId` via `consumeUserDailyQuota()` (`429` when exceeded).
  - For the shared demo account (`req.isDemo === true`), `aiRoutes.js` returns pre-computed sample Hinglish tips (`isDemoSample: true`) without calling Gemini or using real quota; for real users, it strips PII (`name`, `email`, `userId`, `notes`), sends only aggregate numbers to Gemini (`x-goog-api-key` + 10s timeout), and makes zero DB writes.

---

## 7. Isolated Demo Account & Phase D Part 1 Frontend
- **Files & Functions:**
  - `backend/scripts/seedDemo.js` -> `ensureDemoUserSeeded()`, `buildSampleExpenses()`
  - `backend/routes/authRoutes.js` & `backend/middleware/authMiddleware.js` -> `POST /api/auth/demo`, `requireNonDemo()`
  - `frontend/src/api.js` -> `apiRequest()`, `authApi`, `expenseApi` (uses `VITE_API_URL` + `localStorage` JWT)
  - `frontend/src/components/` -> `AuthForm.jsx`, `QuickAdd.jsx`, `ExpenseList.jsx`
- **Flow:**
  - Clicking "Try Demo" triggers `POST /api/auth/demo` (accepts zero input), seeds only `demo@student.local` (`isDemo: true`) via `ensureDemoUserSeeded()` if empty, and issues a JWT flagged `isDemo: true`; `requireNonDemo()` returns `403` on add/edit/delete/budget writes so shared demo data stays intact and separate from real users.
  - All React requests go through `apiRequest()` in `api.js` using `import.meta.env.VITE_API_URL`; `QuickAdd` adds IST expenses and `ExpenseList` handles month/category filters, inline edit, and delete cleanly.

---

## 8. Phase D Part 2 Frontend Analytics, Charts, What-If & AI UI
- **Files & Components:**
  - `frontend/src/api.js` -> `expenseApi.summary()`, `expenseApi.insights()`, `budgetApi.get()`, `budgetApi.save()`, `budgetApi.whatif()`, `aiApi.suggestions()`
  - `frontend/src/App.jsx` -> `App()` orchestrates loading/error state for active IST month
  - `frontend/src/components/RunwayCard.jsx` -> renders `NO_BUDGET`, `NO_SPEND_YET`, `EXHAUSTED`, `ON_TRACK`, `AT_RISK` directly from backend `runway.status` + `PUT /api/budget`
  - `frontend/src/components/ChartsPanel.jsx` -> renders Recharts `PieChart` and `BarChart` (with explicit empty states when data is empty or all zero)
  - `frontend/src/components/InsightsCard.jsx` -> displays backend month-over-month totals and category `%` changes
  - `frontend/src/components/WhatIfSlider.jsx` -> 300ms debounced `budgetApi.whatif()` call with loading indicator and stale-request guard
  - `frontend/src/components/SuggestionsCard.jsx` -> calls `aiApi.suggestions()`, shows `"Sample tips (demo mode)"` for demo or `"AI-generated, financial advice nahi"` for real users
- **Flow:**
  - Every card displays numbers computed by the Express backend without duplicating formulas in React; updating an expense or budget increments `reloadTick` in `App.jsx` to refresh list, charts, insights, runway, and what-if values together.

---

## 9. Phase 1 Desktop/Mobile Layout Split & Quick Add Sheet
- **Files & Functions:**
  - `frontend/src/useIsDesktop.js` -> `useIsDesktop()` reads `window.matchMedia("(min-width: 768px)")` synchronously on initial render, subscribes to resize `change` events, and cleans up on unmount.
  - `frontend/src/App.jsx` -> holds auth, backend fetches, and grouped lifted UI state (`aiTipsData`/`Loading`/`Error`, `quickAddDraft`, `whatIfCategory`/`Reduction`), then renders either `<DesktopLayout />` or `<MobileLayout />` via props.
  - `frontend/src/components/DesktopLayout.jsx` & `OverviewCards.jsx` -> preserves exact desktop single-page dashboard + header `Expense History` toggle (`showHistory`).
  - `frontend/src/components/MobileLayout.jsx` & `QuickAddSheet.jsx` -> hides inline `QuickAdd` on `< 768px`, shows a bottom-right `"+"` button opening a `max-h-[85dvh]` bottom sheet (`visualViewport` keyboard offset, close button, backdrop tap, `Escape`, auto-close on save, read-only banner in demo).
  - `frontend/src/components/RunwayCard.jsx` & `frontend/src/index.css` -> uses a `grid-cols-2` 2x2 metric layout on phones, shows `"Budget lasts the whole month"` (`~X days at current pace` subtext) when `daysLeft > daysRemaining`, and enforces `16px` input/select font size below `768px`.
- **Flow:**
  - Because `App.jsx` mounts only one layout (`DesktopLayout` or `MobileLayout`) and `QuickAddSheet` mounts `<QuickAdd />` only when `open === true`, `#quick-amount` never duplicates in the DOM; lifted `quickAddDraft`, `whatIfCategory`/`Reduction`, and AI tips survive viewport resizes across `768px` cleanly.

---

## 10. Mobile Bottom Tabs & Wallet-Inspired Polish
- **Files & Components:**
  - `frontend/src/components/BottomNav.jsx` -> renders a fixed bottom bar (`role="tablist"`, `role="tab"`, `aria-current="page"`) with inline SVG icons for **Home**, **Insights**, and **History**, keeping safe-area bottom clearance (`env(safe-area-inset-bottom)`).
  - `frontend/src/components/MobileLayout.jsx` -> holds `activeTab` (`"home" | "insights" | "history"`, resetting on `user.id` change and scrolling to top on tab switch), renders a compact single-row mobile header with `PocketLedger`, month selector `<select>`, and `ProfileMenu`, uses `calc(10rem + env(safe-area-inset-bottom))` bottom main clearance, and elevates the floating `"+"` FAB clearly above `BottomNav` and `Save Budget`.
  - `frontend/src/components/RunwayCard.jsx`, `OverviewCards.jsx`, `ChartsPanel.jsx`, `ExpenseList.jsx`, `QuickAddSheet.jsx` -> mobile-scoped (`< 768px`) visual upgrades while preserving `DesktopLayout.jsx` and `md:` desktop rules unchanged: compact divided horizontal Runway rows (`md:hidden`) with desktop 2x2 grid (`hidden md:grid`), full-width mobile Save Budget input/44px button, highlighted Daily Allowance hero card with 2-column Remaining/Spent pair below, instant Recharts rendering (`isAnimationActive={false}`) with concise month ticks, wallet-style mobile transaction rows (`sm:hidden`), and native-style bottom sheet drag handle + `embedded` `QuickAdd`.
  - `frontend/src/App.jsx` & `WhatIfSlider.jsx` -> caches the active What-If simulation (`whatIfCache`) alongside lifted AI tips so switching between **Home**, **Insights**, and **History** tabs makes zero redundant API calls or quota burns.
