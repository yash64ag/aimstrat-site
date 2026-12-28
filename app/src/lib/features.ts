import "server-only";
import { planFor, type PlanId } from "@/lib/plans";
import type { CurrentUser } from "@/lib/session";
import { checkoutOpen } from "@/lib/stripe";

/*
 * What a plan unlocks beyond its clips (the owner's decision, 2026-12-27): My aim's top issues across
 * all clips, and progress over time, are for Pro and Elite. Nothing is held back while paid plans
 * can't be bought (nobody should hit a lock they can't open), nor for admins.
 */
export async function myAimUnlocked(u: Pick<CurrentUser, "id" | "isAdmin">, plan?: PlanId): Promise<boolean> {
  if (u.isAdmin || !checkoutOpen()) return true;
  return (plan ?? (await planFor(u.id))) !== "free";
}
