import "server-only";
import { config } from "@/lib/config";

/*
 * Who may get in. While ACCESS_MODE is "closed" (the default, the owner's decision of
 * 2026-11-27: nobody gets in until the engine is good enough for an open beta), only the
 * addresses in ALLOWED_EMAILS and ADMIN_EMAILS can sign in, and nobody else can create an
 * account. "open" lets anyone sign up, with a monthly clip limit.
 */

export function isAdminEmail(email: string | null | undefined): boolean {
  return !!email && config.ADMIN_EMAILS.includes(email.trim().toLowerCase());
}

export function mayEnter(email: string | null | undefined): boolean {
  if (!email) return false;
  if (config.ACCESS_MODE === "open") return true;
  const e = email.trim().toLowerCase();
  return config.ALLOWED_EMAILS.includes(e) || config.ADMIN_EMAILS.includes(e);
}

/**
 * Why a new account may not be made, or null when it may. Two rules: the address must be let in
 * (`mayEnter`), and it must be verified. Email links prove the address; Discord says whether the
 * player verified the email on their Discord account. Without that rule, anyone could put an
 * invited player's address on a Discord account without verifying it and sign in as them.
 */
export function newAccountProblem(u: { email?: string | null; emailVerified?: boolean | null }): {
  code: "NOT_INVITED" | "EMAIL_NOT_VERIFIED";
  message: string;
} | null {
  if (!mayEnter(u.email)) return { code: "NOT_INVITED", message: "AimStrat isn't open yet." };
  if (!u.emailVerified) return { code: "EMAIL_NOT_VERIFIED", message: "That email address isn't verified." };
  return null;
}

/** Clips a user may upload this calendar month (Infinity for admins and while closed). */
export function monthlyClipLimit(email: string): number {
  if (isAdminEmail(email) || config.ACCESS_MODE === "closed") return Infinity;
  return config.MONTHLY_CLIP_LIMIT;
}
