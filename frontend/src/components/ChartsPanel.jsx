import React from "react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { formatInr } from "../api";

const CHART_COLORS = [
  "#2563eb",
  "#059669",
  "#d97706",
  "#7c3aed",
  "#0891b2",
  "#e11d48",
  "#475569",
  "#65a30d",
  "#ea580c",
  "#94a3b8",
];

export default function ChartsPanel({
  summary = null,
  loading = false,
  error = "",
  onRetry,
}) {
  const categoryTotals = summary?.categoryTotals || [];
  const monthlyTotals = summary?.monthlyTotals || [];
  const hasAnyMonthlySpend = monthlyTotals.some((m) => Number(m.total) > 0);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      {/* Category Pie Chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm min-w-0">
        <div className="pb-3 border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-900">Category Split</h2>
          <p className="text-xs text-slate-500">
            {summary?.month ? `${summary.month} total: ${formatInr(summary.monthTotal)}` : "Current month"}
          </p>
        </div>

        {loading && (
          <div className="mt-4 h-60 rounded-xl bg-slate-100 animate-pulse" aria-label="Loading category chart" />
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

        {!loading && !error && categoryTotals.length === 0 && (
          <div className="mt-4 h-60 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center p-4 text-center">
            <p className="text-sm font-medium text-slate-600">No expenses in this month yet.</p>
            <p className="mt-1 text-xs text-slate-500">
              Add an expense to see the category breakdown chart.
            </p>
          </div>
        )}

        {!loading && !error && categoryTotals.length > 0 && (
          <div className="mt-3">
            <div className="h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryTotals}
                    dataKey="total"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={48}
                    outerRadius={82}
                    paddingAngle={2}
                  >
                    {categoryTotals.map((entry, idx) => (
                      <Cell
                        key={entry.category}
                        fill={CHART_COLORS[idx % CHART_COLORS.length]}
                      />
                    ))}
                  </Pie>
                  <Tooltip formatter={(value) => formatInr(value)} />
                </PieChart>
              </ResponsiveContainer>
            </div>

            <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5">
              {categoryTotals.map((entry, idx) => (
                <div key={entry.category} className="flex items-center gap-1.5 text-xs text-slate-700">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                  />
                  <span className="font-medium">{entry.category}:</span>
                  <span className="font-semibold tabular-nums">{formatInr(entry.total)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* 6-Month Bar Chart */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm min-w-0">
        <div className="pb-3 border-b border-slate-100">
          <h2 className="text-base font-bold text-slate-900">6-Month Spending Trend</h2>
          <p className="text-xs text-slate-500">Monthly totals in IST</p>
        </div>

        {loading && (
          <div className="mt-4 h-60 rounded-xl bg-slate-100 animate-pulse" aria-label="Loading monthly chart" />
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

        {!loading && !error && !hasAnyMonthlySpend && (
          <div className="mt-4 h-60 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center p-4 text-center">
            <p className="text-sm font-medium text-slate-600">No spending recorded across these 6 months.</p>
            <p className="mt-1 text-xs text-slate-500">
              Your monthly comparison bars will appear once you add expenses.
            </p>
          </div>
        )}

        {!loading && !error && hasAnyMonthlySpend && (
          <div className="mt-4 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTotals} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="month" tick={{ fontSize: 11, fill: "#64748b" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748b" }} width={52} />
                <Tooltip formatter={(value) => formatInr(value)} />
                <Bar dataKey="total" fill="#2563eb" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </section>
    </div>
  );
}
