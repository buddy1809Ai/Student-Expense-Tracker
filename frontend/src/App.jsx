import React, { useState, useEffect, useCallback } from "react";
import {
  authApi,
  budgetApi,
  clearStoredToken,
  expenseApi,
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

export default function App() {
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(() => Boolean(getStoredToken()));

  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentIstMonth());
  const [selectedCategory, setSelectedCategory] = useState("All");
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

  const handleAuthSuccess = ({ token, user: nextUser }) => {
    setStoredToken(token);
    setUser(nextUser);
    setSelectedMonth(getCurrentIstMonth());
    setSelectedCategory("All");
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

  const triggerReload = () => setReloadTick((n) => n + 1);
  const isDemo = Boolean(user.isDemo);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="border-b border-slate-200 bg-white">
        <div className="max-w-5xl mx-auto px-3 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-bold tracking-tight text-slate-900">
              PocketLedger
            </h1>
            <p className="text-xs text-slate-500">
              Budget set karo, aaj ka safe kharcha dekho, aur what-if simulate karo
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <span className="text-xs font-semibold text-slate-700">{user.name}</span>
            {isDemo && (
              <span className="rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                Demo Mode
              </span>
            )}
            <button
              type="button"
              onClick={handleLogout}
              className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sign out
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-3 sm:px-6 py-6 space-y-5">
        {isDemo && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs sm:text-sm text-blue-800">
            Viewing the shared <strong>read-only demo student month</strong>. Sign out and
            register your own account to add, edit, or delete expenses.
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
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

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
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
      </main>
    </div>
  );
}
