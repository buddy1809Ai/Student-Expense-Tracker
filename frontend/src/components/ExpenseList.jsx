import React, { useState } from "react";
import { EXPENSE_CATEGORIES, expenseApi, formatInr } from "../api";

export default function ExpenseList({
  expenses = [],
  loading = false,
  error = "",
  selectedMonth = "",
  selectedCategory = "All",
  isDemo = false,
  onMonthChange,
  onCategoryChange,
  onRetry,
  onChanged,
}) {
  const [editingId, setEditingId] = useState(null);
  const [editForm, setEditForm] = useState({
    amount: "",
    category: "Food",
    date: "",
    note: "",
  });
  const [actionLoadingId, setActionLoadingId] = useState(null);
  const [actionError, setActionError] = useState("");

  const startEdit = (item) => {
    setActionError("");
    setEditingId(item.id);
    setEditForm({
      amount: String(item.amount),
      category: item.category,
      date: item.dateIst || "",
      note: item.note || "",
    });
  };

  const handleSaveEdit = async (e, id) => {
    e.preventDefault();
    setActionError("");
    const numAmount = Number(editForm.amount);
    if (!Number.isFinite(numAmount) || numAmount <= 0) {
      setActionError("Amount must be greater than 0.");
      return;
    }

    setActionLoadingId(id);
    try {
      await expenseApi.update(id, {
        amount: numAmount,
        category: editForm.category,
        date: editForm.date,
        note: editForm.note.trim(),
      });
      setEditingId(null);
      onChanged?.();
    } catch (err) {
      setActionError(err.message || "Could not update expense.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const handleDelete = async (id) => {
    setActionError("");
    setActionLoadingId(id);
    try {
      await expenseApi.remove(id);
      if (editingId === id) setEditingId(null);
      onChanged?.();
    } catch (err) {
      setActionError(err.message || "Could not delete expense.");
    } finally {
      setActionLoadingId(null);
    }
  };

  const filteredTotal = expenses.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <h2 className="text-base font-bold text-slate-900">Expenses</h2>
          <p className="text-xs text-slate-500">
            {expenses.length} {expenses.length === 1 ? "entry" : "entries"} · Total{" "}
            <span className="font-semibold text-slate-800">{formatInr(filteredTotal)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <input
              aria-label="Filter by month"
              type="month"
              value={selectedMonth}
              onChange={(e) => onMonthChange?.(e.target.value)}
              className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-blue-500"
            />
            {selectedMonth && (
              <button
                type="button"
                onClick={() => onMonthChange?.("")}
                className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100"
              >
                All
              </button>
            )}
          </div>

          <select
            aria-label="Filter by category"
            value={selectedCategory}
            onChange={(e) => onCategoryChange?.(e.target.value)}
            className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 outline-none focus:border-blue-500"
          >
            <option value="All">All Categories</option>
            {EXPENSE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {actionError && (
        <div
          role="alert"
          className="mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          {actionError}
        </div>
      )}

      {loading && (
        <div className="mt-4 space-y-2.5" aria-label="Loading expenses">
          <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
          <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
          <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
        </div>
      )}

      {!loading && error && (
        <div className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <p>{error}</p>
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="mt-2 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
            >
              Retry
            </button>
          )}
        </div>
      )}

      {!loading && !error && expenses.length === 0 && (
        <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/60 p-6 text-center">
          <p className="text-sm font-medium text-slate-600">
            No expenses found for this filter.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try changing the month/category filter or add an expense above.
          </p>
        </div>
      )}

      {!loading && !error && expenses.length > 0 && (
        <div className="mt-3 divide-y divide-slate-100">
          {expenses.map((item) => {
            const isEditing = editingId === item.id;
            const isBusy = actionLoadingId === item.id;

            return (
              <div key={item.id} className="py-3">
                {isEditing ? (
                  <form
                    onSubmit={(e) => handleSaveEdit(e, item.id)}
                    className="rounded-xl border border-blue-200 bg-blue-50/40 p-3 space-y-2.5"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="number"
                        step="0.01"
                        min="0.01"
                        required
                        value={editForm.amount}
                        onChange={(e) =>
                          setEditForm((prev) => ({ ...prev, amount: e.target.value }))
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                      <select
                        value={editForm.category}
                        onChange={(e) =>
                          setEditForm((prev) => ({ ...prev, category: e.target.value }))
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      >
                        {EXPENSE_CATEGORIES.map((cat) => (
                          <option key={cat} value={cat}>
                            {cat}
                          </option>
                        ))}
                      </select>
                      <input
                        type="date"
                        required
                        value={editForm.date}
                        onChange={(e) =>
                          setEditForm((prev) => ({ ...prev, date: e.target.value }))
                        }
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                      />
                    </div>
                    <input
                      type="text"
                      maxLength={200}
                      value={editForm.note}
                      onChange={(e) =>
                        setEditForm((prev) => ({ ...prev, note: e.target.value }))
                      }
                      placeholder="Note"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                    />
                    <div className="flex items-center gap-2">
                      <button
                        type="submit"
                        disabled={isBusy}
                        className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                      >
                        {isBusy ? "Saving..." : "Save"}
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex rounded-lg bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                          {item.category}
                        </span>
                        <span className="text-xs text-slate-500 tabular-nums">
                          {item.dateIst}
                        </span>
                      </div>
                      <p className="mt-1 text-sm text-slate-800 break-words">
                        {item.note || <span className="text-slate-400">No note</span>}
                      </p>
                    </div>

                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                      <span className="text-sm font-bold text-slate-900 tabular-nums">
                        {formatInr(item.amount)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isDemo || isBusy}
                          onClick={() => startEdit(item)}
                          title={isDemo ? "Read-only in demo mode" : "Edit expense"}
                          className="rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={isDemo || isBusy}
                          onClick={() => handleDelete(item.id)}
                          title={isDemo ? "Read-only in demo mode" : "Delete expense"}
                          className="rounded-lg border border-rose-200 px-2.5 py-1 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-45 disabled:cursor-not-allowed"
                        >
                          {isBusy ? "..." : "Delete"}
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
