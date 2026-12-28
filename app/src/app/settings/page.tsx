import type { Metadata } from "next";
import Link from "next/link";
import { Page, PageHead, PreviewBanner } from "@/components/site";
import { config } from "@/lib/config";
import { getPrefs } from "@/lib/preferences";
import { discordEnabled, MIN_PASSWORD } from "@/lib/auth";
import { currentUser, signInMethods } from "@/lib/session";
import { removeAccount, savePreferences } from "./actions";
import { SignInMethods } from "./SignInMethods";

export const metadata: Metadata = { title: "Settings", robots: { index: false } };

export default async function SettingsPage({ searchParams }: PageProps<"/settings">) {
  const user = await currentUser();
  const prefs = user ? await getPrefs(user.id) : { trainingOptIn: false, emailWhenDone: true };
  const methods = user ? await signInMethods(user.id) : { password: false, discord: false };
  const { delete: del, discord: discordResult } = await searchParams;
  const off = !user;
  return (
    <Page>
      <PageHead label="Account" title="Settings">
        {user ? `Signed in as ${user.email}` : undefined}
      </PageHead>
      {off && <PreviewBanner>These are your settings once you&apos;re signed in.</PreviewBanner>}
      <div className="max-w-2xl space-y-6">
        <form action={savePreferences} className="space-y-4 rounded-xl border border-line bg-surface p-5">
          <h2 className="font-semibold">Clips and emails</h2>
          <label className="flex gap-3">
            <input type="checkbox" name="emailWhenDone" defaultChecked={prefs.emailWhenDone} disabled={off} className="mt-1 h-4 w-4 accent-[var(--accent)]" />
            <span className="font-medium">Email me when an analysis is ready</span>
          </label>
          <label className="flex gap-3">
            <input type="checkbox" name="trainingOptIn" defaultChecked={prefs.trainingOptIn} disabled={off} className="mt-1 h-4 w-4 accent-[var(--accent)]" />
            <span>
              <span className="font-medium">Let AimStrat use my clips to improve the engine</span>
              <span className="block text-sm text-text-2">
                Off unless you turn it on. When on, clips you upload from now on may be kept beyond the usual{" "}
                {config.CLIP_RETENTION_DAYS} days and looked at to make the engine more accurate.
              </span>
            </span>
          </label>
          <button type="submit" disabled={off} className="rounded-lg bg-accent px-4 py-2 font-semibold text-accent-ink disabled:opacity-60">
            Save
          </button>
        </form>

        <section className="space-y-3 rounded-xl border border-line bg-surface p-5">
          <h2 className="font-semibold">Signing in</h2>
          {discordResult === "error" && (
            <p className="text-sm text-danger" role="alert">
              Discord wasn&apos;t linked. The Discord account must use the same, verified email as your AimStrat account.
            </p>
          )}
          {user ? (
            <SignInMethods email={user.email} password={methods.password} discord={methods.discord} discordEnabled={discordEnabled} minPassword={MIN_PASSWORD} />
          ) : (
            <p className="text-sm text-text-2">Email and password, an email link, or Discord.</p>
          )}
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="font-semibold">Profile</h2>
          <p className="mt-1 text-sm text-text-2">
            Your name, Riot ID, rank and goals: <Link href="/profile" className="text-accent">edit your profile</Link>.
          </p>
        </section>

        <section className="rounded-xl border border-line bg-surface p-5">
          <h2 className="font-semibold">Plan</h2>
          <p className="mt-1 text-sm text-text-2">
            Manage your plan in <Link href="/billing" className="text-accent">Billing</Link>.
          </p>
        </section>

        <section className="space-y-2 rounded-xl border border-line bg-surface p-5">
          <h2 className="font-semibold">What is kept, and for how long</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-text-2">
            <li>Your clips are private. Only you can see them, through links that expire.</li>
            <li>Each video is deleted {config.CLIP_RETENTION_DAYS} days after upload. Its analysis stays until you delete it.</li>
            <li>Deleting a clip deletes the video and its analysis at once.</li>
          </ul>
        </section>

        <form action={removeAccount} className="space-y-3 rounded-xl border border-line bg-surface p-5">
          <h2 className="font-semibold text-danger">Delete your account</h2>
          <p className="text-sm text-text-2">Everything is deleted for good. Type <b>delete</b> to confirm.</p>
          {del === "confirm" && <p className="text-sm text-danger">Type the word delete to confirm.</p>}
          <div className="flex gap-2">
            <input name="confirm" autoComplete="off" disabled={off} className="w-40 rounded-lg border border-line bg-bg px-3 py-2" aria-label="Type delete to confirm" />
            <button type="submit" disabled={off} className="rounded-lg border border-line px-4 py-2 font-semibold text-danger disabled:opacity-60">
              Delete account
            </button>
          </div>
        </form>
      </div>
    </Page>
  );
}
