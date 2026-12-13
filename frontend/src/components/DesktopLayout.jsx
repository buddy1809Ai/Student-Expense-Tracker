import React, { useState, useEffect } from "react";
import { formatMonthLabel } from "../api";
import ProfileMenu from "./ProfileMenu";
import OverviewCards from "./OverviewCards";
import RunwayCard from "./RunwayCard";
import QuickAdd from "./QuickAdd";
import ChartsPanel from "./ChartsPanel";
import InsightsCard from "./InsightsCard";
import SuggestionsCard from "./SuggestionsCard";
import WhatIfSlider from "./WhatIfSlider";
import ExpenseList from "./ExpenseList";

export default function DesktopLayout({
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
  const [showHistory, setShowHistory] = useState(false);

  useEffect(() => {
    if (!showHistory && user) {
      window.scrollTo(0, 0);
    }
  }, [showHistory, user]);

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
              onClick={() => setShowHistory((prev) => !prev)}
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
            <ProfileMenu user={user} isDemo={isDemo} onLogout={onLogout} />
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
                onClick={() => setShowHistory(false)}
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
              onMonthChange={onMonthChange}
              onCategoryChange={onCategoryChange}
              onRetry={onRetryExpenses}
              onChanged={onDataChanged}
            />
          </div>
        ) : (
          <>
            <OverviewCards
              budgetLoading={budgetLoading}
              runway={runway}
              hasMonthlyLimit={hasMonthlyLimit}
              spentPercent={spentPercent}
              progressBarWidth={progressBarWidth}
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
              <RunwayCard
                month={analyticsMonth}
                data={budgetData}
                loading={budgetLoading}
                error={budgetError}
                isDemo={isDemo}
                onRetry={onRetryBudget}
                onBudgetSaved={onDataChanged}
              />

              <QuickAdd
                isDemo={isDemo}
                draft={quickAddDraft}
                onDraftChange={onQuickAddDraftChange}
                onExpenseAdded={onExpenseAdded}
              />
            </div>

            <ChartsPanel
              summary={summary}
              loading={summaryLoading}
              error={summaryError}
              onRetry={onRetrySummary}
            />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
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
            </div>

            <WhatIfSlider
              month={analyticsMonth}
              categoryTotals={summary?.categoryTotals || []}
              refreshTick={reloadTick}
              category={whatIfCategory}
              reduction={whatIfReduction}
              onCategoryChange={onWhatIfCategoryChange}
              onReductionChange={onWhatIfReductionChange}
            />
          </>
        )}
      </main>
    </div>
  );
}
