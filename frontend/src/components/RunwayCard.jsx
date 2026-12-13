import React, { useState, useEffect } from "react";
import { budgetApi, formatCurrencyText, formatInr } from "../api";

const STATUS_BADGES = {
  ON_TRACK: { label: "On Track", classes: "bg-green-50 text-green-700 border-green-200" },
  AT_RISK: { label: "At Risk", classes: "bg-amber-50 text-amber-800 border-amber-200" },
  NO_SPEND_YET: { label: "No Spend Yet", classes: "bg-blue-50 text-blue-700 border-blue-200" },
  EXHAUSTED: { label: "Budget Exhausted", classes: "bg-red-50 text-red-700 border-red-200" },
  NO_BUDGET: { label: "No Budget Set", classes: "bg-slate-100 text-slate-700 border-slate-200" },
};

export default function RunwayCard({
  month,
  data = null,
  loading = false,
  error = "",
  isDemo = false,
  onRetry,
  onBudgetSaved,
}) {
  const runway = data?.runway || null;
  const [limitInput, setLimitInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");

  useEffect(() => {
    const currentLimit = data?.budget?.monthlyLimit;
    setLimitInput(currentLimit > 0 ? String(currentLimit) : "");
    setSaveError("");
  }, [data?.budget?.monthlyLimit, month]);

  const handleSaveBudget = async (e) => {
    e.preventDefault();
    setSaveError("");
    if (isDemo) {
      setSaveError("Demo account is read-only.");
      return;
    }

    const numericLimit = Number(limitInput);
    if (!Number.isFinite(numericLimit) || numericLimit < 0) {
      setSaveError("Enter a valid non-negative budget amount.");
      return;
    }

    setSaving(true);
    try {
      await budgetApi.save({ month, monthlyLimit: numericLimit });
      onBudgetSaved?.();
    } catch (err) {
      setSaveError(err.message || "Could not save monthly budget.");
    } finally {
      setSaving(false);
    }
  };

  const statusMeta = runway ? STATUS_BADGES[runway.status] || STATUS_BADGES.NO_BUDGET : null;

  return (
    <section className="h-full rounded-2xl border border-slate-200 bg-white p-4 md:p-5 shadow-sm flex flex-col justify-between">
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">Budget &amp; Runway</h2>
            <p className="text-xs text-slate-500">
              Pacing details for {month}
            </p>
          </div>
          {statusMeta && (
            <span
              className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.classes}`}
            >
              {statusMeta.label}
            </span>
          )}
        </div>

        {loading && (
          <div className="mt-4 space-y-3" aria-label="Loading runway">
            <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
              <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
              <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
              <div className="h-16 rounded-xl bg-slate-100 animate-pulse" />
            </div>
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

        {!loading && !error && !runway && (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-500">
            Budget information is not loaded yet.
          </div>
        )}

        {!loading && !error && runway && (
          <div className="mt-4 space-y-4">
            {runway.status === "NO_BUDGET" && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
                <p className="font-semibold text-slate-900">Monthly budget is not set yet.</p>
                <p className="mt-0.5 text-slate-600">{formatCurrencyText(runway.message)}</p>
              </div>
            )}

            {runway.status === "NO_SPEND_YET" && (
              <div className="rounded-xl border border-blue-200 bg-blue-50 p-3.5 text-xs text-blue-800">
                <p className="font-semibold">No expenses recorded in this month yet.</p>
                <p className="mt-0.5">{formatCurrencyText(runway.message)}</p>
              </div>
            )}

            {runway.status === "EXHAUSTED" && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3.5 text-xs text-red-800">
                <p className="font-semibold">Budget exhausted - daily allowance is {formatInr(0)}.</p>
                <p className="mt-0.5">{formatCurrencyText(runway.message)}</p>
              </div>
            )}

            {(runway.status === "ON_TRACK" || runway.status === "AT_RISK") && (
              <div
                className={`rounded-xl border p-3.5 text-xs ${
                  runway.status === "ON_TRACK"
                    ? "border-green-200 bg-green-50 text-green-900"
                    : "border-amber-200 bg-amber-50 text-amber-900"
                }`}
              >
                <p className="font-semibold">{formatCurrencyText(runway.message)}</p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
              <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-3.5">
                <p className="text-[11px] font-semibold text-slate-500">Daily Allowance</p>
                <p className="mt-1 text-base sm:text-lg font-bold text-blue-600 tabular-nums">
                  {formatInr(runway.dailyAllowance)}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                  Safe average/day for {runway.daysRemaining} remaining{" "}
                  {runway.daysRemaining === 1 ? "day" : "days"}
                </p>
              </div>

              <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-3.5">
                <p className="text-[11px] font-semibold text-slate-500">Daily Burn Rate</p>
                <p className="mt-1 text-base sm:text-lg font-bold text-slate-900 tabular-nums">
                  {formatInr(runway.dailyBurnRate)}/day
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                  Actual average/day over {runway.daysElapsed} elapsed{" "}
                  {runway.daysElapsed === 1 ? "day" : "days"}
                </p>
              </div>

              {(() => {
                const lastsWholeMonth =
                  runway.daysLeft !== null &&
                  runway.daysRemaining > 0 &&
                  runway.daysLeft > runway.daysRemaining;
                return (
                  <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5">
                    <p className="text-[11px] font-semibold text-slate-500">Estimated Runway</p>
                    <p className="mt-1 text-sm sm:text-base font-bold text-slate-900 tabular-nums leading-snug">
                      {runway.daysLeft === null
                        ? "No burn yet"
                        : lastsWholeMonth
                        ? "Budget lasts the whole month"
                        : `${runway.daysLeft} days`}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">
                      {lastsWholeMonth
                        ? runway.daysLeft > 365
                          ? "365+ days at current pace"
                          : `~${runway.daysLeft} days at current pace`
                        : runway.estimatedExhaustionDate
                        ? `Est. depletion: ${runway.estimatedExhaustionDate}`
                        : "Duration remaining budget can last"}
                    </p>
                  </div>
                );
              })()}

              <div className="min-w-0 rounded-xl border border-slate-200 bg-white p-3 sm:p-3.5">
                <p className="text-[11px] font-semibold text-slate-500">Monthly vs Remaining</p>
                <p
                  className={`mt-1 text-base font-bold tabular-nums ${
                    runway.remainingBudget < 0 ? "text-red-600" : "text-slate-900"
                  }`}
                >
                  {runway.monthlyLimit > 0 ? formatInr(runway.remainingBudget) : "Not set"}
                </p>
                <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums leading-snug">
                  {runway.monthlyLimit > 0
                    ? `Out of ${formatInr(runway.monthlyLimit)} limit`
                    : "Set monthly limit below"}
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      <form onSubmit={handleSaveBudget} className="mt-5 pt-4 border-t border-slate-100 space-y-2">
        <label htmlFor="monthly-budget-input" className="block text-xs font-semibold text-slate-700">
          Update Monthly Budget (INR)
        </label>
        {saveError && (
          <p role="alert" className="text-xs text-red-600">
            {saveError}
          </p>
        )}
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            id="monthly-budget-input"
            type="number"
            min="0"
            step="1"
            disabled={isDemo || saving}
            value={limitInput}
            onChange={(e) => setLimitInput(e.target.value)}
            placeholder="e.g. 8000"
            className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 disabled:bg-slate-50 disabled:text-slate-400"
          />
          <button
            type="submit"
            disabled={isDemo || saving}
            className="rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {saving ? "Saving..." : isDemo ? "Read-Only Demo" : "Save Budget"}
          </button>
        </div>
      </form>
    </section>
  );
}
