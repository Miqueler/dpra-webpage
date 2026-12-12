"use client";

import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

const TABS = [
  { key: "overview", href: "/admin" },
  { key: "citizens", href: "/admin/citizens" },
  { key: "gifts", href: "/admin/gifts" },
  { key: "switches", href: "/admin/switches" },
  { key: "proposals", href: "/admin/proposals" },
  { key: "activity", href: "/admin/activity" },
] as const;

/** The admin console's tabs. `pending` badge proposals are counted on theirs. */
export function AdminNav({ pending }: { pending: number }) {
  const t = useTranslations("admin.nav");
  const pathname = usePathname();

  return (
    <nav aria-label={t("label")} className="mb-10 flex gap-1 overflow-x-auto border-b border-party-cream/15">
      {TABS.map((tab) => {
        const active = tab.href === "/admin" ? pathname === "/admin" : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.key}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "font-display -mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-3 text-xs uppercase tracking-widest",
              active
                ? "border-party-red text-party-cream"
                : "border-transparent text-party-cream/50 hover:text-party-cream",
            )}
          >
            {t(tab.key)}
            {tab.key === "proposals" && pending > 0 && (
              <span
                className="flex h-5 min-w-5 items-center justify-center rounded-full bg-party-red px-1.5 text-[10px] text-party-cream"
                aria-label={t("pending", { count: pending })}
              >
                {pending}
              </span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
