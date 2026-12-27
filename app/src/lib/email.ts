import "server-only";
import fs from "node:fs";
import path from "node:path";
import { config, isProduction } from "@/lib/config";

export type Email = { to: string; subject: string; text: string; html?: string };

const OUTBOX = () => path.resolve(config.LOCAL_DATA_DIR, "outbox.jsonl");

/**
 * Sends an email. "console" (development) prints it and keeps it in the development outbox
 * (/dev/outbox); "resend" sends it through Resend's API (no SDK needed).
 */
export async function sendEmail(mail: Email): Promise<void> {
  if (config.EMAIL_DRIVER === "resend") {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${config.RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: config.EMAIL_FROM, to: [mail.to], subject: mail.subject, text: mail.text, html: mail.html }),
    });
    if (!res.ok) throw new Error(`Email not sent (Resend answered ${res.status}): ${await res.text()}`);
    return;
  }
  console.log(`\n[email] to ${mail.to}: ${mail.subject}\n${mail.text}\n`);
  if (!isProduction && config.LOCAL_DATA_DIR !== ":memory:") {
    fs.mkdirSync(path.dirname(OUTBOX()), { recursive: true });
    fs.appendFileSync(OUTBOX(), JSON.stringify({ at: new Date().toISOString(), ...mail }) + "\n");
  }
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
