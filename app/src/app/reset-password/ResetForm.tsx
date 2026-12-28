"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Field, FormError, Notice, PasswordInput, primaryButton } from "@/components/forms";

export function ResetForm({ token, minPassword }: { token: string; minPassword: number }) {
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const { error } = await authClient.resetPassword({ newPassword: password, token });
    setBusy(false);
    if (error) {
      if (error.code === "PASSWORD_TOO_SHORT") return setError(`Use at least ${minPassword} characters.`);
      if (error.code === "INVALID_TOKEN") return setError("That reset link has expired or was already used. Ask for a new one.");
      return setError(error.message ?? "That didn't work. Try again in a minute.");
    }
    setDone(true);
  }

  if (done) {
    return (
      <Notice title="Password changed">
        <p>You&apos;ve been signed out everywhere else. Sign in with your new password.</p>
        <Link href="/sign-in" className="inline-block font-semibold text-accent">
          Sign in
        </Link>
      </Notice>
    );
  }
  return (
    <form onSubmit={(e) => void submit(e)} className="space-y-4">
      <Field label="New password" htmlFor="password" hint={`At least ${minPassword} characters.`}>
        <PasswordInput id="password" value={password} onChange={setPassword} autoComplete="new-password" minLength={minPassword} />
      </Field>
      <button type="submit" disabled={busy} className={primaryButton}>
        {busy ? "Saving…" : "Save new password"}
      </button>
      {error && <FormError>{error}</FormError>}
    </form>
  );
}
