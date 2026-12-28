"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { authClient } from "@/lib/auth-client";
import { DevOutboxNote, Field, FormError, inputClass, Notice, PasswordInput, primaryButton, secondaryButton } from "@/components/forms";
import { DiscordButton } from "./DiscordButton";

type Mode = "password" | "link";

export function SignInForm({ discord, email: emailOn, devOutbox }: { discord: boolean; email: boolean; devOutbox: boolean }) {
  const router = useRouter();
  const [mode, setMode] = useState<Mode>("password");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState<"" | "link" | "confirm">("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!emailOn) return setError("Email sign-in isn't available yet. Use Discord.");
    setBusy(true);
    setError("");
    if (mode === "link") {
      const { error } = await authClient.signIn.magicLink({ email, callbackURL: "/my-aim", errorCallbackURL: "/sign-in?error=link" });
      setBusy(false);
      if (error) return setError(error.message ?? "That didn't work. Try again in a minute.");
      return setSent("link");
    }
    const { error } = await authClient.signIn.email({ email, password, callbackURL: "/my-aim" });
    setBusy(false);
    if (!error) {
      router.push("/my-aim");
      return router.refresh();
    }
    if (error.code === "EMAIL_NOT_VERIFIED") return setSent("confirm");
    if (error.code === "INVALID_EMAIL_OR_PASSWORD") return setError("That email and password don't match. Forgot your password? Reset it below.");
    setError(error.message ?? "That didn't work. Try again in a minute.");
  }

  if (sent) {
    return (
      <Notice title={sent === "link" ? "Check your inbox" : "Confirm your email first"}>
        <p>
          {sent === "link" ? (
            <>
              If <b>{email}</b> can sign in, a sign-in link is on its way. It works once, for 10 minutes.
            </>
          ) : (
            <>
              We&apos;ve sent a new confirmation link to <b>{email}</b>. Open it to finish setting up your account.
            </>
          )}
        </p>
        {devOutbox && <DevOutboxNote />}
      </Notice>
    );
  }

  return (
    <div className="space-y-5">
      <DiscordButton enabled={discord} />
      <div className="flex items-center gap-3 text-xs text-text-3">
        <span className="h-px flex-1 bg-line" /> or with your email <span className="h-px flex-1 bg-line" />
      </div>
      <form onSubmit={(e) => void submit(e)} className="space-y-4">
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
        {mode === "password" && (
          <Field label="Password" htmlFor="password">
            <PasswordInput id="password" value={password} onChange={setPassword} autoComplete="current-password" />
          </Field>
        )}
        <button type="submit" disabled={busy} className={mode === "password" ? primaryButton : secondaryButton}>
          {busy ? (mode === "link" ? "Sending…" : "Signing in…") : mode === "link" ? "Email me a sign-in link" : "Sign in"}
        </button>
        {error && <FormError>{error}</FormError>}
      </form>
      <div className="flex flex-wrap justify-between gap-2 text-sm">
        <Link href="/forgot-password" className="text-accent">
          Forgot password?
        </Link>
        <button type="button" onClick={() => setMode(mode === "password" ? "link" : "password")} className="text-text-2 underline">
          {mode === "password" ? "Email me a sign-in link instead" : "Use my password instead"}
        </button>
      </div>
    </div>
  );
}
