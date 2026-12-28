import "server-only";
import { config } from "@/lib/config";

/** When the Terms and Privacy pages last changed (update with every change to their wording). */
export const LEGAL_UPDATED = "27 December 2026";

/** Who runs AimStrat, as the legal pages name them. */
export const operatorName = config.OPERATOR_NAME || "AimStrat";

/** The contact address: support@aimstrat.app unless CONTACT_EMAIL names another (an empty line keeps the default). */
export const contactEmail: string | null = config.CONTACT_EMAIL || "support@aimstrat.app";

/** Settings the legal pages need before opening (shown on /admin). */
export function legalGaps(): string[] {
  const gaps: string[] = [];
  if (!config.GOVERNING_LAW) gaps.push("GOVERNING_LAW (whose law the Terms follow)");
  return gaps;
}
