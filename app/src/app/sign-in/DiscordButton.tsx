"use client";

import { useState } from "react";
import { authClient } from "@/lib/auth-client";

export function DiscordButton({ enabled, label = "Continue with Discord" }: { enabled: boolean; label?: string }) {
  const [note, setNote] = useState("");
  return (
    <div className="space-y-2">
      <button
        type="button"
        onClick={() =>
          enabled
            ? authClient.signIn.social({ provider: "discord", callbackURL: "/my-aim", errorCallbackURL: "/sign-in?via=discord" })
            : setNote("Discord sign-in isn't available yet.")
        }
        className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#5865F2] px-4 py-3 font-bold text-white"
      >
        <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
          <path d="M20.3 4.4A19.6 19.6 0 0 0 15.4 3l-.6 1.3a18 18 0 0 0-5.5 0L8.7 3a19.5 19.5 0 0 0-4.9 1.5C.7 9.1-.2 13.6.3 18a19.8 19.8 0 0 0 6 3l1.3-2a12.8 12.8 0 0 1-2-1l.5-.4a14 14 0 0 0 12 0l.5.4c-.6.4-1.3.7-2 1l1.3 2a19.7 19.7 0 0 0 6-3c.5-5.1-.9-9.6-3.6-13.6ZM8 15.3c-1.2 0-2.2-1.1-2.2-2.4S6.8 10.5 8 10.5s2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Zm8 0c-1.2 0-2.2-1.1-2.2-2.4s1-2.4 2.2-2.4 2.2 1.1 2.2 2.4-1 2.4-2.2 2.4Z" />
        </svg>
        {label}
      </button>
      {note && <p className="text-sm text-text-2">{note}</p>}
    </div>
  );
}
