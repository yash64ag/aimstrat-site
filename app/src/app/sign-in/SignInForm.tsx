"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function SignInForm({ discord, email: emailOn, devOutbox }: { discord: boolean; email: boolean; devOutbox: boolean }) {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setState("sending");
    const { error } = await authClient.signIn.magicLink({ email, callbackURL: "/my-aim", errorCallbackURL: "/sign-in?error=link" });
    if (error) {
      setError(error.message ?? "That didn't work. Try again in a minute.");
      setState("error");
    } else setState("sent");
  }

  if (state === "sent") {
    return (
      <div className="space-y-2 rounded-xl border border-line bg-surface p-5" role="status">
        <p className="font-semibold">Check your inbox</p>
        <p className="text-sm text-text-2">
          If <b>{email}</b> has access, a sign-in link is on its way. It works once, for 10 minutes.
        </p>
        {devOutbox && (
          <p className="text-sm">
            Development: the email is in the{" "}
            <a className="font-medium text-accent underline" href="/dev/outbox">
              development outbox
            </a>
            .
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={() =>
          discord
            ? authClient.signIn.social({ provider: "discord", callbackURL: "/my-aim", errorCallbackURL: "/sign-in?via=discord" })
            : setNote("Discord sign-in opens soon.")
        }
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#5865F2] px-4 py-3 font-bold text-white"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18 18 0 0 0-5.5 0L8.7 3a19.5 19.5 0 0 0-4.9 1.5C.7 9.1-.2 13.6.3 18a19.8 19.8 0 0 0 6 3l1.3-2a12.8 12.8 0 0 1-2-1l.5-.4a14 14 0 0 0 12 0l.5.4c-.6.4-1.3.7-2 1l1.3 2a19.7 19.7 0 0 0 6-3c.5-5.1-.9-9.6-3.6-13.6ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.5 8 10.5s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z" />
        </svg>
        Continue with Discord
      </button>
      <div className="flex items-center gap-3 text-xs text-text-3">
        <span className="h-px flex-1 bg-line" /> or <span className="h-px flex-1 bg-line" />
      </div>
      <form
        onSubmit={(e) => {
          if (!emailOn) {
            e.preventDefault();
            setNote("Email sign-in opens soon.");
            return;
          }
          void submit(e);
        }}
        className="space-y-3"
      >
        <label className="block text-sm font-medium" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          type="email"
          required
          autoComplete="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full rounded-lg border border-line bg-surface px-3 py-2.5 text-base outline-none focus:border-accent"
          placeholder="you@example.com"
        />
        <button
          type="submit"
          disabled={state === "sending"}
          className="w-full rounded-lg border border-line px-4 py-2.5 font-semibold hover:bg-surface-2 disabled:opacity-60"
        >
          {state === "sending" ? "Sending…" : "Email me a sign-in link"}
        </button>
        {state === "error" && (
          <p className="text-sm text-danger" role="alert">
            {error}
          </p>
        )}
      </form>
      {note && (
        <p className="rounded-lg border border-line bg-surface px-3 py-2 text-sm text-text-2" role="status">
          {note}
        </p>
      )}
      <p className="text-xs text-text-3">
        By continuing you agree to the <a href="/terms" className="underline">Terms</a> and{" "}
        <a href="/privacy" className="underline">Privacy</a> notice.
      </p>
    </div>
  );
}
