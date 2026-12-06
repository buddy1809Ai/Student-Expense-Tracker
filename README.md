# PocketLedger — Student Expense Tracker (MERN)

Student apna budget daalta hai, app batata hai ki aaj kitna kharch kar sakta hai, aur 'agar main ye kam karun toh' ka jawab deta hai.

Built with **MongoDB, Express.js, React 18, Node.js, Tailwind CSS, Recharts, JWT**, and **Google Gemini REST API**.

---

## Features (Code vs AI)

| Feature | How It Works | Handled By |
|---|---|---|
| Register, Login & Session | `bcryptjs` password hashing (`min 8 chars`), 7-day JWT stored in `localStorage` | Code (`authRoutes.js`, `authMiddleware.js`) |
| Isolated Try Demo Mode | Seeds and logs into a shared read-only `demo@student.local` student account (`403` on writes) | Code (`seedDemo.js`, `/api/auth/demo`) |
| Expense Add, Edit & Delete | Quick-tap category chips (`INR`), optional note, IST (`+05:30`) date anchoring | Code (`expenseRoutes.js`, `dateIst.js`) |
| Month & Category Filters | Filter list by IST month (`YYYY-MM`) and category | Code (`expenseRoutes.js`, `ExpenseList.jsx`) |
| Category Pie & 6-Month Bar Charts | MongoDB `$match` + `$group` category totals and `$dateToString` (`Asia/Kolkata`) bar trend plotted with Recharts | Code (`analyticsService.js`, `ChartsPanel.jsx`) |
| Month-over-Month Insights | Compares selected month vs previous month category-wise `%` change (returns `New spend` instead of dividing by 0) | Code (`analyticsService.js`, `InsightsCard.jsx`) |
| Budget, Daily Allowance & Runway | Computes `remainingBudget / daysRemaining` (including today in IST) and `remainingBudget / dailyBurnRate` | Code (`runwayCalculator.js`, `RunwayCard.jsx`) |
| What-If Category Cut Simulator | Debounced (`300ms`) projection showing daily/month-end savings and runway days gained for a `0–100%` cut | Code (`whatIfCalculator.js`, `WhatIfSlider.jsx`) |
| Smart Savings Tips | Sends **aggregate numbers only** (no name, email, or notes) to Google Gemini for 3 short Hinglish tips (`5/day` limit per user; sample tips in demo mode) | **Google Gemini REST API** (`aiRoutes.js`) |

---

## Screenshots

- `[Screenshot placeholder: Login / Register screen & Try Demo button]`
- `[Screenshot placeholder: Budget, Daily Allowance, Runway Card & Quick Add Expense]`
- `[Screenshot placeholder: Recharts Category Split Pie Chart, 6-Month Bar Chart & Insights Card]`
- `[Screenshot placeholder: Debounced What-If Simulator Slider, AI Savings Tips & Mobile 360px View]`

*(Add screenshots to `docs/screenshots/` later and replace these placeholders before publishing.)*

---

## Project Structure

```text
StudentExpenseTracker/
├── .env.example
├── .gitignore
├── README.md
├── VIVA_NOTES.md                 # Viva reference: files, functions, 2-3 line flows & worked example
├── backend/
│   ├── .env.example
│   ├── package.json
│   ├── server.js                 # Express app, JSON 1MB limit, CORS, route mounting
│   ├── middleware/
│   │   └── authMiddleware.js     # JWT check + read-only demo guard (requireNonDemo)
│   ├── models/
│   │   ├── User.js
│   │   ├── Expense.js            # amount, category, IST-anchored date, note
│   │   └── Budget.js             # unique (userId, month)
│   ├── routes/
│   │   ├── authRoutes.js         # /register, /login, /demo, /me
│   │   ├── expenseRoutes.js      # CRUD + /summary + /insights
│   │   ├── budgetRoutes.js       # GET/PUT budget + /whatif
│   │   └── aiRoutes.js           # POST /api/ai/suggestions
│   ├── scripts/
│   │   └── seedDemo.js           # Seeds isolated demo@student.local sample month
│   ├── utils/
│   │   ├── analyticsService.js   # Shared MongoDB $group summary, insights & budget queries
│   │   ├── dateIst.js            # Asia/Kolkata (+05:30) date parsing & month boundaries
│   │   ├── runwayCalculator.js   # Pure math daily allowance + runway calculator
│   │   └── whatIfCalculator.js   # Pure math category reduction simulator
│   └── tests/                    # 22 backend tests across 7 suites (node:test)
└── frontend/
    ├── .env.example
    ├── package.json
    ├── vite.config.js
    └── src/
        ├── api.js                # Single fetch() wrapper using VITE_API_URL & localStorage token
        ├── App.jsx               # 2-screen switch (Auth vs Dashboard)
        └── components/
            ├── AuthForm.jsx
            ├── QuickAdd.jsx
            ├── ExpenseList.jsx
            ├── ChartsPanel.jsx
            ├── InsightsCard.jsx
            ├── RunwayCard.jsx
            ├── WhatIfSlider.jsx
            └── SuggestionsCard.jsx
```

---

## Local Setup Steps

### Prerequisites
- **Node.js 20+** and **npm**
- **MongoDB** connection string (local MongoDB or MongoDB Atlas)

### 1. Configure Backend
```bash
cd backend
npm install
cp .env.example .env
```
Edit `backend/.env` with your values:
- `PORT=5000`
- `MONGO_URI` (your MongoDB connection string)
- `JWT_SECRET` (random secret string)
- `CLIENT_URL=http://localhost:5173`
- `AI_API_KEY` and `AI_MODEL` (optional; leave blank/placeholder if you want AI tips disabled until needed — the app still works and returns `503 "suggestions abhi available nahi"` when clicked)

Optional manual demo seed (`POST /api/auth/demo` also seeds automatically if demo user is empty):
```bash
npm run seed:demo
```

Start backend:
```bash
npm run dev
```

### 2. Configure & Run Frontend
Open a second terminal:
```bash
cd frontend
npm install
cp .env.example .env
```
Confirm `frontend/.env` has:
```env
VITE_API_URL=http://localhost:5000/api
```
Start frontend:
```bash
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## Verification & Tests

- **Backend tests (`cd backend && npm test`):** Runs `node --test --test-concurrency=1 tests/*.test.js` using `mongodb-memory-server` and mocked `fetch` for Gemini. Currently **22 backend tests across 7 suites pass**:
  - `step1.test.js` (4 tests): auth validation (`8+` chars, duplicate `409`, `/me` `401`), IST date boundaries, CRUD & cross-user isolation
  - `step2.test.js` (4 tests): `$group` category & 6-month IST aggregations, divide-by-zero insights, runway math edge cases, `GET/PUT /api/budget`
  - `phaseA.test.js` (4 tests): CSV removal checks, daily allowance formula, month-end/exhausted/unset budget edge cases
  - `phaseB.test.js` (4 tests): What-If worked math, `0` category spend, `0%`/`100%` cut edge cases, live `GET /api/budget/whatif`
  - `phaseC.test.js` (4 tests): mocked Gemini REST format (`x-goog-api-key`), aggregate-only privacy check (no name/email/notes), missing-key & timeout `503`, `5/day` user rate limit (`429`)
  - `phaseD_demo.test.js` (2 tests): isolated `/api/auth/demo` seeding, `403` write blocks, canned demo tips without Gemini API call
- **Frontend tests:** **No automated frontend unit or E2E test suite exists.** Frontend changes were checked with `npm run build` (`vite build`) and manual browser verification across desktop (`1280x800`) and mobile (`360x740`).

---

## Environment Variables Reference

| Variable | Side | Required | Purpose |
|---|---|---|---|
| `PORT` | Backend | No | Express port (`5000` default) |
| `MONGO_URI` | Backend | Yes | MongoDB connection string |
| `JWT_SECRET` | Backend | Yes | Secret used to sign and verify 7-day JWT tokens |
| `CLIENT_URL` | Backend | Yes | Allowed frontend origin for CORS (e.g. `http://localhost:5173` or Vercel URL) |
| `AI_API_KEY` | Backend | Optional | Google Gemini API key (`x-goog-api-key` header on backend only) |
| `AI_MODEL` | Backend | Optional | Exact Gemini model name read from `.env` (no hardcoded model name) |
| `VITE_API_URL` | Frontend | Yes | Backend API base URL ending in `/api` (e.g. `https://<backend>/api`) |

> Never put `MONGO_URI`, `JWT_SECRET`, or `AI_API_KEY` inside any `VITE_*` variable. Vite embeds all `VITE_*` values directly into public browser JavaScript bundles.

---

## Deployment Notes (Manual Steps)

1. **Database (MongoDB Atlas):**
   - Create a free M0 cluster, add a database user (save username/password), allow network access (`0.0.0.0/0` for Render/Railway dynamic IPs), and copy the `mongodb+srv://...` connection string.
2. **Backend (Render or Railway):**
   - Connect your GitHub repo and set the **Root Directory** to `backend`.
   - Build command: `npm install`
   - Start command: `npm start`
   - Add Backend environment variables: `MONGO_URI`, `JWT_SECRET`, `CLIENT_URL` (your Vercel URL without a trailing slash), `AI_API_KEY`, and `AI_MODEL`.
   - Test `https://<your-backend-url>/api/health` -> should return `{ "status": "ok", "dbReady": true }`.
3. **Frontend (Vercel):**
   - Import the same GitHub repo and set the **Root Directory** to `frontend`.
   - Framework Preset: `Vite` (Build command: `npm run build`, Output directory: `dist`).
   - Add Frontend environment variable: `VITE_API_URL=https://<your-backend-url>/api`.
   - After deploy, copy the final Vercel domain back into the backend's `CLIENT_URL` variable so CORS allows requests.

---

## Known Limitations

1. **Manual Entry Only:** Only expenses entered through the Quick Add form (and pre-seeded demo entries) are tracked. Bank/UPI CSV import, receipt scanning, budget email alerts, and recurring expenses are not implemented.
2. **Early-Month & Lump-Sum Bias in Runway / What-If:** Daily burn rate (`totalSpent / daysElapsed`), daily allowance, and the what-if projection assume uniform daily spending. In the first few days of a month—or right after one large lump-sum expense like hostel rent or exam fees—runway and burn estimates skew heavily.
3. **AI Tips Are Generated Text, Not Financial Advice:** Suggestions from `POST /api/ai/suggestions` are generated text from Google Gemini using aggregate numbers only. Free-tier rate limits or model availability on Google AI Studio can change or return `503`.
4. **In-Memory Daily AI Rate Limit:** The 5-requests-per-day per-user quota lives in Node server memory (`dailyAiUsageMap`), so it resets whenever the backend restarts or sleeps.
5. **Shared Read-Only Demo Account:** Clicking **Try Demo** logs into a single shared `demo@student.local` account (`isDemo: true`). Writes (`POST`/`PUT`/`DELETE` expenses and `PUT` budget) return `403`, and AI tips return canned sample Hinglish tips without calling Gemini.
6. **JWT Stored in `localStorage`:** Authentication tokens are kept in browser `localStorage`, which would be exposed if an XSS vulnerability existed (`httpOnly` cookies would be safer).
7. **Free-Tier Cold Starts:** On free cloud tiers (Render/Railway/Atlas M0), the initial API request after inactivity can take extra seconds while the server wakes up.
