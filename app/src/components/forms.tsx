"use client";

import { useState } from "react";

export const inputClass = "w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-base outline-none focus:border-accent";

export function Field({ label, htmlFor, children, hint }: { label: string; htmlFor: string; children: React.ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <label className="block text-sm font-medium" htmlFor={htmlFor}>
        {label}
      </label>
      {children}
      {hint && <p className="text-xs text-text-3">{hint}</p>}
    </div>
  );
}

/** A password box with a Show/Hide button. */
export function PasswordInput({
  id,
  value,
  onChange,
  autoComplete,
  minLength,
}: {
  id: string;
  value: string;
  onChange: (v: string) => void;
  autoComplete: "current-password" | "new-password";
  minLength?: number;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative">
      <input
        id={id}
        type={shown ? "text" : "password"}
        required
        minLength={minLength}
        maxLength={128}
        autoComplete={autoComplete}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`${inputClass} pr-16`}
      />
      <button
        type="button"
        onClick={() => setShown(!shown)}
        className="absolute inset-y-0 right-0 px-3 text-sm font-medium text-text-2 hover:text-text"
        aria-label={shown ? "Hide password" : "Show password"}
      >
        {shown ? "Hide" : "Show"}
      </button>
    </div>
  );
}

export function FormError({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-sm text-danger" role="alert">
      {children}
    </p>
  );
}

export function Notice({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="space-y-2 rounded-xl border border-line bg-surface p-5" role="status">
      <p className="font-semibold">{title}</p>
      <div className="space-y-2 text-sm text-text-2">{children}</div>
    </div>
  );
}

export function DevOutboxNote() {
  return (
    <p className="text-sm">
      Development: the email is in the{" "}
      <a className="font-medium text-accent underline" href="/dev/outbox">
        development outbox
      </a>
      .
    </p>
  );
}

export const primaryButton = "w-full rounded-lg bg-accent px-4 py-2.5 font-bold text-accent-ink disabled:opacity-60";
export const secondaryButton = "w-full rounded-lg border border-line px-4 py-2.5 font-semibold hover:bg-surface-2 disabled:opacity-60";
