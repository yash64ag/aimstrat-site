import { json, problem } from "@/lib/http";
import { recordError } from "@/lib/monitor";
import { BillingError, handleStripeEvent, verifyWebhook } from "@/lib/stripe";

/**
 * Stripe's webhook (set up in Stripe: Developers, Webhooks, pointing here). Verified by its signature;
 * an error answer makes Stripe send the event again later, which is what we want if the database or
 * Stripe's API was briefly unreachable.
 */
export async function POST(req: Request): Promise<Response> {
  const payload = await req.text();
  let event;
  try {
    event = verifyWebhook(payload, req.headers.get("stripe-signature"));
  } catch (e) {
    return problem(e instanceof BillingError ? e.message : "Bad request.", e instanceof BillingError ? e.status : 400);
  }
  try {
    return json({ received: true, result: await handleStripeEvent(event) });
  } catch (e) {
    recordError(`stripe webhook ${event.type}`, e);
    return problem("Couldn't handle the event; Stripe will send it again.", 500);
  }
}
