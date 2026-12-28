import "server-only";
import fs from "node:fs";
import path from "node:path";
import { config, isProduction } from "@/lib/config";
import { recordError } from "@/lib/monitor";
import { type EmailKind, takeEmailSlot } from "@/lib/usage";

export type Email = { to: string; subject: string; text: string; html?: string };

const OUTBOX = () => path.resolve(config.LOCAL_DATA_DIR, "outbox.jsonl");

/** Today's email allowance is used up (thrown for sign-in links; notices are skipped instead). */
export class EmailAllowanceUsed extends Error {}

/**
 * Sends an email, within the day's allowance (EMAIL_DAILY_LIMIT): a sign-in link throws
 * EmailAllowanceUsed when none is left, a notice is skipped (returns false). "console"
 * (development) prints it and keeps it in the development outbox (/dev/outbox); "resend" sends it
 * through Resend's API (no SDK needed).
 */
export async function sendEmail(mail: Email, kind: EmailKind = "notice"): Promise<boolean> {
  if (!(await takeEmailSlot(kind))) {
    if (kind === "sign_in") {
      recordError("email", new Error("Today's email allowance is used up: a sign-in link wasn't sent."));
      throw new EmailAllowanceUsed("Today's email allowance is used up.");
    }
    console.warn(`[email] not sent (today's allowance for notices is used up): ${mail.subject}`);
    return false;
  }
  if (config.EMAIL_DRIVER === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${config.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: config.EMAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
    });
    if (!res.ok) throw new Error(`Email not sent (Resend answered ${res.status}): ${await res.text()}`);
    return true;
  }
  console.log(`\n[email] to ${mail.to}: ${mail.subject}\n${mail.text}\n`);
  if (!isProduction && config.LOCAL_DATA_DIR !== ":memory:") {
    fs.mkdirSync(path.dirname(OUTBOX()), { recursive: true });
    fs.appendFileSync(OUTBOX(), JSON.stringify({ at: new Date().toISOString(), ...mail }) + "\n");
  }
  return true;
}

/** The development outbox, newest first. */
export function readOutbox(limit = 20): (Email & { at: string })[] {
  if (isProduction || !fs.existsSync(OUTBOX())) return [];
  return fs
    .readFileSync(OUTBOX(), "utf8")
    .trim()
    .split("\n")
    .filter(Boolean)
    .map((l) => JSON.parse(l))
    .reverse()
    .slice(0, limit);
}

export function signInEmail(url: string): Email & { to: "" } {
  return {
    to: "",
    subject: "Your AimStrat sign-in link",
    text: `Sign in to AimStrat:\n\n${url}\n\nThe link works once, for 10 minutes. If you didn't ask for it, ignore this email.`,
    html: `<p>Sign in to AimStrat:</p><p><a href="${url}">Sign in</a></p><p style="color:#666">The link works once, for 10 minutes. If you didn't ask for it, ignore this email.</p>`,
  };
}

export function verifyEmail(url: string): Email & { to: "" } {
  return {
    to: "",
    subject: "Confirm your AimStrat email",
    text: `Confirm your email to finish creating your AimStrat account:\n\n${url}\n\nThe link works for 24 hours. If you didn't sign up, ignore this email: no account is made without it.`,
    html: `<p>Confirm your email to finish creating your AimStrat account:</p><p><a href="${url}">Confirm my email</a></p><p style="color:#666">The link works for 24 hours. If you didn't sign up, ignore this email: no account is made without it.</p>`,
  };
}

export function resetPasswordEmail(url: string): Email & { to: "" } {
  return {
    to: "",
    subject: "Reset your AimStrat password",
    text: `Choose a new password for AimStrat:\n\n${url}\n\nThe link works once, for 1 hour. If you didn't ask for it, ignore this email: your password stays as it is.`,
    html: `<p>Choose a new password for AimStrat:</p><p><a href="${url}">Choose a new password</a></p><p style="color:#666">The link works once, for 1 hour. If you didn't ask for it, ignore this email: your password stays as it is.</p>`,
  };
}

/** Someone tried to sign up with an address that already has an account (the sign-up page doesn't say so). */
export function existingAccountEmail(appUrl: string): Email & { to: "" } {
  const signIn = `${appUrl}/sign-in`;
  const reset = `${appUrl}/forgot-password`;
  return {
    to: "",
    subject: "You already have an AimStrat account",
    text: `Someone, maybe you, tried to create an AimStrat account with this email. You already have one.\n\nSign in: ${signIn}\nForgot your password? ${reset}\n\nIf it wasn't you, you can ignore this email.`,
    html: `<p>Someone, maybe you, tried to create an AimStrat account with this email. You already have one.</p><p><a href="${signIn}">Sign in</a> · <a href="${reset}">Forgot your password?</a></p><p style="color:#666">If it wasn't you, you can ignore this email.</p>`,
  };
}

export function analysisDoneEmail(clipName: string, url: string, fights: number): Email & { to: "" } {
  const what = fights === 1 ? "1 fight" : `${fights} fights`;
  return {
    to: "",
    subject: `Your aim diagnosis is ready: ${clipName}`,
    text: `AimStrat read ${what} in ${clipName}.\n\nSee the diagnosis: ${url}`,
    html: `<p>AimStrat read ${what} in <b>${escapeHtml(clipName)}</b>.</p><p><a href="${url}">See the diagnosis</a></p>`,
  };
}

export function reportReadyEmail(clips: number, analysed: number, url: string): Email & { to: "" } {
  const n = (k: number) => (k === 1 ? "1 clip" : `${k} clips`);
  const what = analysed === clips ? `Your ${n(clips)} ${clips === 1 ? "is" : "are"} analysed.` : `${analysed} of your ${n(clips)} were analysed; the others couldn't be (the report says why).`;
  return {
    to: "",
    subject: clips === 1 ? "Your aim report is ready" : `Your aim report is ready: ${n(clips)}`,
    text: `${what}\n\nSee your report: ${url}`,
    html: `<p>${escapeHtml(what)}</p><p><a href="${url}">See your report</a></p>`,
  };
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}
