"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { authClient } from "@/lib/auth-client";

/** Top right of every page: "Sign in", or the signed-in player's menu. */
export function AccountButton() {
  const { data, isPending } = authClient.useSession();
  const router = useRouter();

  if (isPending) return <span className="inline-block h-9 w-[76px]" aria-hidden />;

  if (!data?.user) {
    return (
      <Link href="/sign-in" className="rounded-lg bg-accent px-3.5 py-2 text-sm font-bold whitespace-nowrap text-accent-ink">
        Sign in
      </Link>
    );
  }

  const u = data.user;
  const initial = (u.name || u.email || "?").trim().charAt(0).toUpperCase();
  return (
    <details className="relative">
      <summary
        className="flex h-9 w-9 cursor-pointer list-none items-center justify-center overflow-hidden rounded-full border border-line bg-surface-2 text-sm font-bold [&::-webkit-details-marker]:hidden"
        aria-label="Account menu"
      >
        {u.image ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={u.image} alt="" className="h-full w-full object-cover" />
        ) : (
          initial
        )}
      </summary>
      <div className="absolute right-0 z-40 mt-2 w-52 overflow-hidden rounded-xl border border-line bg-surface py-1 text-sm shadow-2xl">
        <div className="truncate border-b border-line px-4 py-2.5 text-text-3">{u.email}</div>
        {[
          ["My reports", "/reports"],
          ["My aim", "/my-aim"],
          ["Upload clips", "/upload"],
          ["Profile", "/profile"],
          ["Settings", "/settings"],
          ["Billing", "/billing"],
        ].map(([label, href]) => (
          <Link key={href} href={href} className="block px-4 py-2 hover:bg-surface-2">
            {label}
          </Link>
        ))}
        <button
          type="button"
          className="block w-full border-t border-line px-4 py-2 text-left text-text-2 hover:bg-surface-2"
          onClick={async () => {
            await authClient.signOut();
            router.push("/");
            router.refresh();
          }}
        >
          Sign out
        </button>
      </div>
    </details>
  );
}
