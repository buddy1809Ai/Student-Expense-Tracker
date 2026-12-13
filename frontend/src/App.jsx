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

  // Reset AI tips when month or signed-in user changes
  useEffect(() => {
    setAiTipsData(null);
    setAiTipsError("");
  }, [analyticsMonth, user?.id]);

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

  const handleFetchAiTips = useCallback(
    async (monthToLoad = analyticsMonth) => {
      if (!user) return;
      setAiTipsLoading(true);
      setAiTipsError("");
      try {
        const res = await aiApi.suggestions(monthToLoad);
        setAiTipsData(res);
      } catch (err) {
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
    onRetryExpenses: loadExpenses,
    summary,
    summaryLoading,
    summaryError,
    onRetrySummary: loadSummary,
    insights,
    insightsLoading,
    insightsError,
    onRetryInsights: loadInsights,
    budgetData,
    budgetLoading,
    budgetError,
    onRetryBudget: loadBudget,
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
