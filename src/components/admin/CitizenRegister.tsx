"use client";

import { useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export type RegisterRow = {
  id: string;
  username: string;
  email: string | null;
  rank: string;
  coins: number;
  plays: number;
  isAdmin: boolean;
  isEditor: boolean;
  createdAt: string;
  lastSignInAt: string | null;
};

const SORTS = ["username", "coins", "joined", "lastSeen", "plays"] as const;
type Sort = (typeof SORTS)[number];

const compare: Record<Sort, (a: RegisterRow, b: RegisterRow) => number> = {
  username: (a, b) => a.username.localeCompare(b.username),
  coins: (a, b) => b.coins - a.coins,
  joined: (a, b) => b.createdAt.localeCompare(a.createdAt),
  lastSeen: (a, b) => (b.lastSignInAt ?? "").localeCompare(a.lastSignInAt ?? ""),
  plays: (a, b) => b.plays - a.plays,
};

/** The register: every citizen, searchable and sortable, each opening their file. */
export function CitizenRegister({ rows, locale }: { rows: RegisterRow[]; locale: string }) {
  const t = useTranslations("admin");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("username");

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return rows
      .filter((row) => !q || row.username.toLowerCase().includes(q) || row.email?.toLowerCase().includes(q))
      .sort(compare[sort]);
  }, [rows, query, sort]);

  const seen = (value: string | null) => (value ? new Date(value).toLocaleDateString(locale) : t("never"));

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("citizens.search")}
          aria-label={t("citizens.search")}
          className="min-w-0 flex-1 border border-party-cream/30 bg-party-black px-3 py-2 text-sm text-party-cream placeholder:text-party-cream/40 focus:border-party-red focus:outline-none"
        />
        <label className="flex items-center gap-2 text-xs uppercase tracking-widest text-party-cream/50">
          {t("citizens.sort")}
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as Sort)}
            className="border border-party-cream/30 bg-party-black px-2 py-2 text-xs uppercase tracking-wide text-party-cream focus:border-party-red focus:outline-none"
          >
            {SORTS.map((key) => (
              <option key={key} value={key}>
                {t(`citizens.sorts.${key}`)}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="mb-2 text-xs text-party-cream/40" aria-live="polite">
        {t("citizens.count", { shown: shown.length, total: rows.length })}
      </p>
      <ul>
        {shown.map((row) => (
          <li key={row.id} className="border-t border-party-cream/10">
            <Link
              href={`/admin/citizens/${row.id}`}
              className="flex flex-wrap items-center gap-x-4 gap-y-1 py-3 hover:bg-party-cream/5"
            >
              <span className="font-display min-w-0 flex-1 basis-40 truncate text-party-cream">
                {row.username}
                {row.isAdmin && (
                  <span className="ml-2 border border-party-red px-1.5 py-0.5 align-middle text-[10px] uppercase tracking-widest text-party-red">
                    {t("adminBadge")}
                  </span>
                )}
                {!row.isAdmin && row.isEditor && (
                  <span className="ml-2 border border-atzar-gold px-1.5 py-0.5 align-middle text-[10px] uppercase tracking-widest text-atzar-gold">
                    {t("bulletinEditor.badge")}
                  </span>
                )}
              </span>
              <span className="basis-32 text-xs uppercase tracking-widest text-party-red">{row.rank}</span>
              <span className="font-display basis-20 text-atzar-gold sm:text-right">{row.coins}¤</span>
              <span className="basis-24 text-xs text-party-cream/50 sm:text-right">
                {t("playsCount", { count: row.plays })}
              </span>
              <span className="basis-28 text-xs text-party-cream/40 sm:text-right">
                {t("citizens.seen", { date: seen(row.lastSignInAt) })}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {shown.length === 0 && <p className="py-6 text-sm text-party-cream/50">{t("empty")}</p>}
    </div>
  );
}
