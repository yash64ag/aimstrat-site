"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { headers } from "next/headers";
import { getAuth } from "@/lib/auth";
import { deleteAccount } from "@/lib/clips";
import { setPrefs } from "@/lib/preferences";
import { currentUser } from "@/lib/session";

export async function savePreferences(form: FormData) {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  await setPrefs(user.id, {
    trainingOptIn: form.get("trainingOptIn") === "on",
    emailWhenDone: form.get("emailWhenDone") === "on",
  });
  revalidatePath("/settings");
}

export async function removeAccount(form: FormData) {
  const user = await currentUser();
  if (!user) redirect("/sign-in");
  if (String(form.get("confirm") ?? "").trim().toLowerCase() !== "delete") {
    redirect("/settings?delete=confirm");
  }
  await getAuth().api.signOut({ headers: await headers() }).catch(() => undefined);
  await deleteAccount(user);
  redirect("/?deleted=1");
}
