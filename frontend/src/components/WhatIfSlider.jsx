import React, { useState, useEffect, useRef } from "react";
import { EXPENSE_CATEGORIES, budgetApi, formatCurrencyText, formatInr } from "../api";

const WHATIF_CATEGORIES = EXPENSE_CATEGORIES.filter((c) => c !== "Uncategorized");

export default function WhatIfSlider({
  month,
  categoryTotals = [],
  refreshTick = 0,
  category: controlledCategory,
  reduction: controlledReduction,
  onCategoryChange,
  onReductionChange,
  cachedSimulation = undefined,
  cachedKey = "",
  onSimulationCached,
}) {
  const [localCategory, setLocalCategory] = useState("Food");
  const [localReduction, setLocalReduction] = useState(20);
  const [simulation, setSimulation] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retryTick, setRetryTick] = useState(0);
  const hasFetchedOnceRef = useRef(false);

  const category = controlledCategory ?? localCategory;
  const reduction = controlledReduction ?? localReduction;
  const setCategory = onCategoryChange || setLocalCategory;
  const setReduction = onReductionChange || setLocalReduction;
  const requestKey = `${month}|${category}|${reduction}|${refreshTick}|${retryTick}`;

  // Default to highest-spending category if current selection has 0 spend
  useEffect(() => {
    if (categoryTotals.length > 0 && !categoryTotals.some((c) => c.category === category)) {
      const firstValid = categoryTotals.find((c) => WHATIF_CATEGORIES.includes(c.category));
      if (firstValid) setCategory(firstValid.category);
    }
  }, [categoryTotals, category, setCategory]);

  // Reuse cached projection across tab mounts; otherwise debounce slider changes cleanly
  useEffect(() => {
    if (cachedKey === requestKey && cachedSimulation !== undefined) {
      setSimulation(cachedSimulation);
      setLoading(false);
      setError("");
      return undefined;
    }

    let cancelled = false;
    const controller = new AbortController();
    setLoading(true);
    setError("");

    const delayMs = hasFetchedOnceRef.current ? 300 : 0;

    const timerId = setTimeout(async () => {
      hasFetchedOnceRef.current = true;
      try {
        const res = await budgetApi.whatif(
          { category, reduction, month },
          { signal: controller.signal }
        );
        if (!cancelled) {
          const nextSim = res.simulation || null;
          setSimulation(nextSim);
          onSimulationCached?.(requestKey, nextSim);
        }
      } catch (err) {
        if (err && err.name === "AbortError") {
          return;
        }
        console.error("[PocketLedger What-If Error]", err?.status || "network", err?.message || err);
        if (!cancelled) {
          setError(err.message || "Could not simulate what-if scenario.");
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, delayMs);

    return () => {
      cancelled = true;
      clearTimeout(timerId);
      controller.abort();
    };
  }, [month, category, reduction, refreshTick, retryTick, requestKey, cachedKey, cachedSimulation, onSimulationCached]);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-base font-bold text-slate-900">What-If Simulator</h2>
          <p className="text-xs text-slate-500">
            See how cutting one category changes your monthly savings and budget runway
          </p>
        </div>
        {loading && (
          <span className="rounded-full bg-blue-50 border border-blue-200 px-2.5 py-0.5 text-[11px] font-semibold text-blue-700">
            Calculating...
          </span>
        )}
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4 items-end">
        <div>
          <label htmlFor="whatif-category" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Category to Reduce
          </label>
          <select
            id="whatif-category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15"
          >
            {WHATIF_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label htmlFor="whatif-range" className="text-xs font-semibold text-slate-700">
              Reduction Percentage
            </label>
            <span className="rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-0.5 text-xs font-bold text-blue-700 tabular-nums">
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
            className="w-full accent-blue-600 cursor-pointer"
          />
          <div className="mt-1 flex justify-between text-[11px] text-slate-400 tabular-nums">
            <span>0%</span>
            <span>50%</span>
            <span>100%</span>
          </div>
        </div>
      </div>

      {loading && !simulation && (
        <div className="mt-4 space-y-2.5" aria-label="Loading what-if result">
          <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="h-20 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-20 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-20 rounded-xl bg-slate-100 animate-pulse" />
          </div>
        </div>
      )}

      {!loading && error && (
        <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
          <p>{error}</p>
          <button
            type="button"
            onClick={() => setRetryTick((n) => n + 1)}
            className="mt-2 rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700"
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
          <div className="rounded-xl border border-blue-200/80 bg-blue-50/50 p-3.5 text-xs sm:text-sm font-medium text-slate-800">
            {formatCurrencyText(simulation.message)}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">Projected Month-End Savings</p>
              <p className="mt-1 text-lg font-bold text-green-600 tabular-nums">
                {formatInr(simulation.projectedSavings)}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {formatInr(simulation.dailySavings)}/day saved
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">Projected Daily Burn Rate</p>
              <p className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                {formatInr(simulation.newDailyBurnRate)}/day
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                Currently {formatInr(simulation.currentDailyBurnRate)}/day
              </p>
            </div>

            <div className="rounded-xl border border-slate-200 bg-white p-3.5">
              <p className="text-[11px] font-semibold text-slate-500">Runway Improvement</p>
              <p className="mt-1 text-lg font-bold text-blue-600 tabular-nums">
                {simulation.newDaysLeft === null
                  ? "No burn"
                  : simulation.runwayGainDays > 0
                  ? `+${simulation.runwayGainDays} days`
                  : `${simulation.runwayGainDays} days`}
              </p>
              <p className="text-[11px] text-slate-500 tabular-nums">
                {simulation.newDaysLeft === null
                  ? "Burn rate drops to ₹0"
                  : `New runway: ${simulation.newDaysLeft} days`}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            Note: Projections are estimates based on your current spending pace this month.
          </p>
        </div>
      )}
    </section>
  );
}
