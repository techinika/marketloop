"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export function DocumentModal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- portal mount guard
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      id="handi-print-portal"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex flex-col bg-foreground/50 backdrop-blur-[2px]"
    >
      {/* Top Action Bar */}
      <div className="print-hide flex shrink-0 items-center justify-between gap-3 border-b border-border bg-surface px-4 py-3 sm:px-6">
        <p className="truncate text-sm font-semibold text-foreground">{title}</p>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="btn btn-primary min-h-[40px] gap-2 px-4 text-xs sm:text-sm"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="size-4" aria-hidden="true">
              <polyline points="6 9 6 2 18 2 18 9" />
              <path d="M6 18H4a2 2 0 0 1-2-2v-5a2 2 0 0 1 2-2h16a2 2 0 0 1 2 2v5a2 2 0 0 1-2 2h-2" />
              <rect width="12" height="8" x="6" y="14" />
            </svg>
            Print / Save PDF
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close document preview"
            className="btn btn-secondary min-h-[40px] px-3.5 text-xs sm:text-sm"
          >
            Close
          </button>
        </div>
      </div>

      {/* Scrollable Sheet Canvas */}
      <div
        className="flex-1 overflow-y-auto px-3 py-6 sm:px-6 sm:py-10"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="print-sheet mx-auto w-full max-w-4xl rounded-2xl border border-border bg-white p-6 text-[#1C1917] shadow-lifted sm:p-10">
          {children}
        </div>
      </div>
    </div>,
    document.body,
  );
}
