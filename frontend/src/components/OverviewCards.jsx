import React from "react";
import { formatInr } from "../api";

export default function OverviewCards({
  budgetLoading = false,
  runway = null,
  hasMonthlyLimit = false,
  spentPercent = 0,
  progressBarWidth = 0,
}) {
  if (budgetLoading && !runway) {
    return (
      <section aria-label="Loading financial overview" className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
        <div className="col-span-2 md:col-span-1 h-28 rounded-2xl border border-slate-200 bg-white animate-pulse" />
        <div className="col-span-1 h-24 md:h-28 rounded-2xl border border-slate-200 bg-white animate-pulse" />
        <div className="col-span-1 h-24 md:h-28 rounded-2xl border border-slate-200 bg-white animate-pulse" />
      </section>
    );
  }

  if (!runway) {
    return null;
  }

  return (
    <section aria-label="Financial Overview" className="grid grid-cols-2 md:grid-cols-3 gap-3 md:gap-4">
      {/* Card 1: Daily budget, rest of month (highlighted wallet hero card on mobile) */}
      <div className="col-span-2 md:col-span-1 rounded-2xl border border-blue-200 bg-white p-4 md:p-5 shadow-sm ring-1 ring-blue-100">
        <div className="flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-blue-700 uppercase tracking-wide">
            Daily budget, rest of month
          </p>
          <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-semibold text-blue-700 shrink-0">
            Daily Limit
          </span>
        </div>
        <p className="mt-2 text-3xl font-bold text-blue-600 tabular-nums">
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
      <div className="col-span-1 min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 md:p-5 shadow-sm">
        <p className="text-[11px] md:text-xs font-semibold text-slate-500 uppercase tracking-wide">
          Remaining Budget
        </p>
        <p
          className={`mt-1.5 md:mt-2 text-lg md:text-3xl font-bold tabular-nums ${
            runway.remainingBudget < 0 ? "text-red-600" : "text-slate-900"
          }`}
        >
          {hasMonthlyLimit ? formatInr(runway.remainingBudget) : "Not set"}
        </p>
        {hasMonthlyLimit ? (
          <div className="mt-2 md:mt-2.5 space-y-1.5">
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
            <p className="text-[11px] md:text-xs text-slate-500 tabular-nums leading-snug">
              Monthly budget:{" "}
              <span className="font-semibold text-slate-700">
                {formatInr(runway.monthlyLimit)}
              </span>
            </p>
          </div>
        ) : (
          <p className="mt-1.5 text-[11px] md:text-xs text-slate-500 leading-snug">
            Set your monthly limit below to track balance.
          </p>
        )}
      </div>

      {/* Card 3: Total Spent */}
      <div className="col-span-1 min-w-0 rounded-2xl border border-slate-200 bg-white p-3.5 md:p-5 shadow-sm">
        <p className="text-[11px] md:text-xs font-semibold text-slate-500 uppercase tracking-wide">
          Total Spent
        </p>
        <p className="mt-1.5 md:mt-2 text-lg md:text-3xl font-bold text-slate-900 tabular-nums">
          {formatInr(runway.totalSpent)}
        </p>
        <p className="mt-1.5 md:mt-2 text-[11px] md:text-xs text-slate-500 tabular-nums leading-snug">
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
  );
}
