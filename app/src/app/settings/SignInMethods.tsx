"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { Field, FormError, PasswordInput } from "@/components/forms";

/** Settings → Signing in: email link, password (change or add), Discord (link). */
export function SignInMethods({
  email,
  password: hasPassword,
  discord,
  discordEnabled,
  minPassword,
}: {
  email: string;
  password: boolean;
  discord: boolean;
  discordEnabled: boolean;
  minPassword: number;
}) {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [has, setHas] = useState(hasPassword);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    if (has) {
      const { error } = await authClient.changePassword({ currentPassword: current, newPassword: next, revokeOtherSessions: true });
      setBusy(false);
      if (error) {
        if (error.code === "INVALID_PASSWORD") return setError("Your current password isn't right.");
        if (error.code === "PASSWORD_TOO_SHORT") return setError(`Use at least ${minPassword} characters.`);
        return setError(error.message ?? "That didn't work.");
      }
      setSaved("Password changed. You've been signed out on your other devices.");
    } else {
      const res = await fetch("/api/account/password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ newPassword: next }),
      });
      setBusy(false);
      if (!res.ok) return setError(((await res.json().catch(() => ({}))) as { error?: string }).error ?? "That didn't work.");
      setHas(true);
      setSaved(`Password added. You can now sign in with ${email} and your password.`);
    }
    setOpen(false);
    setCurrent("");
    setNext("");
  }

  return (
    <div className="space-y-4">
      <ul className="space-y-2 text-sm" data-testid="sign-in-methods">
        <li className="flex justify-between gap-3">
          <span>Email link</span>
          <span className="text-text-2">{email}</span>
        </li>
        <li className="flex justify-between gap-3">
          <span>Password</span>
          <span className={has ? "text-accent" : "text-text-2"}>{has ? "Set" : "Not set"}</span>
        </li>
        <li className="flex justify-between gap-3">
          <span>Discord</span>
          {discord ? (
            <span className="text-accent">Linked</span>
          ) : discordEnabled ? (
            <button
              type="button"
              onClick={() => authClient.linkSocial({ provider: "discord", callbackURL: "/settings", errorCallbackURL: "/settings?discord=error" })}
              className="font-semibold text-accent"
            >
              Link Discord
            </button>
          ) : (
            <span className="text-text-3">Not available</span>
          )}
        </li>
      </ul>
      {saved && (
        <p className="text-sm text-accent" role="status">
          {saved}
        </p>
      )}
      {open ? (
        <form onSubmit={(e) => void save(e)} className="space-y-3 border-t border-line pt-4">
          {has && (
            <Field label="Current password" htmlFor="current-password">
              <PasswordInput id="current-password" value={current} onChange={setCurrent} autoComplete="current-password" />
            </Field>
          )}
          <Field label={has ? "New password" : "Password"} htmlFor="new-password" hint={`At least ${minPassword} characters.`}>
            <PasswordInput id="new-password" value={next} onChange={setNext} autoComplete="new-password" minLength={minPassword} />
          </Field>
          <div className="flex gap-2">
            <button type="submit" disabled={busy} className="rounded-lg bg-accent px-4 py-2 font-semibold text-accent-ink disabled:opacity-60">
              {busy ? "Saving…" : "Save password"}
            </button>
            <button type="button" onClick={() => setOpen(false)} className="rounded-lg border border-line px-4 py-2 font-semibold">
              Cancel
            </button>
          </div>
          {error && <FormError>{error}</FormError>}
        </form>
      ) : (
        <button type="button" onClick={() => { setOpen(true); setSaved(""); }} className="rounded-lg border border-line px-4 py-2 text-sm font-semibold hover:bg-surface-2">
          {has ? "Change password" : "Add a password"}
        </button>
      )}
    </div>
  );
}
