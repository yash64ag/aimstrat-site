import Link from "next/link";
import { AccountButton } from "./AccountButton";
import { BetaBadge, Wordmark } from "./brand";
import { NavTabs } from "./NavTabs";

export const PLANS_LABEL = "Plans";

export const TABS = [
  ["See analysis", "/analysis"],
  ["Upload clips", "/upload"],
  ["My reports", "/reports"],
  ["My aim", "/my-aim"],
  [PLANS_LABEL, "/pricing"],
] as const;

/** How wide a page's content runs: the usual, a report's (wider), the clip page's (widest). */
export type Width = "normal" | "wider" | "widest";
const MAX_W: Record<Width, string> = { normal: "max-w-6xl", wider: "max-w-[88rem]", widest: "max-w-[100rem]" };

export function SiteHeader({ right, width = "normal" }: { right?: React.ReactNode; width?: Width }) {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-black/85 backdrop-blur">
      <div className={`mx-auto flex h-14 items-center gap-3 px-4 sm:px-6 ${MAX_W[width]}`}>
        <Wordmark />
        <span className="hidden sm:inline">
          <BetaBadge />
        </span>
        {right ?? (
          <>
            <NavTabs tabs={TABS} />
            <div className="ml-auto flex items-center gap-2 md:ml-2">
              <details className="relative md:hidden">
                <summary
                  className="flex h-9 cursor-pointer list-none items-center rounded-lg border border-line px-3 text-sm font-medium [&::-webkit-details-marker]:hidden"
                  aria-label="Menu"
                >
                  Menu
                </summary>
                <nav
                  className="absolute right-0 z-40 mt-2 w-48 overflow-hidden rounded-xl border border-line bg-surface py-1 shadow-2xl"
                  aria-label="Main"
                >
                  {TABS.map(([label, href]) => (
                    <Link key={href} href={href} className="block px-4 py-2.5 text-sm hover:bg-surface-2">
                      {label}
                    </Link>
                  ))}
                </nav>
              </details>
              <AccountButton />
            </div>
          </>
        )}
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="mt-auto border-t border-line">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm sm:grid-cols-[1.4fr_1fr_1fr_1fr] sm:px-6">
        <div className="space-y-2">
          <Wordmark />
          <p className="text-text-3">High level aim analysis for Valorant, from a clip.</p>
        </div>
        <FooterCol title="Product" links={[["See analysis", "/analysis"], ["Upload clips", "/upload"], ["My reports", "/reports"], ["My aim", "/my-aim"], [PLANS_LABEL, "/pricing"]]} />
        <FooterCol title="Help" links={[["FAQ", "/#faq"], ["Clip guide", "/#clips"], ["Contact", "/contact"], ["Discord server", "/contact#discord"]]} />
        <FooterCol title="Legal" links={[["Privacy", "/privacy"], ["Terms", "/terms"]]} />
      </div>
      <div className="mx-auto max-w-6xl border-t border-line px-4 py-5 text-xs text-text-3 sm:px-6">
        © {new Date().getFullYear()} AimStrat · Not affiliated with or endorsed by Riot Games. VALORANT is a trademark of
        Riot Games, Inc.
      </div>
    </footer>
  );
}

function FooterCol({ title, links }: { title: string; links: [string, string][] }) {
  return (
    <div>
      <div className="mb-2 font-semibold">{title}</div>
      <ul className="space-y-1.5">
        {links.map(([label, href]) => (
          <li key={label}>
            <Link href={href} className="text-text-3 hover:text-text">
              {label}
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** A page's title block, the same everywhere. */
export function PageHead({ label, title, children }: { label?: string; title: string; children?: React.ReactNode }) {
  return (
    <div className="mb-8">
      {label && <div className="text-sm font-semibold text-accent">{label}</div>}
      <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-5xl">{title}</h1>
      {children && <div className="mt-3 max-w-2xl text-lg text-text-2">{children}</div>}
    </div>
  );
}

/** "Soon" tag for parts that are laid out but not working yet. */
export function Soon({ children = "Soon" }: { children?: React.ReactNode }) {
  return (
    <span className="inline-flex rounded-full border border-line px-2 py-0.5 align-middle text-[11px] font-semibold tracking-wide text-text-3 uppercase">
      {children}
    </span>
  );
}

/** Banner on pages shown with example data to someone not signed in. */
export function PreviewBanner({ children }: { children: React.ReactNode }) {
  return (
    <div className="mb-8 flex flex-wrap items-center gap-3 rounded-xl border border-accent/40 bg-accent-soft px-4 py-3 text-sm">
      <span className="font-bold text-accent">Preview</span>
      <span className="text-text-2">{children}</span>
      <Link href="/sign-in" className="ml-auto font-semibold text-accent">
        Sign in →
      </Link>
    </div>
  );
}

/**
 * A page under the site's header. `fit` (the clip page): widest, less space on top, and on screens big
 * enough it fills the screen exactly, with no footer, so only what's inside it scrolls. `wider` (a
 * report): wider than other pages and less space on top, so an open clip fits the screen.
 */
export function Page({ children, fit = false, wider = false }: { children: React.ReactNode; fit?: boolean; wider?: boolean }) {
  if (fit) {
    return (
      <>
        <SiteHeader width="widest" />
        <main className="mx-auto flex w-full max-w-[100rem] flex-1 flex-col px-4 py-5 sm:px-6 fit:h-[calc(100dvh-3.5rem-1px)] fit:min-h-0 fit:flex-none fit:pb-4 fit:pt-4">
          {children}
        </main>
        <div className="fit:hidden">
          <SiteFooter />
        </div>
      </>
    );
  }
  if (wider) {
    return (
      <>
        <SiteHeader width="wider" />
        <main className="mx-auto w-full max-w-[88rem] flex-1 px-4 pt-6 pb-12 sm:px-6 sm:pt-8 sm:pb-16">{children}</main>
        <SiteFooter />
      </>
    );
  }
  return (
    <>
      <SiteHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-16">{children}</main>
      <SiteFooter />
    </>
  );
}
