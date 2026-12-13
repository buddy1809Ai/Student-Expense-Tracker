import React, { useState, useEffect, useRef } from "react";

export default function ProfileMenu({ user, isDemo = false, onLogout }) {
  const [open, setOpen] = useState(false);
  const menuRef = useRef(null);
  const buttonRef = useRef(null);

  const displayName = (user?.name || "Student").trim();
  const initial = displayName ? displayName.charAt(0).toUpperCase() : "U";

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event) => {
      if (menuRef.current && !menuRef.current.contains(event.target)) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, [open]);

  const handleSignOutClick = () => {
    setOpen(false);
    onLogout?.();
  };

  return (
    <div ref={menuRef} className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-label={`Account menu for ${displayName}`}
        aria-expanded={open}
        aria-haspopup="menu"
        className="h-9 w-9 rounded-full bg-blue-600 text-white text-sm font-bold flex items-center justify-center hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2 transition-colors"
      >
        {initial}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Account options"
          className="absolute right-0 mt-2 w-60 max-w-[calc(100vw-2rem)] rounded-2xl border border-slate-200 bg-white py-2 shadow-lg z-40"
        >
          <div className="px-3.5 py-2 space-y-1">
            <p className="text-sm font-semibold text-slate-900 truncate">
              {displayName}
            </p>
            {user?.email && (
              <p className="text-xs text-slate-500 truncate">
                {user.email}
              </p>
            )}
            {isDemo && (
              <span className="inline-flex mt-1 rounded-full bg-green-50 border border-green-200 px-2 py-0.5 text-[11px] font-semibold text-green-700">
                Demo account (read-only)
              </span>
            )}
          </div>

          <div className="my-1.5 border-t border-slate-100" />

          <div className="px-2">
            <button
              type="button"
              role="menuitem"
              onClick={handleSignOutClick}
              className="w-full text-left rounded-xl px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 hover:text-slate-900 focus:bg-slate-50 focus:outline-none transition-colors"
            >
              Sign out
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
