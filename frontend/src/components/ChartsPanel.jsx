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
  "#16a34a",
  "#f59e0b",
  "#0284c7",
  "#0d9488",
  "#dc2626",
  "#475569",
  "#65a30d",
  "#ea580c",
  "#94a3b8",
];

function formatCompactInrAxis(value) {
  const num = Number(value) || 0;
  if (num >= 1000) {
    const k = num / 1000;
    return `₹${Number.isInteger(k) ? k : k.toFixed(1)}k`;
  }
  return `₹${num}`;
}

function formatShortMonthTick(monthStr) {
  const match = /^(\d{4})-(\d{2})$/.exec(String(monthStr || "").trim());
  if (!match) return monthStr || "";
  const utcDate = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, 1));
  return new Intl.DateTimeFormat("en-US", { month: "short", timeZone: "UTC" }).format(utcDate);
}

export default function ChartsPanel({
  summary = null,
  loading = false,
  error = "",
  onRetry,
  compactMobile = false,
}) {
  const categoryTotals = summary?.categoryTotals || [];
  const monthlyTotals = summary?.monthlyTotals || [];
  const hasAnyMonthlySpend = monthlyTotals.some((m) => Number(m.total) > 0);
  const monthTotal = Number(summary?.monthTotal) || 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-stretch">
      {/* Category Pie Chart */}
      <section className="h-full rounded-2xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm min-w-0 flex flex-col justify-between">
        <div>
          <div className="pb-3 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-slate-900">Category Split</h2>
              <p className="text-xs text-slate-500">
                {summary?.month
                  ? `${summary.month} total: ${formatInr(summary.monthTotal)}`
                  : "Current month breakdown"}
              </p>
            </div>
            {categoryTotals.length > 0 && (
              <span className="text-xs font-medium text-slate-500">
                {categoryTotals.length} {categoryTotals.length === 1 ? "category" : "categories"}
              </span>
            )}
          </div>

          {loading && (
            <div className="mt-4 h-64 rounded-xl bg-slate-100 animate-pulse" aria-label="Loading category chart" />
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

          {!loading && !error && categoryTotals.length === 0 && (
            <div className="mt-4 h-64 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center p-4 text-center">
              <p className="text-sm font-medium text-slate-600">No expenses in this month yet.</p>
              <p className="mt-1 text-xs text-slate-500">
                Add an expense to see the category breakdown chart.
              </p>
            </div>
          )}

          {!loading && !error && categoryTotals.length > 0 && (
            <div className="mt-4">
              <div className="h-56 w-full">
                <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                  <PieChart>
                    <Pie
                      data={categoryTotals}
                      dataKey="total"
                      nameKey="category"
                      cx="50%"
                      cy="50%"
                      innerRadius={52}
                      outerRadius={84}
                      paddingAngle={2}
                      isAnimationActive={false}
                    >
                      {categoryTotals.map((entry, idx) => (
                        <Cell
                          key={entry.category}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value) => formatInr(value)}
                      contentStyle={{
                        backgroundColor: "#ffffff",
                        borderColor: "#e2e8f0",
                        borderRadius: "12px",
                        fontSize: "12px",
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>

              <div className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2">
                {categoryTotals.map((entry, idx) => {
                  const pct =
                    monthTotal > 0 ? Math.round((Number(entry.total) / monthTotal) * 100) : 0;
                  return (
                    <div
                      key={entry.category}
                      className="flex items-center justify-between gap-2 text-xs text-slate-700 min-w-0"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                        />
                        <span className="font-medium truncate">{entry.category}</span>
                      </div>
                      <span className="font-semibold text-slate-900 tabular-nums shrink-0">
                        {formatInr(entry.total)}{" "}
                        <span className="text-[11px] font-normal text-slate-500">({pct}%)</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* 6-Month Bar Chart */}
      <section className="h-full rounded-2xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm min-w-0 flex flex-col justify-between">
        <div className="h-full flex flex-col">
          <div className="pb-3 border-b border-slate-100">
            <h2 className="text-base font-bold text-slate-900">6-Month Spending Trend</h2>
            <p className="text-xs text-slate-500">Monthly spending totals (IST)</p>
          </div>

          {loading && (
            <div className="mt-4 h-64 rounded-xl bg-slate-100 animate-pulse" aria-label="Loading monthly chart" />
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

          {!loading && !error && !hasAnyMonthlySpend && (
            <div className="mt-4 flex-1 min-h-[16rem] rounded-xl border border-dashed border-slate-200 bg-slate-50/70 flex flex-col items-center justify-center p-4 text-center">
              <p className="text-sm font-medium text-slate-600">No spending recorded across these 6 months.</p>
              <p className="mt-1 text-xs text-slate-500">
                Your monthly comparison bars will appear once you add expenses.
              </p>
            </div>
          )}

          {!loading && !error && hasAnyMonthlySpend && (
            <div className="mt-4 flex-1 min-h-[17rem] w-full">
              <ResponsiveContainer width="100%" height="100%" minWidth={0}>
                <BarChart data={monthlyTotals} margin={{ top: 10, right: 10, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                  <XAxis
                    dataKey="month"
                    tickFormatter={compactMobile ? formatShortMonthTick : undefined}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={{ stroke: "#e2e8f0" }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={formatCompactInrAxis}
                    tick={{ fontSize: 11, fill: "#64748b" }}
                    axisLine={false}
                    tickLine={false}
                    width={compactMobile ? 44 : 54}
                  />
                  <Tooltip
                    formatter={(value) => [formatInr(value), "Total Spent"]}
                    contentStyle={{
                      backgroundColor: "#ffffff",
                      borderColor: "#e2e8f0",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Bar
                    dataKey="total"
                    fill="#2563eb"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={40}
                    isAnimationActive={false}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
