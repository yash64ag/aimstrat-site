import { billingForm } from "@/lib/billing-routes";
import type { PlanId } from "@/lib/plans";
import { checkoutUrl, type Period } from "@/lib/stripe";

/** "Get Pro" / "Get Elite": on to Stripe's checkout page. */
export const POST = billingForm(async (form, user) => {
  const plan = String(form.get("plan") ?? "") as PlanId;
  const period: Period = form.get("period") === "yearly" ? "yearly" : "monthly";
  return checkoutUrl(user, plan, period);
});
