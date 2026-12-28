"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { saveProfile } from "@/lib/profile";
import { currentUser } from "@/lib/session";

export type ProfileFormState = { saved: boolean; errors: Record<string, string> };

export async function saveProfileAction(_prev: ProfileFormState, form: FormData): Promise<ProfileFormState> {
  const me = await currentUser();
  if (!me) redirect("/sign-in");
  const fields = ["name", "riotId", "region", "rank", "peakRank", "role", "mainAgents", "goal"];
  const raw = Object.fromEntries(fields.map((f) => [f, String(form.get(f) ?? "")]));
  const result = await saveProfile(me.id, raw);
  if (!result.ok) return { saved: false, errors: result.errors };
  revalidatePath("/profile");
  return { saved: true, errors: {} };
}
