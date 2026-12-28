"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { sql } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { user } from "@/lib/db/schema";
import { grantPlan, PAID_PLAN_IDS, type PlanId } from "@/lib/plans";
import { currentUser } from "@/lib/session";

/** The owner gives a player a plan, or takes a granted one back (plan "free"). */
export async function grantPlanAction(form: FormData) {
  const me = await currentUser();
  if (!me?.isAdmin) redirect("/");
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const plan = String(form.get("plan") ?? "") as PlanId;
  const until = String(form.get("until") ?? "").trim();
  const back = (msg: string) => redirect(`/admin?plan=${encodeURIComponent(msg)}#plans`);
  if (!email || ![...PAID_PLAN_IDS, "free"].includes(plan)) back("Give an email and a plan.");
  const db = await getDb();
  const [u] = await db.select({ id: user.id }).from(user).where(sql`lower(${user.email}) = ${email}`);
  if (!u) back(`No account uses ${email}.`);
  const date = until ? new Date(`${until}T23:59:59Z`) : null;
  if (date && Number.isNaN(date.getTime())) back("That date isn't valid.");
  try {
    await grantPlan(u.id, plan, { until: date, note: `granted by ${me.email}` });
  } catch (err) {
    back((err as Error).message);
  }
  revalidatePath("/admin");
  back(plan === "free" ? `${email} is back on Free.` : `${email} now has ${plan}${date ? ` until ${until}` : ""}.`);
}
