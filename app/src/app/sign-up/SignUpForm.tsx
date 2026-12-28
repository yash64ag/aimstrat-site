"use client";

import Link from "next/link";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { DevOutboxNote, Field, FormError, inputClass, Notice, PasswordInput, primaryButton } from "@/components/forms";
import { DiscordButton } from "../sign-in/DiscordButton";

export function SignUpForm({
  discord,
  email: emailOn,
  minPassword,
  minAge,
  devOutbox,
}: {
  discord: boolean;
  email: boolean;
  minPassword: number;
  minAge: number;
  devOutbox: boolean;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!emailOn) return setError("Email accounts aren't available yet. Use Discord.");
    if (!agreed) return setError(`Tick the box to confirm you're at least ${minAge} and agree to the Terms.`);
    setBusy(true);
    setError("");
    const { error } = await authClient.signUp.email({ name: name.trim() || email.split("@")[0], email, password, callbackURL: "/sign-in?via=confirm" });
    setBusy(false);
    if (error) {
      if (error.code === "PASSWORD_TOO_SHORT") return setError(`Use at least ${minPassword} characters for your password.`);
      return setError(error.message ?? "That didn't work. Try again in a minute.");
    }
    setDone(true);
  }

  if (done) {
    return (
      <Notice title="Check your inbox">
        <p>
          We&apos;ve sent a confirmation link to <b>{email}</b>. Open it to finish creating your account. It works for 24 hours.
        </p>
        <p>Nothing there? Check spam, or sign in with your password to get a new link.</p>
        {devOutbox && <DevOutboxNote />}
      </Notice>
    );
  }

  return (
    <div className="space-y-5">
      <DiscordButton enabled={discord} label="Sign up with Discord" />
      <div className="flex items-center gap-3 text-xs text-text-3">
        <span className="h-px flex-1 bg-line" /> or with your email <span className="h-px flex-1 bg-line" />
      </div>
      <form onSubmit={(e) => void submit(e)} className="space-y-4" data-testid="sign-up-form">
        <Field label="Name" htmlFor="name" hint="What AimStrat calls you. You can change it later.">
          <input id="name" autoComplete="nickname" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} className={inputClass} />
        </Field>
        <Field label="Email" htmlFor="email">
          <input
            id="email"
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
            placeholder="you@example.com"
          />
        </Field>
        <Field label="Password" htmlFor="password" hint={`At least ${minPassword} characters.`}>
          <PasswordInput id="password" value={password} onChange={setPassword} autoComplete="new-password" minLength={minPassword} />
        </Field>
        <label className="flex gap-3 text-sm">
          <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--accent)]" data-testid="agree" />
          <span className="text-text-2">
            I&apos;m at least {minAge} and I agree to the{" "}
            <Link href="/terms" className="underline" target="_blank">
              Terms
            </Link>
            . How my data is handled:{" "}
            <Link href="/privacy" className="underline" target="_blank">
              Privacy
            </Link>
            .
          </span>
        </label>
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? "Creating your account…" : "Create account"}
        </button>
        {error && <FormError>{error}</FormError>}
      </form>
    </div>
  );
}
