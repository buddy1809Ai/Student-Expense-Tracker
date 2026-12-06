import React, { useState, useEffect } from "react";
import { EXPENSE_CATEGORIES, budgetApi, formatInr } from "../api";

const WHATIF_CATEGORIES = EXPENSE_CATEGORIES.filter((c) => c !== "Uncategorized");

export default function WhatIfSlider({
  month,
  categoryTotals = [],
  refreshTick = 0,
}) {
  const [category, setCategory] = useState("Food");
  const [reduction, setReduction] = useState(20);
  const [simulation, setSimulation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryTick, setRetryTick] = useState(0);

  // Default to highest-spending category if Food has 0 spend
  useEffect(() => {
    if (categoryTotals.length > 0 && !categoryTotals.some((c) => c.category === category)) {
      const firstValid = categoryTotals.find((c) => WHATIF_CATEGORIES.includes(c.category));
      if (firstValid) setCategory(firstValid.category);
    }
  }, [categoryTotals, category]);

  // Debounce backend simulation calls by 300ms so dragging slider does not spam the API
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError("");

    const timerId = setTimeout(async () => {
      try {
        const res = await budgetApi.whatif({ category, reduction, month });
        if (!cancelled) {
          setSimulation(res.simulation || null);
        }
      } catch (err) {
        if (!cancelled) {
          setError(err.message || "Could not simulate what-if scenario.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timerId);
    };
  }, [month, category, reduction, refreshTick, retryTick]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-base font-bold text-slate-900">What-If Simulator</h2>
          <p className="text-xs text-slate-500">
            Agar aap ek category ka kharcha kam karein toh kitna bachega?
          </p>
        </div>
        {loading && (
          <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
            Calculating...
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="whatif-category" className="block text-xs font-semibold text-slate-700 mb-1">
            Category to Reduce
          </label>
          <select
            id="whatif-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500"
          >
            {WHATIF_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label htmlFor="whatif-range" className="text-xs font-semibold text-slate-700">
              Cut Percentage
            </label>
            <span className="rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-900 tabular-nums">
              {reduction}%
            </span>
          </div>
          <input
            id="whatif-range"
            type="range"
            min="0"
            max="100"
            step="5"
            value={reduction}
            onChange={(e) => setReduction(Number(e.target.value))}
            className="w-full accent-blue-600 cursor-pointer mt-1.5"
          />
        </div>
      </div>

      {loading && !simulation && (
        <div className="mt-4 space-y-2.5" aria-label="Loading what-if result">
          <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
          <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
        </div>
      )}

      {!loading && error && (
        <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setRetryTick((n) => n + 1)}
            className="mt-2 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700"
          >
            Retry
          </button>
        </div>
      )}

      {!error && !loading && !simulation && (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-4 text-center text-xs text-slate-500">
          Move the slider to run a backend what-if projection.
        </div>
      )}

      {!error && simulation && (
        <div className={`mt-4 space-y-3 transition-opacity ${loading ? "opacity-60" : "opacity-100"}`}>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
            {simulation.message}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold text-slate-500">Month-End Savings</p>
              <p className="mt-1 text-base font-bold text-emerald-700 tabular-nums">
                {formatInr(simulation.projectedSavings)}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {formatInr(simulation.dailySavings)}/day saved
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold text-slate-500">Projected Burn Rate</p>
              <p className="mt-1 text-base font-bold text-slate-900 tabular-nums">
                {formatInr(simulation.newDailyBurnRate)}/d
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                From {formatInr(simulation.currentDailyBurnRate)}/d
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3">
              <p className="text-[11px] font-semibold text-slate-500">Runway Impact</p>
              <p className="mt-1 text-base font-bold text-blue-700 tabular-nums">
                {simulation.newDaysLeft === null
                  ? "No burn"
                  : simulation.runwayGainDays > 0
                  ? `+${simulation.runwayGainDays} days`
                  : `${simulation.runwayGainDays} days`}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {simulation.newDaysLeft === null
                  ? "Burn rate drops to Rs 0"
                  : `New runway: ${simulation.newDaysLeft}d`}
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
