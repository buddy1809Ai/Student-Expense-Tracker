import React, { useState, useEffect } from "react";
import { aiApi, formatCurrencyText } from "../api";

export default function SuggestionsCard({ month, isDemo = false }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setData(null);
    setError("");
  }, [month, isDemo]);

  const handleFetchSuggestions = async () => {
    setLoading(true);
    setError("");
    try {
      const res = await aiApi.suggestions(month);
      setData(res);
    } catch (err) {
      setError(err.message || "suggestions abhi available nahi");
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="h-full rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
      <div className="flex-1 flex flex-col">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
          <div>
            <h2 className="text-base font-bold text-slate-900">Smart Savings Tips</h2>
            <p className="text-xs text-slate-500">
              {isDemo
                ? "Sample student suggestions for demo month"
                : "Uses aggregate monthly totals only (no notes/PII sent)"}
            </p>
          </div>

          <button
            type="button"
            onClick={handleFetchSuggestions}
            disabled={loading}
            className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 transition-colors"
          >
            {loading ? "Generating..." : data ? "Refresh Tips" : "Get AI Tips"}
          </button>
        </div>

        {loading && (
          <div className="mt-4 space-y-2.5" aria-label="Loading suggestions">
            <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-14 rounded-xl bg-slate-100 animate-pulse" />
          </div>
        )}

        {!loading && error && (
          <div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-xs text-red-700">
            <p>{error}</p>
            <button
              type="button"
              onClick={handleFetchSuggestions}
              className="mt-2 rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white hover:bg-red-700"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && !data && (
          <div className="mt-4 flex-1 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 flex flex-col items-center justify-center text-center">
            <p className="text-sm font-medium text-slate-600">
              No suggestions generated yet.
            </p>
            <p className="mt-1 text-xs text-slate-500 max-w-xs">
              Click &ldquo;Get AI Tips&rdquo; to generate 3 practical spending suggestions for {month}.
            </p>
          </div>
        )}

        {!loading && !error && data && (
          <div className="mt-4 space-y-2.5">
            {Array.isArray(data.suggestions) && data.suggestions.length > 0 ? (
              <div className="space-y-2.5">
                {data.suggestions.map((tip, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-3.5 py-3 flex items-start gap-3 text-xs sm:text-sm text-slate-800 leading-relaxed"
                  >
                    <span className="h-5 w-5 rounded-full bg-blue-50 border border-blue-200 text-blue-700 text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5">
                      {idx + 1}
                    </span>
                    <div className="min-w-0 break-words">
                      {typeof tip === "object" && tip !== null ? (
                        <>
                          {tip.title && (
                            <p className="font-semibold text-slate-900">
                              {formatCurrencyText(tip.title)}
                            </p>
                          )}
                          <p className="mt-0.5 text-slate-700">
                            {formatCurrencyText(tip.text)}
                          </p>
                        </>
                      ) : (
                        <span>{formatCurrencyText(tip)}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs sm:text-sm text-slate-800 whitespace-pre-wrap">
                {formatCurrencyText(data.suggestionsText)}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>
          {isDemo || data?.isDemoSample
            ? "Sample tips (demo mode) · Informational only"
            : "AI-generated budgeting tips only, not financial advice."}
        </span>
        {!isDemo && typeof data?.remainingToday === "number" && (
          <span className="font-semibold text-slate-600 tabular-nums">
            {data.remainingToday} of 5 left today
          </span>
        )}
      </div>
    </section>
  );
}
