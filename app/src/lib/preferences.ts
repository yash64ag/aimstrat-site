import "server-only";
import { eq } from "drizzle-orm";
import { getDb } from "@/lib/db";
import { preferences } from "@/lib/db/schema";

export type Prefs = { trainingOptIn: boolean; emailWhenDone: boolean };

export async function getPrefs(userId: string): Promise<Prefs> {
  const db = await getDb();
  const [p] = await db.select().from(preferences).where(eq(preferences.userId, userId));
  return { trainingOptIn: p?.trainingOptIn ?? false, emailWhenDone: p?.emailWhenDone ?? true };
}

export async function setPrefs(userId: string, next: Partial<Prefs>): Promise<void> {
  const db = await getDb();
  const current = await getPrefs(userId);
  const optInChanged = next.trainingOptIn !== undefined && next.trainingOptIn !== current.trainingOptIn;
  const values = {
    userId,
    trainingOptIn: next.trainingOptIn ?? current.trainingOptIn,
    emailWhenDone: next.emailWhenDone ?? current.emailWhenDone,
    ...(optInChanged ? { trainingOptInChangedAt: new Date() } : {}),
  };
  await db.insert(preferences).values(values).onConflictDoUpdate({ target: preferences.userId, set: values });
}
