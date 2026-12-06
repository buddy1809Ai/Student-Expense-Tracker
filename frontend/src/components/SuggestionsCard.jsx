import React, { useState, useEffect } from "react";
import { aiApi } from "../api";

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
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm flex flex-col justify-between">
      <div>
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
            className="rounded-xl bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
          >
            {loading ? "Generating..." : data ? "Refresh Tips" : "Get AI Tips"}
          </button>
        </div>

        {loading && (
          <div className="mt-4 space-y-2.5" aria-label="Loading suggestions">
            <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
            <div className="h-10 rounded-xl bg-slate-100 animate-pulse" />
          </div>
        )}

        {!loading && error && (
          <div role="alert" className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs text-rose-700">
            <p>{error}</p>
            <button
              type="button"
              onClick={handleFetchSuggestions}
              className="mt-2 rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white hover:bg-rose-700"
            >
              Retry
            </button>
          </div>
        )}

        {!loading && !error && !data && (
          <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
            <p className="text-sm font-medium text-slate-600">
              No suggestions generated yet.
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Click &ldquo;Get AI Tips&rdquo; to see 3 short tips in Hinglish for {month}.
            </p>
          </div>
        )}

        {!loading && !error && data && (
          <div className="mt-4 space-y-2.5">
            {Array.isArray(data.suggestions) && data.suggestions.length > 0 ? (
              <ul className="space-y-2">
                {data.suggestions.map((tip, idx) => (
                  <li
                    key={idx}
                    className="rounded-xl border border-slate-100 bg-slate-50 px-3.5 py-2.5 text-xs sm:text-sm text-slate-800 leading-relaxed"
                  >
                    <span className="font-bold text-blue-700 mr-1.5">{idx + 1}.</span>
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <div className="rounded-xl border border-slate-100 bg-slate-50 p-3.5 text-xs sm:text-sm text-slate-800 whitespace-pre-wrap">
                {data.suggestionsText}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>
          {isDemo || data?.isDemoSample
            ? "Sample tips (demo mode)"
            : "AI-generated, financial advice nahi"}
        </span>
        {!isDemo && typeof data?.remainingToday === "number" && (
          <span className="font-medium text-slate-600">
            {data.remainingToday} of 5 left today
          </span>
        )}
      </div>
    </section>
  );
}
