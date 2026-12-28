"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { DevOutboxNote, Field, FormError, inputClass, Notice, primaryButton } from "@/components/forms";

export function ForgotForm({ devOutbox }: { devOutbox: boolean }) {
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await authClient.requestPasswordReset({ email, redirectTo: "/reset-password" });
    setBusy(false);
    if (error) return setError(error.message ?? "That didn't work. Try again in a minute.");
    setSent(true);
  }

  if (sent) {
    return (
      <Notice title="Check your inbox">
        <p>
          If an AimStrat account uses <b>{email}</b>, a link to choose a new password is on its way. It works once, for 1 hour.
        </p>
        {devOutbox && <DevOutboxNote />}
      </Notice>
    );
  }
  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4">
      <Field label="Email" htmlFor="email">
        <input id="email" type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
      </Field>
      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? "Sending…" : "Email me a reset link"}
      </button>
      {error && <FormError>{error}</FormError>}
    </form>
  );
}
