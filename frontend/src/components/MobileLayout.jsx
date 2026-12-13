import React, { useState, useRef } from "react";
import { formatMonthLabel } from "../api";
import ProfileMenu from "./ProfileMenu";
import OverviewCards from "./OverviewCards";
import RunwayCard from "./RunwayCard";
import ChartsPanel from "./ChartsPanel";
import InsightsCard from "./InsightsCard";
import SuggestionsCard from "./SuggestionsCard";
import WhatIfSlider from "./WhatIfSlider";
import ExpenseList from "./ExpenseList";
import QuickAddSheet from "./QuickAddSheet";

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
}) {
  const [isQuickAddOpen, setIsQuickAddOpen] = useState(false);
  const fabButtonRef = useRef(null);

  const handleCloseSheet = () => {
    setIsQuickAddOpen(false);
    fabButtonRef.current?.focus();
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A]">
      <header className="border-b border-slate-200 bg-white">
        <div className="px-4 py-3.5 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="h-9 w-9 rounded-xl bg-blue-600 text-white flex items-center justify-center font-bold text-sm shrink-0 shadow-sm">
              PL
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-bold tracking-tight text-slate-900 truncate">
                PocketLedger
              </h1>
              <p className="text-[11px] text-slate-500 truncate">
                Manage your money. Spend smarter.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-600 tabular-nums whitespace-nowrap">
              {formatMonthLabel(analyticsMonth)}
            </span>
            <ProfileMenu user={user} isDemo={isDemo} onLogout={onLogout} />
          </div>
        </div>
      </header>

      <main className="px-4 py-5 pb-24 space-y-5">
        {isDemo && (
          <div className="rounded-2xl border border-blue-200 bg-blue-50 px-4 py-3 text-xs text-blue-800">
            Viewing the shared <strong>read-only demo student month</strong>. Sign out and
            register your own account to add, edit, or delete expenses.
          </div>
        )}

        <OverviewCards
          budgetLoading={budgetLoading}
          runway={runway}
          hasMonthlyLimit={hasMonthlyLimit}
          spentPercent={spentPercent}
          progressBarWidth={progressBarWidth}
        />

        <RunwayCard
          month={analyticsMonth}
          data={budgetData}
          loading={budgetLoading}
          error={budgetError}
          isDemo={isDemo}
          onRetry={onRetryBudget}
          onBudgetSaved={onDataChanged}
        />

        <ChartsPanel
          summary={summary}
          loading={summaryLoading}
          error={summaryError}
          onRetry={onRetrySummary}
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
        />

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
      </main>

      <button
        ref={fabButtonRef}
        type="button"
        onClick={() => setIsQuickAddOpen(true)}
        aria-label="Open quick add expense"
        style={{ bottom: "calc(1.25rem + env(safe-area-inset-bottom))" }}
        className="fixed right-4 z-40 h-14 w-14 rounded-full bg-blue-600 text-white text-2xl font-bold shadow-lg flex items-center justify-center hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors"
      >
        +
      </button>

      <QuickAddSheet
        open={isQuickAddOpen}
        isDemo={isDemo}
        draft={quickAddDraft}
        onDraftChange={onQuickAddDraftChange}
        onExpenseAdded={onExpenseAdded}
        onClose={handleCloseSheet}
      />
    </div>
  );
}
