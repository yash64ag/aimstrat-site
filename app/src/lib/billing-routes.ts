import "server-only";
import { config } from "@/lib/config";
import { recordError } from "@/lib/monitor";
import { sameOrigin } from "@/lib/http";
import { userFromRequest, type CurrentUser } from "@/lib/session";
import { BillingError } from "@/lib/stripe";

const to = (path: string) => Response.redirect(new URL(path, config.APP_URL), 303);

/**
 * A billing button (a plain form, so it works without JavaScript): sends the player on to Stripe, or
 * back to Billing with a message in plain words.
 */
export function billingForm(handler: (form: FormData, user: CurrentUser) => Promise<string>) {
  return async (req: Request): Promise<Response> => {
    if (!sameOrigin(req)) return new Response("Cross-site request refused.", { status: 403 });
    const user = await userFromRequest(req);
    if (!user) return to("/sign-in");
    try {
      return Response.redirect(await handler(await req.formData(), user), 303);
    } catch (e) {
      if (!(e instanceof BillingError)) recordError(`${req.method} ${new URL(req.url).pathname}`, e);
      const message = e instanceof BillingError ? e.message : "Stripe couldn't be reached. Try again in a minute.";
      return to(`/billing?problem=${encodeURIComponent(message)}`);
    }
  };
}
