import { billingForm } from "@/lib/billing-routes";
import { portalUrl } from "@/lib/stripe";

/** "Manage billing": on to Stripe's customer portal (card, invoices, switch plan, cancel). */
export const POST = billingForm(async (_form, user) => portalUrl(user.id));
