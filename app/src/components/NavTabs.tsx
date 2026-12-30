"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** The header tabs: each in its own faint box, the current page lit up. */
export function NavTabs({ tabs }: { tabs: readonly (readonly [string, string])[] }) {
  const path = usePathname();
  return (
    <nav className="ml-auto hidden items-center gap-2 md:flex" aria-label="Main">
      {tabs.map(([label, href]) => {
        // A clip's own page belongs to My reports.
        const on = path === href || path.startsWith(href + "/") || (href === "/reports" && path.startsWith("/clips/"));
        return (
          <Link
            key={href}
            href={href}
            aria-current={on ? "page" : undefined}
            className={`rounded-lg border px-3.5 py-1.5 text-sm font-medium whitespace-nowrap transition-colors ${
              on
                ? "border-accent/50 bg-accent/10 text-text"
                : "border-white/10 bg-white/[0.03] text-text-2 hover:border-white/25 hover:bg-white/[0.07] hover:text-text"
            }`}
          >
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
