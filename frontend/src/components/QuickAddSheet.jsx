import React, { useState, useEffect, useRef } from "react";
import QuickAdd from "./QuickAdd";

export default function QuickAddSheet({
  open = false,
  isDemo = false,
  draft,
  onDraftChange,
  onExpenseAdded,
  onClose,
}) {
  const closeButtonRef = useRef(null);
  const [viewportStyle, setViewportStyle] = useState({});

  // Handle Escape key and lock background body scroll while sheet is open
  useEffect(() => {
    if (!open) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        onClose?.();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open, onClose]);

  // Move focus inside sheet when in read-only demo mode (since inputs are disabled)
  useEffect(() => {
    if (open && isDemo) {
      closeButtonRef.current?.focus();
    }
  }, [open, isDemo]);

  // Adjust sheet height and bottom clearance when soft keyboard changes visualViewport
  useEffect(() => {
    if (!open || typeof window === "undefined" || !window.visualViewport) {
      setViewportStyle({});
      return;
    }

    const updateViewport = () => {
      const vv = window.visualViewport;
      if (!vv) return;
      const keyboardOffset = Math.max(0, Math.round(window.innerHeight - (vv.offsetTop + vv.height)));
      const maxSheetHeight = Math.max(260, Math.floor(vv.height * 0.88));
      setViewportStyle({
        maxHeight: `${maxSheetHeight}px`,
        bottom: `${keyboardOffset}px`,
      });
    };

    updateViewport();
    const vv = window.visualViewport;
    vv.addEventListener("resize", updateViewport);
    vv.addEventListener("scroll", updateViewport);
    return () => {
      vv.removeEventListener("resize", updateViewport);
      vv.removeEventListener("scroll", updateViewport);
    };
  }, [open]);

  if (!open) {
    return null;
  }

  const handleSaved = () => {
    onExpenseAdded?.();
    onClose?.();
  };

  return (
    <div className="fixed inset-0 z-50">
      <div
        className="fixed inset-0 bg-slate-900/40"
        onClick={onClose}
        aria-hidden="true"
      />

      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick Add Expense"
        style={{
          maxHeight: viewportStyle.maxHeight || "85dvh",
          bottom: viewportStyle.bottom || "0px",
          paddingBottom: "calc(1.25rem + env(safe-area-inset-bottom))",
        }}
        className="fixed inset-x-0 mx-auto w-full max-w-lg rounded-t-3xl border border-slate-200 bg-white shadow-2xl overflow-y-auto px-4 pt-3"
      >
        <div className="flex items-center justify-between pb-3 mb-2 border-b border-slate-100">
          <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Add Expense
          </span>
          <button
            ref={closeButtonRef}
            type="button"
            onClick={onClose}
            aria-label="Close quick add sheet"
            className="h-8 w-8 rounded-full border border-slate-200 bg-slate-50 text-slate-600 text-base font-bold flex items-center justify-center hover:bg-slate-100"
          >
            &times;
          </button>
        </div>

        {isDemo && (
          <div
            role="status"
            className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900"
          >
            Demo account is read-only. Sign out and create your own account to add expenses.
          </div>
        )}

        <QuickAdd
          isDemo={isDemo}
          draft={draft}
          onDraftChange={onDraftChange}
          onExpenseAdded={handleSaved}
          autoFocusAmount={!isDemo}
        />
      </div>
    </div>
  );
}
