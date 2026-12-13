import React, { useState, useEffect, useRef } from "react";
import { getCurrentIstMonth } from "../api";
import ProfileMenu from "./ProfileMenu";
import OverviewCards from "./OverviewCards";
import RunwayCard from "./RunwayCard";
import ChartsPanel from "./ChartsPanel";
import InsightsCard from "./InsightsCard";
import SuggestionsCard from "./SuggestionsCard";
import WhatIfSlider from "./WhatIfSlider";
import ExpenseList from "./ExpenseList";
import QuickAddSheet from "./QuickAddSheet";
import BottomNav from "./BottomNav";

function formatShortMonthOption(monthStr) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthStr || "").trim());
  if (!match) return monthStr || "";
  const utcDate = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(utcDate);
}

function getRecentMonths(activeMonth) {
  const current = getCurrentIstMonth();
  const [yr, mo] = current.split("-").map(Number);
  const options = [];
  for (let i = 0; i < 12; i += 1) {
    const d = new Date(Date.UTC(yr, mo - 1 - i, 1));
    const y = d.getUTCFullYear();
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    options.push(`${y}-${m}`);
  }
  if (activeMonth && !options.includes(activeMonth)) {
    options.unshift(activeMonth);
  }
  return options;
}

export default function MobileLayout({
  user,
  isDemo,
  onLogout,
  analyticsMonth,
  selectedMonth,
  selectedCategory,
  onMonthChange,
  onCategoryChange,
  expenses,
  listLoading,
  listError,
  onRetryExpenses,
  summary,
  summaryLoading,
  summaryError,
  onRetrySummary,
  insights,
  insightsLoading,
  insightsError,
  onRetryInsights,
  budgetData,
  budgetLoading,
  budgetError,
  onRetryBudget,
  runway,
  hasMonthlyLimit,
  spentPercent,
  progressBarWidth,
  reloadTick,
  onDataChanged,
  quickAddDraft,
  onQuickAddDraftChange,
  onExpenseAdded,
  aiTipsData,
  aiTipsLoading,
  aiTipsError,
  onFetchAiTips,
  whatIfCategory,
  whatIfReduction,
  onWhatIfCategoryChange,
  onWhatIfReductionChange,
  whatIfCachedKey,
  whatIfCachedSimulation,
  onWhatIfCached,
}) {
  const [activeTab, setActiveTab] = useState("home");
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const [addedNotice, setAddedNotice] = useState(false);
  const fabButtonRef = useRef(null);

  const monthOptions = getRecentMonths(analyticsMonth);

  // Reset to Home tab whenever signed-in user changes (login, register, demo, sign-out)
  useEffect(() => {
    setActiveTab("home");
    setIsQuickAddOpen(false);
    setAddedNotice(false);
  }, [user?.id]);

  // Auto-hide mobile expense added toast after a brief confirmation
  useEffect(() => {
    if (!addedNotice) return undefined;
    const timer = setTimeout(() => setAddedNotice(false), 3500);
    return () => clearTimeout(timer);
  }, [addedNotice]);

  // Scroll to top smoothly when changing mobile bottom tabs
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [activeTab]);

  const handleCloseSheet = () => {
    setIsQuickAddOpen(false);
    fabButtonRef.current?.focus();
  };

  const handleMobileExpenseAdded = () => {
    setAddedNotice(true);
    onExpenseAdded?.();
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
        <div className="px-4 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 shrink-0">
            <div className="h-8 w-8 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-sm">
              PL
            </div>
            <h1 className="text-[15px] font-bold tracking-tight text-slate-900 whitespace-nowrap">
              PocketLedger
            </h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Select month"
              value={analyticsMonth}
              onChange={(e) => onMonthChange?.(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 outline-none focus:border-blue-500 focus:bg-white"
            >
              {monthOptions.map((m) => (
                <option key={m} value={m}>
                  {formatShortMonthOption(m)}
                </option>
              ))}
            </select>
            <ProfileMenu user={user} isDemo={isDemo} onLogout={onLogout} />
          </div>
        </div>
      </header>

      <main
        style={{ paddingBottom: "calc(10rem + env(safe-area-inset-bottom))" }}
        className="px-4 sm:px-5 pt-4 space-y-4"
      >
        {isDemo && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs text-blue-800 leading-relaxed">
            Viewing <strong>read-only demo mode</strong>. Sign out and register your own account
            to add or edit expenses.
          </div>
        )}

        {addedNotice && (
          <div
            role="status"
            className="rounded-2xl border border-green-200 bg-green-50 px-3.5 py-2.5 text-xs font-medium text-green-800 flex items-center justify-between gap-2"
          >
            <span>Expense added successfully.</span>
            <button
              type="button"
              onClick={() => setAddedNotice(false)}
              aria-label="Dismiss notification"
              className="text-green-700 font-bold px-1"
            >
              &times;
            </button>
          </div>
        )}

        {activeTab === "home" && (
          <>
            <OverviewCards
              budgetLoading={budgetLoading}
              runway={runway}
              hasMonthlyLimit={hasMonthlyLimit}
              spentPercent={spentPercent}
              progressBarWidth={progressBarWidth}
            />

            <div className="rounded-2xl border border-blue-200 bg-white px-4 py-3 shadow-sm flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold text-slate-900">Quick Add Expense</p>
                <p className="text-xs text-slate-500">
                  {isDemo ? "Preview quick entry form (demo read-only)" : "Log amount, category & note in IST"}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsQuickAddOpen(true)}
                className="shrink-0 min-h-[40px] rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 transition-colors"
              >
                + Quick Add
              </button>
            </div>

            <RunwayCard
              month={analyticsMonth}
              data={budgetData}
              loading={budgetLoading}
              error={budgetError}
              isDemo={isDemo}
              onRetry={onRetryBudget}
              onBudgetSaved={onDataChanged}
            />
          </>
        )}

        {activeTab === "insights" && (
          <>
            <ChartsPanel
              summary={summary}
              loading={summaryLoading}
              error={summaryError}
              onRetry={onRetrySummary}
              compactMobile
            />

            <InsightsCard
              insights={insights}
              loading={insightsLoading}
              error={insightsError}
              onRetry={onRetryInsights}
            />

            <SuggestionsCard
              month={analyticsMonth}
              isDemo={isDemo}
              data={aiTipsData}
              loading={aiTipsLoading}
              error={aiTipsError}
              onFetch={onFetchAiTips}
            />

            <WhatIfSlider
              month={analyticsMonth}
              categoryTotals={summary?.categoryTotals || []}
              refreshTick={reloadTick}
              category={whatIfCategory}
              reduction={whatIfReduction}
              onCategoryChange={onWhatIfCategoryChange}
              onReductionChange={onWhatIfReductionChange}
              cachedKey={whatIfCachedKey}
              cachedSimulation={whatIfCachedSimulation}
              onSimulationCached={onWhatIfCached}
            />
          </>
        )}

        {activeTab === "history" && (
          <ExpenseList
            expenses={expenses}
            loading={listLoading}
            error={listError}
            selectedMonth={selectedMonth}
            selectedCategory={selectedCategory}
            isDemo={isDemo}
            onMonthChange={onMonthChange}
            onCategoryChange={onCategoryChange}
            onRetry={onRetryExpenses}
            onChanged={onDataChanged}
          />
        )}
      </main>

      <button
        ref={fabButtonRef}
        type="button"
        onClick={() => setIsQuickAddOpen(true)}
        aria-label="Open quick add expense"
        style={{ bottom: "calc(4.75rem + env(safe-area-inset-bottom))" }}
        className="fixed right-4 z-40 h-[52px] w-[52px] rounded-full bg-blue-600 text-white shadow-lg ring-4 ring-white flex items-center justify-center hover:bg-blue-700 focus:outline-none focus:ring-blue-500 transition-colors"
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
          className="h-6 w-6"
          aria-hidden="true"
        >
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>

      <BottomNav activeTab={activeTab} onTabChange={setActiveTab} />

      <QuickAddSheet
        open={isQuickAddOpen}
        isDemo={isDemo}
        draft={quickAddDraft}
        onDraftChange={onQuickAddDraftChange}
        onExpenseAdded={handleMobileExpenseAdded}
        onClose={handleCloseSheet}
      />
    </div>
  );
}
