import React, { useState, useEffect, useRef } from "react";
import { EXPENSE_CATEGORIES, expenseApi, getTodayIstDate } from "../api";

const QUICK_CATEGORIES = EXPENSE_CATEGORIES.filter((c) => c !== "Uncategorized");

const CATEGORY_DOTS = {
  Food: "bg-blue-600",
  Travel: "bg-sky-500",
  "Rent & PG": "bg-slate-700",
  Education: "bg-green-600",
  "Bills & Recharge": "bg-amber-500",
  Shopping: "bg-red-500",
  Entertainment: "bg-teal-600",
  Health: "bg-lime-600",
  Other: "bg-slate-400",
};

export default function QuickAdd({
  isDemo = false,
  draft,
  onDraftChange,
  onExpenseAdded,
  autoFocusAmount = false,
  embedded = false,
  submitLabel = "Add Expense",
}) {
  const [localDraft, setLocalDraft] = useState(() => ({
    amount: "",
    category: "Food",
    date: getTodayIstDate(),
    note: "",
  }));
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [savedNotice, setSavedNotice] = useState(false);
  const amountInputRef = useRef(null);

  const currentDraft = draft || localDraft;
  const { amount, category, date, note } = currentDraft;

  const updateDraft = (patch) => {
    if (onDraftChange) {
      onDraftChange((prev) => ({ ...prev, ...patch }));
    } else {
      setLocalDraft((prev) => ({ ...prev, ...patch }));
    }
  };

  useEffect(() => {
    if (autoFocusAmount && !isDemo) {
      amountInputRef.current?.focus();
    }
  }, [autoFocusAmount, isDemo]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setSavedNotice(false);

    if (isDemo) {
      setError("Demo account is read-only. Create your own account to add expenses.");
      return;
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError("Enter a valid positive amount in INR.");
      return;
    }

    if (!date) {
      setError("Select a valid expense date.");
      return;
    }

    setLoading(true);
    try {
      await expenseApi.create({
        amount: numericAmount,
        category,
        date,
        note: note.trim(),
      });
      if (!onDraftChange) {
        setLocalDraft((prev) => ({ ...prev, amount: "", note: "" }));
      }
      setSavedNotice(true);
      onExpenseAdded?.();
    } catch (err) {
      console.error("[PocketLedger QuickAdd Error]", err?.status || "network", err?.message || err);
      setError(err.message || "Could not add expense.");
    } finally {
      setLoading(false);
    }
  };

  const wrapperClass = embedded
    ? "flex flex-col justify-between"
    : "h-full rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between";

  return (
    <section className={wrapperClass}>
      <div>
        {!embedded && (
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-base font-bold text-slate-900">Quick Add Expense</h2>
              <p className="text-xs text-slate-500">
                Enter amount, tap a category, and save in IST
              </p>
            </div>
            {isDemo && (
              <span className="rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                Read-Only Demo
              </span>
            )}
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
          >
            {error}
          </div>
        )}

        {savedNotice && !error && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-green-200 bg-green-50 px-3 py-2 text-xs font-medium text-green-700"
          >
            Expense added successfully.
          </div>
        )}

        <form
          id="quick-add-form"
          onSubmit={handleSubmit}
          noValidate
          className={`${embedded ? "mt-1" : "mt-4"} space-y-4`}
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="quick-amount" className="block text-xs font-semibold text-slate-700 mb-1">
                Amount (INR)
              </label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-bold text-slate-400">
                  ₹
                </span>
                <input
                  ref={amountInputRef}
                  id="quick-amount"
                  type="number"
                  inputMode="decimal"
                  min="0.01"
                  step="0.01"
                  required
                  disabled={isDemo || loading}
                  value={amount}
                  onChange={(e) => {
                    updateDraft({ amount: e.target.value });
                    setSavedNotice(false);
                  }}
                  placeholder="120"
                  className="w-full rounded-xl border border-slate-200 bg-white pl-8 pr-3.5 py-2.5 text-base font-bold text-slate-900 tabular-nums outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 disabled:bg-slate-50 disabled:text-slate-400"
                />
              </div>
            </div>

            <div>
              <label htmlFor="quick-date" className="block text-xs font-semibold text-slate-700 mb-1">
                Date (IST)
              </label>
              <input
                id="quick-date"
                type="date"
                required
                disabled={isDemo || loading}
                value={date}
                onChange={(e) => updateDraft({ date: e.target.value })}
                className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 disabled:bg-slate-50 disabled:text-slate-400"
              />
            </div>
          </div>

          <div>
            <span className="block text-xs font-semibold text-slate-700 mb-2">
              Category
            </span>
            <div className="flex flex-wrap gap-2">
              {QUICK_CATEGORIES.map((cat) => {
                const selected = category === cat;
                const dotClass = CATEGORY_DOTS[cat] || "bg-slate-400";
                return (
                  <button
                    key={cat}
                    type="button"
                    disabled={isDemo || loading}
                    onClick={() => updateDraft({ category: cat })}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition-colors ${
                      selected
                        ? "border-blue-600 bg-blue-600 text-white shadow-sm"
                        : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                    } disabled:opacity-50`}
                  >
                    <span
                      className={`h-2 w-2 rounded-full shrink-0 ${
                        selected ? "bg-white" : dotClass
                      }`}
                    />
                    <span>{cat}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="quick-note" className="block text-xs font-semibold text-slate-700 mb-1">
              Note (optional)
            </label>
            <input
              id="quick-note"
              type="text"
              maxLength={200}
              disabled={isDemo || loading}
              value={note}
              onChange={(e) => updateDraft({ note: e.target.value })}
              placeholder="e.g. Mess lunch, metro pass..."
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm text-slate-900 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15 disabled:bg-slate-50 disabled:text-slate-400"
            />
          </div>
        </form>
      </div>

      <button
        type="submit"
        form="quick-add-form"
        disabled={isDemo || loading}
        className="mt-5 w-full min-h-[44px] md:min-h-0 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
      >
        {loading ? "Saving..." : isDemo ? "Read-Only in Demo" : submitLabel}
      </button>
    </section>
  );
}
