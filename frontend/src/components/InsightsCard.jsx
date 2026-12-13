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
    <section className="h-full rounded-2xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm flex flex-col">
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
        <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          <p>{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700"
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
          <div className="mt-4 flex-1 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 flex flex-col items-center justify-center text-center">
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
                <p className="text-xs font-medium text-slate-500">
                  {insights.currentMonth} vs {insights.previousMonth}
                </p>
                <p className="mt-0.5 text-base font-bold text-slate-900 tabular-nums">
                  {formatInr(insights.currentTotal)}{" "}
                  <span className="text-xs font-medium text-slate-500">
                    vs {formatInr(insights.previousTotal)}
                  </span>
                </p>
              </div>
              <span
                className={`rounded-full border px-2.5 py-1 text-xs font-semibold tabular-nums ${
                  insights.overallStatus === "new_spend"
                    ? "bg-blue-50 text-blue-700 border-blue-200"
                    : insights.overallChangePercent > 0
                    ? "bg-red-50 text-red-700 border-red-200"
                    : insights.overallChangePercent < 0
                    ? "bg-green-50 text-green-700 border-green-200"
                    : "bg-slate-100 text-slate-700 border-slate-200"
                }`}
              >
                {formatChangeLabel(
                  insights.overallChangePercent,
                  insights.overallStatus === "new_spend"
                )}
              </span>
            </div>

            <div className="space-y-2 max-h-72 md:max-h-60 overflow-y-auto pr-1">
              {insights.categoryChanges.map((row) => (
                <div
                  key={row.category}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-white px-3 md:px-3.5 py-2.5 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-semibold text-slate-800 truncate">{row.category}</p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {formatInr(row.currentTotal)} vs {formatInr(row.previousTotal)}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-lg border px-2.5 py-0.5 font-semibold tabular-nums ${
                      row.isNewCategorySpend || row.changePercent === null
                        ? "bg-blue-50 text-blue-700 border-blue-200"
                        : row.changePercent > 0
                        ? "bg-red-50 text-red-700 border-red-200"
                        : row.changePercent < 0
                        ? "bg-green-50 text-green-700 border-green-200"
                        : "bg-slate-100 text-slate-600 border-slate-200"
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
