import React, { useState, useEffect, useCallback } from "react";
import {
  authApi,
  budgetApi,
  clearStoredToken,
  expenseApi,
  formatInr,
  formatMonthLabel,
  getCurrentIstMonth,
  getStoredToken,
  setStoredToken,
} from "./api";
import AuthForm from "./components/AuthForm";
import QuickAdd from "./components/QuickAdd";
import ExpenseList from "./components/ExpenseList";
import ChartsPanel from "./components/ChartsPanel";
import InsightsCard from "./components/InsightsCard";
import RunwayCard from "./components/RunwayCard";
import WhatIfSlider from "./components/WhatIfSlider";
import SuggestionsCard from "./components/SuggestionsCard";
import ProfileMenu from "./components/ProfileMenu";

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(() => Boolean(getStoredToken()));

  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentIstMonth());
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [showHistory, setShowHistory] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  // Expense list state
  const [expenses, setExpenses] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState("");

  // Analytics & budget state (strictly computed on backend)
  const analyticsMonth = selectedMonth || getCurrentIstMonth();
  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState("");

  const [insights, setInsights] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState("");

  const [budgetData, setBudgetData] = useState(null);
  const [budgetLoading, setBudgetLoading] = useState(false);
  const [budgetError, setBudgetError] = useState("");

  const handleLogout = useCallback(() => {
    clearStoredToken();
    setUser(null);
    setShowHistory(false);
    setExpenses([]);
    setSummary(null);
    setInsights(null);
    setBudgetData(null);
    setListError("");
    setSummaryError("");
    setInsightsError("");
    setBudgetError("");
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthChecking(false);
      return;
    }

    let cancelled = false;
    authApi
      .me()
      .then((res) => {
        if (!cancelled) setUser(res.user);
      })
      .catch(() => {
        clearStoredToken();
        if (!cancelled) setUser(null);
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const loadExpenses = useCallback(async () => {
    if (!user) return;
    setListLoading(true);
    setListError("");
    try {
      const data = await expenseApi.list({
        month: selectedMonth,
        category: selectedCategory,
      });
      setExpenses(data.expenses || []);
    } catch (err) {
      if (err.status === 401) {
        handleLogout();
        return;
      }
      setListError(err.message || "Could not load expenses.");
    } finally {
      setListLoading(false);
    }
  }, [user, selectedMonth, selectedCategory, handleLogout]);

  const loadSummary = useCallback(async () => {
    if (!user) return;
    setSummaryLoading(true);
    setSummaryError("");
    try {
      const data = await expenseApi.summary(analyticsMonth);
      setSummary(data);
    } catch (err) {
      if (err.status === 401) {
        handleLogout();
        return;
      }
      setSummaryError(err.message || "Could not load charts.");
    } finally {
      setSummaryLoading(false);
    }
  }, [user, analyticsMonth, handleLogout]);

  const loadInsights = useCallback(async () => {
    if (!user) return;
    setInsightsLoading(true);
    setInsightsError("");
    try {
      const data = await expenseApi.insights(analyticsMonth);
      setInsights(data);
    } catch (err) {
      if (err.status === 401) {
        handleLogout();
        return;
      }
      setInsightsError(err.message || "Could not load insights.");
    } finally {
      setInsightsLoading(false);
    }
  }, [user, analyticsMonth, handleLogout]);

  const loadBudget = useCallback(async () => {
    if (!user) return;
    setBudgetLoading(true);
    setBudgetError("");
    try {
      const data = await budgetApi.get(analyticsMonth);
      setBudgetData(data);
    } catch (err) {
      if (err.status === 401) {
        handleLogout();
        return;
      }
      setBudgetError(err.message || "Could not load runway.");
    } finally {
      setBudgetLoading(false);
    }
  }, [user, analyticsMonth, handleLogout]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses, reloadTick]);

  useEffect(() => {
    loadSummary();
    loadInsights();
    loadBudget();
  }, [loadSummary, loadInsights, loadBudget, reloadTick]);

  useEffect(() => {
    if (!showHistory && user) {
      window.scrollTo(0, 0);
    }
  }, [showHistory, user]);

  const handleAuthSuccess = ({ token, user: nextUser }) => {
    setStoredToken(token);
    setUser(nextUser);
    setSelectedMonth(getCurrentIstMonth());
    setSelectedCategory("All");
    setShowHistory(false);
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <p className="text-sm font-semibold text-slate-600">Loading your workspace...</p>
      </div>
    );
  }

  if (!user) {
    return <AuthForm onAuthSuccess={handleAuthSuccess} />;
  }

  const handleToggleHistory = () => {
    setShowHistory((prev) => !prev);
  };

  const handleBackToDashboard = () => {
    setShowHistory(false);
  };

  const triggerReload = () => setReloadTick((n) => n + 1);
  const isDemo = Boolean(user.isDemo);
  const runway = budgetData?.runway || null;
  const hasMonthlyLimit = Boolean(runway && runway.monthlyLimit > 0);
  const spentPercent = hasMonthlyLimit
    ? Math.round((runway.totalSpent / runway.monthlyLimit) * 100)
    : 0;
  const progressBarWidth = hasMonthlyLimit ? Math.min(100, Math.max(0, spentPercent)) : 0;

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-sm">
              PL
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight text-slate-900">
                PocketLedger
              </h1>
              <p className="text-xs text-slate-500">
                Manage your money. Spend smarter.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2 sm:gap-2.5">
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">
              {formatMonthLabel(analyticsMonth)}
            </span>
            <button
              type="button"
              onClick={handleToggleHistory}
              aria-label={showHistory ? "Switch to Dashboard" : "Open Expense History"}
              aria-pressed={showHistory}
              className={`min-w-[132px] whitespace-nowrap text-center rounded-xl px-3.5 py-1.5 text-xs font-semibold text-white transition-colors ${
                showHistory
                  ? "bg-blue-700 ring-2 ring-blue-200 hover:bg-blue-800"
                  : "bg-blue-600 hover:bg-blue-700"
              }`}
            >
              {showHistory ? "Dashboard" : "Expense History"}
            </button>
            <ProfileMenu user={user} isDemo={isDemo} onLogout={handleLogout} />
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 space-y-6">
        {isDemo && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs sm:text-sm text-blue-800">
            Viewing the shared <strong>read-only demo student month</strong>. Sign out and
            register your own account to add, edit, or delete expenses.
          </div>
        )}

        {showHistory ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleBackToDashboard}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 shadow-sm hover:bg-slate-50 transition-colors"
              >
                <span>&larr;</span>
                <span>Back to Dashboard</span>
              </button>
              <p className="text-xs text-slate-500">
                Review, filter, edit, or delete recorded expenses
              </p>
            </div>

            <ExpenseList
              expenses={expenses}
              loading={listLoading}
              error={listError}
              selectedMonth={selectedMonth}
              selectedCategory={selectedCategory}
              isDemo={isDemo}
              onMonthChange={setSelectedMonth}
              onCategoryChange={setSelectedCategory}
              onRetry={loadExpenses}
              onChanged={triggerReload}
            />
          </div>
        ) : (
          <>
            {/* Financial Overview (data strictly from backend budget/runway response) */}
            {budgetLoading && !runway && (
              <section aria-label="Loading financial overview" className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="h-28 rounded-2xl border border-slate-200 bg-white animate-pulse" />
                <div className="h-28 rounded-2xl border border-slate-200 bg-white animate-pulse" />
                <div className="h-28 rounded-2xl border border-slate-200 bg-white animate-pulse" />
              </section>
            )}

            {runway && (
              <section aria-label="Financial Overview" className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Card 1: Daily budget, rest of month (visually highlighted) */}
                <div className="rounded-2xl border border-blue-200 bg-white p-5 shadow-sm ring-1 ring-blue-100">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide">
                      Daily budget, rest of month
                    </p>
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700">
                      Daily Limit
                    </span>
                  </div>
                  <p className="mt-2 text-2xl sm:text-3xl font-bold text-blue-600 tabular-nums">
                    {formatInr(runway.dailyAllowance)}
                  </p>
                  <p className="mt-1.5 text-xs text-slate-600 leading-relaxed">
                    {runway.status === "NO_BUDGET"
                      ? "Set a monthly budget below to unlock today's allowance."
                      : runway.status === "EXHAUSTED"
                      ? "Monthly budget reached. Keep today's extra spending at ₹0."
                      : runway.daysRemaining > 0
                      ? `Safe average spend per day for ${runway.daysRemaining} remaining ${
                          runway.daysRemaining === 1 ? "day" : "days"
                        }.`
                      : "This month is complete."}
                  </p>
                </div>

                {/* Card 2: Remaining Budget */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    Remaining Budget
                  </p>
                  <p
                    className={`mt-2 text-2xl sm:text-3xl font-bold tabular-nums ${
                      runway.remainingBudget < 0 ? "text-red-600" : "text-slate-900"
                    }`}
                  >
                    {hasMonthlyLimit ? formatInr(runway.remainingBudget) : "Not set"}
                  </p>
                  {hasMonthlyLimit ? (
                    <div className="mt-2.5 space-y-1.5">
                      <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all ${
                            runway.status === "EXHAUSTED"
                              ? "bg-red-600"
                              : runway.status === "AT_RISK"
                              ? "bg-amber-500"
                              : "bg-blue-600"
                          }`}
                          style={{ width: `${progressBarWidth}%` }}
                        />
                      </div>
                      <p className="text-xs text-slate-500 tabular-nums">
                        Monthly budget: <span className="font-semibold text-slate-700">{formatInr(runway.monthlyLimit)}</span>
                      </p>
                    </div>
                  ) : (
                    <p className="mt-1.5 text-xs text-slate-500">
                      Set your monthly limit below to track remaining balance.
                    </p>
                  )}
                </div>

                {/* Card 3: Total Spent */}
                <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <p className="text-xs font-semibold text-slate-500 uppercase tracking-wide">
                    Total Spent
                  </p>
                  <p className="mt-2 text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
                    {formatInr(runway.totalSpent)}
                  </p>
                  <p className="mt-2 text-xs text-slate-500 tabular-nums">
                    {hasMonthlyLimit ? (
                      <>
                        <span
                          className={`font-semibold ${
                            spentPercent >= 100
                              ? "text-red-600"
                              : runway.status === "AT_RISK"
                              ? "text-amber-600"
                              : "text-green-600"
                          }`}
                        >
                          {spentPercent}% of budget
                        </span>{" "}
                        spent · Burn {formatInr(runway.dailyBurnRate)}/day
                      </>
                    ) : (
                      `Current daily burn: ${formatInr(runway.dailyBurnRate)}/day`
                    )}
                  </p>
                </div>
              </section>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
              <RunwayCard
                month={analyticsMonth}
                data={budgetData}
                loading={budgetLoading}
                error={budgetError}
                isDemo={isDemo}
                onRetry={loadBudget}
                onBudgetSaved={triggerReload}
              />

              <QuickAdd isDemo={isDemo} onExpenseAdded={triggerReload} />
            </div>

            <ChartsPanel
              summary={summary}
              loading={summaryLoading}
              error={summaryError}
              onRetry={loadSummary}
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
              <InsightsCard
                insights={insights}
                loading={insightsLoading}
                error={insightsError}
                onRetry={loadInsights}
              />

              <SuggestionsCard month={analyticsMonth} isDemo={isDemo} />
            </div>

            <WhatIfSlider
              month={analyticsMonth}
              categoryTotals={summary?.categoryTotals || []}
              refreshTick={reloadTick}
            />
          </>
        )}
      </main>
    </div>
  );
}
