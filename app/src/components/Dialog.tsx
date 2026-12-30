"use client";

import { useEffect, useRef } from "react";

/** A pop-up over the page: Escape or a click outside closes it. */
export function Dialog({
  label,
  onClose,
  children,
  size = "lg",
}: {
  label: string;
  onClose: () => void;
  children: React.ReactNode;
  size?: "md" | "lg";
}) {
  const close = useRef(onClose);
  useEffect(() => {
    close.current = onClose;
  });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") close.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`scroll-thin max-h-[88dvh] w-full overflow-y-auto overscroll-contain rounded-xl border border-line bg-surface ${size === "md" ? "max-w-md" : "max-w-xl"}`}
      >
        {children}
      </div>
    </div>
  );
}
