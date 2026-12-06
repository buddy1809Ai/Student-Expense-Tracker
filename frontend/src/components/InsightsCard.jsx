import React from "react";
import { formatInr } from "../api";

function formatChangeLabel(changePercent, isNewSpend) {
  if (changePercent === null || isNewSpend) return "New spend";
  if (changePercent > 0) return `+${changePercent}%`;
  return `${changePercent}%`;
}

export default function InsightsCard({
  insights = null,
  loading = false,
  error = "",
  onRetry,
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="pb-4 border-b border-slate-100">
        <h2 className="text-base font-bold text-slate-900">Month-over-Month Insights</h2>
        <p className="text-xs text-slate-500">
          {insights
            ? `${insights.currentMonth} vs ${insights.previousMonth}`
            : "This month compared to previous month"}
        </p>
      </div>

      {loading && (
        <div className="mt-4 space-y-2.5" aria-label="Loading insights">
          <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
          <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
          <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
        </div>
      )}

      {!loading && error && (
        <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          <p>{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {!loading &&
        !error &&
        (!insights ||
          (insights.overallStatus === "no_spend" &&
            insights.categoryChanges.length === 0)) && (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
            <p className="text-sm font-medium text-slate-600">
              No spending data to compare yet.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Add expenses in this or previous month to see category percentage changes.
            </p>
          </div>
        )}

      {!loading &&
        !error &&
        insights &&
        (insights.overallStatus !== "no_spend" || insights.categoryChanges.length > 0) && (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs text-slate-500">This month vs last month</p>
                <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                  {formatInr(insights.currentTotal)}{" "}
                  <span className="text-xs font-medium text-slate-500">
                    vs {formatInr(insights.previousTotal)}
                  </span>
                </p>
              </div>
              <span
                className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                  insights.overallChangePercent === null || insights.overallChangePercent > 0
                    ? "bg-rose-50 text-rose-700 border border-rose-200"
                    : insights.overallChangePercent < 0
                    ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                    : "bg-slate-100 text-slate-700 border border-slate-200"
                }`}
              >
                {formatChangeLabel(
                  insights.overallChangePercent,
                  insights.overallStatus === "new_spend"
                )}
              </span>
            </div>

            <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
              {insights.categoryChanges.map((row) => (
                <div
                  key={row.category}
                  className="flex items-center justify-between gap-2 rounded-xl border border-slate-100 px-3 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">{row.category}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {formatInr(row.currentTotal)} vs {formatInr(row.previousTotal)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg px-2 py-0.5 font-semibold tabular-nums ${
                      row.changePercent === null || row.changePercent > 0
                        ? "bg-rose-50 text-rose-700"
                        : row.changePercent < 0
                        ? "bg-emerald-50 text-emerald-700"
                        : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {formatChangeLabel(row.changePercent, row.isNewCategorySpend)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
    </section>
  );
}
