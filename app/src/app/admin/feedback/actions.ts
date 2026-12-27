"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { FIGHT_REPORT_STATUSES, type FightReportStatus } from "@/lib/db/schema";
import { reviewReport } from "@/lib/feedback";
import { currentUser } from "@/lib/session";

/** Approve, reject, or put back a misread report (owner only). */
export async function review(form: FormData) {
  const me = await currentUser();
  if (!me?.isAdmin) redirect("/admin");
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "") as FightReportStatus;
  if (!id || !FIGHT_REPORT_STATUSES.includes(status)) return;
  await reviewReport(id, status);
  revalidatePath("/admin/feedback");
  revalidatePath("/admin");
}
