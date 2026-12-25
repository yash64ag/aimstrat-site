import { notFound } from "next/navigation";
import { connection } from "next/server";
import { config, isProduction } from "@/lib/config";
import { readOutbox } from "@/lib/email";

export const metadata = { title: "Development outbox", robots: { index: false } };

/** Development only: the emails the app would have sent (sign-in links, "your diagnosis is ready"). */
export default async function Outbox() {
  await connection();
  if (isProduction || config.EMAIL_DRIVER !== "console") notFound();
  const mails = readOutbox();
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="text-xl font-semibold">Development outbox</h1>
      <p className="mt-1 mb-6 text-sm text-text-3">Emails are printed here instead of sent while EMAIL_DRIVER is console.</p>
      {mails.length === 0 && <p className="text-text-2">Nothing sent yet.</p>}
      <ul className="space-y-3">
        {mails.map((m, i) => {
          const link = m.text.match(/https?:\/\/\S+/)?.[0];
          return (
            <li key={i} className="rounded-lg border border-line bg-surface p-4">
              <div className="text-xs text-text-3">
                {new Date(m.at).toLocaleString()} · to {m.to}
              </div>
              <div className="font-medium">{m.subject}</div>
              {link && (
                <a href={link} className="mt-1 block break-all text-sm text-accent underline" data-testid="outbox-link">
                  {link}
                </a>
              )}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
