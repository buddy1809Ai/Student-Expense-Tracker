import React, { useState, useEffect, useCallback } from "react";
import {
  aiApi,
  authApi,
  budgetApi,
  clearStoredToken,
  expenseApi,
  getCurrentIstMonth,
  getStoredToken,
  getTodayIstDate,
  setStoredToken,
} from "./api";
import useIsDesktop from "./useIsDesktop";
import AuthForm from "./components/AuthForm";
import DesktopLayout from "./components/DesktopLayout";
import MobileLayout from "./components/MobileLayout";

function createInitialQuickAddDraft() {
  return {
    amount: "",
    category: "Food",
    date: getTodayIstDate(),
    note: "",
  };
}

export default function App() {
  const isDesktop = useIsDesktop();

  // 1. Auth & session state
  const [user, setUser] = useState(null);
  const [authChecking, setAuthChecking] = useState(() => Boolean(getStoredToken()));
  const [authLoadError, setAuthLoadError] = useState("");
  const [authRetryTick, setAuthRetryTick] = useState(0);

  // 2. Active filters & refresh trigger
  const [selectedMonth, setSelectedMonth] = useState(() => getCurrentIstMonth());
  const [selectedCategory, setSelectedCategory] = useState("All");
  const [reloadTick, setReloadTick] = useState(0);

  // 3. Backend expense, analytics, and budget data
  const analyticsMonth = selectedMonth || getCurrentIstMonth();
  const [expenses, setExpenses] = useState([]);
  const [listLoading, setListLoading] = useState(false);
  const [listError, setListError] = useState("");

  const [summary, setSummary] = useState(null);
  const [summaryLoading, setSummaryLoading] = useState(false);
  const [summaryError, setSummaryError] = useState("");

  const [insights, setInsights] = useState(null);
  const [insightsLoading, setInsightsLoading] = useState(false);
  const [insightsError, setInsightsError] = useState("");

  const [budgetData, setBudgetData] = useState(null);
  const [budgetLoading, setBudgetLoading] = useState(false);
  const [budgetError, setBudgetError] = useState("");

  // 4. Lifted shared UI state (preserved across desktop/mobile resize and tab changes)
  // 4a. AI tips state (avoids losing tips or spending daily quota when remounting)
  const [aiTipsData, setAiTipsData] = useState(null);
  const [aiTipsLoading, setAiTipsLoading] = useState(false);
  const [aiTipsError, setAiTipsError] = useState("");

  // 4b. QuickAdd draft state (keeps typed form fields when sheet closes on desktop resize)
  const [quickAddDraft, setQuickAddDraft] = useState(createInitialQuickAddDraft);

  // 4c. What-If simulator controls & cached projection (preserves slider + skips tab refetch)
  const [whatIfCategory, setWhatIfCategory] = useState("Food");
  const [whatIfReduction, setWhatIfReduction] = useState(20);
  const [whatIfCache, setWhatIfCache] = useState({ key: "", simulation: undefined });

  const handleWhatIfCached = useCallback((key, simulation) => {
    setWhatIfCache({ key, simulation });
  }, []);

  const handleLogout = useCallback(() => {
    clearStoredToken();
    setUser(null);
    setAuthLoadError("");
    setExpenses([]);
    setSummary(null);
    setInsights(null);
    setBudgetData(null);
    setListError("");
    setSummaryError("");
    setInsightsError("");
    setBudgetError("");
    setAiTipsData(null);
    setAiTipsError("");
    setAiTipsLoading(false);
    setQuickAddDraft(createInitialQuickAddDraft());
    setWhatIfCategory("Food");
    setWhatIfReduction(20);
    setWhatIfCache({ key: "", simulation: undefined });
  }, []);

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setAuthChecking(false);
      setAuthLoadError("");
      return undefined;
    }

    const controller = new AbortController();
    let cancelled = false;
    setAuthChecking(true);
    setAuthLoadError("");

    authApi
      .me()
      .then((res) => {
        if (!cancelled) {
          setUser(res.user);
          setAuthLoadError("");
        }
      })
      .catch((err) => {
        if (err && err.name === "AbortError") return;
        console.error("[PocketLedger Auth Check Error]", err?.status || "network", err?.message || err);
        if (err?.status === 401) {
          clearStoredToken();
          if (!cancelled) setUser(null);
        } else if (!cancelled) {
          // Preserve stored JWT on temporary server wake-up or network failure so user can retry
          setAuthLoadError(err?.message || "Cannot reach backend server. Check that backend is running.");
        }
      })
      .finally(() => {
        if (!cancelled) setAuthChecking(false);
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [authRetryTick]);

  // Reset AI tips when month or signed-in user changes
  useEffect(() => {
    setAiTipsData(null);
    setAiTipsError("");
  }, [analyticsMonth, user?.id]);

  const loadExpenses = useCallback(
    async (signal) => {
      if (!user) return;
      setListLoading(true);
      setListError("");
      try {
        const data = await expenseApi.list(
          {
            month: selectedMonth,
            category: selectedCategory,
          },
          { signal }
        );
        if (!signal?.aborted) {
          setExpenses(data.expenses || []);
        }
      } catch (err) {
        if (err && err.name === "AbortError") return;
        console.error("[PocketLedger Expenses Error]", err?.status || "network", err?.message || err);
        if (err.status === 401) {
          handleLogout();
          return;
        }
        setListError(err.message || "Could not load expenses.");
      } finally {
        if (!signal?.aborted) {
          setListLoading(false);
        }
      }
    },
    [user, selectedMonth, selectedCategory, handleLogout]
  );

  const loadSummary = useCallback(
    async (signal) => {
      if (!user) return;
      setSummaryLoading(true);
      setSummaryError("");
      try {
        const data = await expenseApi.summary(analyticsMonth, { signal });
        if (!signal?.aborted) {
          setSummary(data);
        }
      } catch (err) {
        if (err && err.name === "AbortError") return;
        console.error("[PocketLedger Summary Error]", err?.status || "network", err?.message || err);
        if (err.status === 401) {
          handleLogout();
          return;
        }
        setSummaryError(err.message || "Could not load charts.");
      } finally {
        if (!signal?.aborted) {
          setSummaryLoading(false);
        }
      }
    },
    [user, analyticsMonth, handleLogout]
  );

  const loadInsights = useCallback(
    async (signal) => {
      if (!user) return;
      setInsightsLoading(true);
      setInsightsError("");
      try {
        const data = await expenseApi.insights(analyticsMonth, { signal });
        if (!signal?.aborted) {
          setInsights(data);
        }
      } catch (err) {
        if (err && err.name === "AbortError") return;
        console.error("[PocketLedger Insights Error]", err?.status || "network", err?.message || err);
        if (err.status === 401) {
          handleLogout();
          return;
        }
        setInsightsError(err.message || "Could not load insights.");
      } finally {
        if (!signal?.aborted) {
          setInsightsLoading(false);
        }
      }
    },
    [user, analyticsMonth, handleLogout]
  );

  const loadBudget = useCallback(
    async (signal) => {
      if (!user) return;
      setBudgetLoading(true);
      setBudgetError("");
      try {
        const data = await budgetApi.get(analyticsMonth, { signal });
        if (!signal?.aborted) {
          setBudgetData(data);
        }
      } catch (err) {
        if (err && err.name === "AbortError") return;
        console.error("[PocketLedger Budget Error]", err?.status || "network", err?.message || err);
        if (err.status === 401) {
          handleLogout();
          return;
        }
        setBudgetError(err.message || "Could not load runway.");
      } finally {
        if (!signal?.aborted) {
          setBudgetLoading(false);
        }
      }
    },
    [user, analyticsMonth, handleLogout]
  );

  const handleFetchAiTips = useCallback(
    async (monthToLoad = analyticsMonth) => {
      if (!user) return;
      setAiTipsLoading(true);
      setAiTipsError("");
      try {
        const res = await aiApi.suggestions(monthToLoad);
        setAiTipsData(res);
      } catch (err) {
        console.error("[PocketLedger AI Tips Error]", err?.status || "network", err?.message || err);
        if (err.status === 401) {
          handleLogout();
          return;
        }
        setAiTipsError(err.message || "suggestions abhi available nahi");
      } finally {
        setAiTipsLoading(false);
      }
    },
    [user, analyticsMonth, handleLogout]
  );

  useEffect(() => {
    const controller = new AbortController();
    loadExpenses(controller.signal);
    return () => controller.abort();
  }, [loadExpenses, reloadTick]);

  useEffect(() => {
    const controller = new AbortController();
    loadSummary(controller.signal);
    loadInsights(controller.signal);
    loadBudget(controller.signal);
    return () => controller.abort();
  }, [loadSummary, loadInsights, loadBudget, reloadTick]);

  const handleAuthSuccess = ({ token, user: nextUser }) => {
    setStoredToken(token);
    setUser(nextUser);
    setAuthLoadError("");
    setSelectedMonth(getCurrentIstMonth());
    setSelectedCategory("All");
    setAiTipsData(null);
    setAiTipsError("");
    setQuickAddDraft(createInitialQuickAddDraft());
    setWhatIfCategory("Food");
    setWhatIfReduction(20);
    setWhatIfCache({ key: "", simulation: undefined });
  };

  if (authChecking) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center px-4">
        <p className="text-sm font-semibold text-slate-600">Loading your workspace...</p>
      </div>
    );
  }

  if (authLoadError && !user) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center px-4">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-sm space-y-4">
          <h1 className="text-lg font-bold text-slate-900">Connection Issue</h1>
          <p className="text-sm text-red-700 bg-red-50 border border-red-200 rounded-xl px-3.5 py-2.5">
            {authLoadError}
          </p>
          <div className="flex flex-col sm:flex-row gap-2.5">
            <button
              type="button"
              onClick={() => setAuthRetryTick((n) => n + 1)}
              className="flex-1 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700"
            >
              Retry Connection
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Sign Out
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthForm onAuthSuccess={handleAuthSuccess} />;
  }

  const triggerReload = () => setReloadTick((n) => n + 1);

  const handleExpenseAdded = () => {
    setQuickAddDraft((prev) => ({
      ...prev,
      amount: "",
      note: "",
    }));
    triggerReload();
  };

  const isDemo = Boolean(user.isDemo);
  const runway = budgetData?.runway || null;
  const hasMonthlyLimit = Boolean(runway && runway.monthlyLimit > 0);
  const spentPercent = hasMonthlyLimit
    ? Math.round((runway.totalSpent / runway.monthlyLimit) * 100)
    : 0;
  const progressBarWidth = hasMonthlyLimit ? Math.min(100, Math.max(0, spentPercent)) : 0;

  const sharedLayoutProps = {
    user,
    isDemo,
    onLogout: handleLogout,
    analyticsMonth,
    selectedMonth,
    selectedCategory,
    onMonthChange: setSelectedMonth,
    onCategoryChange: setSelectedCategory,
    expenses,
    listLoading,
    listError,
    onRetryExpenses: () => loadExpenses(),
    summary,
    summaryLoading,
    summaryError,
    onRetrySummary: () => loadSummary(),
    insights,
    insightsLoading,
    insightsError,
    onRetryInsights: () => loadInsights(),
    budgetData,
    budgetLoading,
    budgetError,
    onRetryBudget: () => loadBudget(),
    runway,
    hasMonthlyLimit,
    spentPercent,
    progressBarWidth,
    reloadTick,
    onDataChanged: triggerReload,
    quickAddDraft,
    onQuickAddDraftChange: setQuickAddDraft,
    onExpenseAdded: handleExpenseAdded,
    aiTipsData,
    aiTipsLoading,
    aiTipsError,
    onFetchAiTips: handleFetchAiTips,
    whatIfCategory,
    whatIfReduction,
    onWhatIfCategoryChange: setWhatIfCategory,
    onWhatIfReductionChange: setWhatIfReduction,
    whatIfCachedKey: whatIfCache.key,
    whatIfCachedSimulation: whatIfCache.simulation,
    onWhatIfCached: handleWhatIfCached,
  };

  return isDesktop ? (
    <DesktopLayout {...sharedLayoutProps} />
  ) : (
    <MobileLayout key={user.id} {...sharedLayoutProps} />
  );
}
