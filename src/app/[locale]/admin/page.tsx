import { clsx } from "clsx";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { requireAdmin } from "@/lib/admin";
import { DATABASE_QUOTA_BYTES } from "@/lib/quotas";
import { STORAGE_QUOTA_BYTES, formatBytes } from "@/lib/stickers";
import { RARITIES, type Rarity } from "@/lib/cosmetics/hats";
import { isGameSlug } from "@/lib/games/registry";
import { LinkButton } from "@/components/ui/LinkButton";
import { UsageMeter } from "@/components/admin/UsageMeter";
import { CleanUnusedPhotosButton } from "@/components/admin/CleanUnusedPhotosButton";
import { DailyBars } from "@/components/admin/DailyBars";
import { DataTable, Panel, Stat } from "@/components/admin/AdminParts";
import type { AdminStatistics } from "@/types/database";

/** The periods the dashboard can cover, in days. */
const WINDOWS = [7, 30, 90] as const;
const DEFAULT_WINDOW = 30;

export default async function AdminOverviewPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ days?: string | string[] }>;
}) {
  const { locale } = await params;
  setRequestLocale(locale);
  const { supabase } = await requireAdmin(locale);

  const asked = Number((await searchParams).days);
  const days = WINDOWS.find((w) => w === asked) ?? DEFAULT_WINDOW;

  const [{ data: statistics, error }, { data: storageRows }, { data: databaseSize }] = await Promise.all([
    supabase.rpc("admin_statistics", { window_days: days }),
    supabase.rpc("sticker_storage_usage"),
    supabase.rpc("database_usage"),
  ]);
  const stats = statistics as AdminStatistics | null;
  const storage = storageRows?.[0] ?? null;
  const databaseBytes = databaseSize === null || databaseSize === undefined ? null : Number(databaseSize);

  const t = await getTranslations("admin");
  const tGames = await getTranslations("games");
  const tHats = await getTranslations("games.hats");
  const number = new Intl.NumberFormat(locale);
  const n = (value: number) => number.format(value);

  const chartProps = {
    locale,
    summary: (values: { total: string; peak: string }) => t("overview.chartSummary", values),
    tableLabels: { show: t("overview.showTable"), day: t("overview.day"), value: t("overview.value") },
  };

  return (
    <>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
        <p className="max-w-2xl text-sm text-party-cream/60">{t("overview.hint")}</p>
        <div className="flex gap-1" role="group" aria-label={t("overview.window")}>
          {WINDOWS.map((w) => (
            <Link
              key={w}
              href={w === DEFAULT_WINDOW ? "/admin" : `/admin?days=${w}`}
              aria-current={w === days ? "true" : undefined}
              className={clsx(
                "font-display border px-3 py-1.5 text-xs uppercase tracking-widest",
                w === days
                  ? "border-party-red bg-party-red text-party-cream"
                  : "border-party-cream/20 text-party-cream/60 hover:border-party-cream/50 hover:text-party-cream",
              )}
            >
              {t("overview.days", { count: w })}
            </Link>
          ))}
        </div>
      </div>

      {error || !stats ? (
        <p className="mb-8 text-sm text-party-red">
          {t("overview.loadError")} {error?.message}
        </p>
      ) : (
        <>
          <div className="mb-8 grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat
              label={t("overview.tiles.citizens")}
              value={n(stats.totals.citizens)}
              hint={t("overview.tiles.citizensHint", { count: stats.totals.new_citizens })}
            />
            <Stat
              label={t("overview.tiles.active")}
              value={n(stats.totals.active_today)}
              hint={t("overview.tiles.activeHint", { week: stats.totals.active_week, window: stats.totals.active_window })}
            />
            <Stat
              label={t("overview.tiles.coins")}
              value={`${n(stats.totals.coins)}¤`}
              accent
              hint={t("overview.tiles.coinsHint", {
                net: `${net(stats) >= 0 ? "+" : "−"}${n(Math.abs(net(stats)))}`,
              })}
            />
            <Stat label={t("overview.tiles.games")} value={n(stats.totals.games)} hint={t("overview.tiles.inWindow")} />
            <Stat label={t("overview.tiles.rolls")} value={n(stats.totals.rolls)} hint={t("overview.tiles.inWindow")} />
            <Stat
              label={t("overview.tiles.crates")}
              value={n(stats.totals.crates_opened)}
              hint={t("overview.tiles.cratesHint", { waiting: stats.totals.crates_waiting, gifts: stats.totals.gifts_sent })}
            />
            <Stat
              label={t("overview.tiles.stickers")}
              value={n(stats.totals.stickers_stuck)}
              hint={t("overview.tiles.inWindow")}
            />
            <Stat
              label={t("overview.tiles.proposals")}
              value={n(stats.totals.proposals_pending)}
              hint={t("overview.tiles.proposalsHint")}
            />
          </div>

          <Panel title={t("overview.activity")} hint={t("overview.activityHint")}>
            <div className="grid gap-8 sm:grid-cols-2">
              <DailyBars
                title={t("overview.charts.active")}
                points={stats.daily.map((d) => ({ day: d.day, value: d.active }))}
                {...chartProps}
              />
              <DailyBars
                title={t("overview.charts.newCitizens")}
                points={stats.daily.map((d) => ({ day: d.day, value: d.new_citizens }))}
                {...chartProps}
              />
              <DailyBars
                title={t("overview.charts.games")}
                points={stats.daily.map((d) => ({ day: d.day, value: d.games }))}
                {...chartProps}
              />
              <DailyBars
                title={t("overview.charts.rolls")}
                points={stats.daily.map((d) => ({ day: d.day, value: d.rolls }))}
                {...chartProps}
              />
            </div>
          </Panel>

          <Panel title={t("overview.economy")} hint={t("overview.economyHint")}>
            <div className="mb-8 grid gap-8 sm:grid-cols-2">
              <DailyBars
                title={t("overview.charts.coinsIn")}
                points={stats.daily.map((d) => ({ day: d.day, value: d.coins_in }))}
                tone="gold"
                {...chartProps}
              />
              <DailyBars
                title={t("overview.charts.coinsOut")}
                points={stats.daily.map((d) => ({ day: d.day, value: d.coins_out }))}
                {...chartProps}
              />
            </div>
            {stats.coins_by_reason.length === 0 ? (
              <p className="text-sm text-party-cream/50">{t("overview.coins.empty")}</p>
            ) : (
              <DataTable
                head={[t("overview.coins.reason"), t("overview.coins.created"), t("overview.coins.destroyed"), t("overview.coins.movements")]}
                align={["left", "right", "right", "right"]}
                rows={stats.coins_by_reason.map((row) => [
                  t(`reasons.${row.reason}`),
                  row.created ? <span className="text-atzar-gold">+{n(row.created)}¤</span> : "—",
                  row.destroyed ? <span className="text-party-red">−{n(row.destroyed)}¤</span> : "—",
                  n(row.movements),
                ])}
              />
            )}
          </Panel>

          <div className="grid gap-x-8 lg:grid-cols-2">
            <Panel title={t("overview.games.title")}>
              {stats.games_by_kind.length === 0 ? (
                <p className="text-sm text-party-cream/50">{t("overview.games.empty")}</p>
              ) : (
                <DataTable
                  minWidth={360}
                  head={[t("overview.games.game"), t("overview.games.players"), t("overview.games.won"), t("overview.games.winRate")]}
                  align={["left", "right", "right", "right"]}
                  rows={stats.games_by_kind.map((row) => {
                    const finished = row.won + row.lost;
                    return [
                      isGameSlug(row.game) ? tGames(`${row.game}.name`) : row.game,
                      n(row.players),
                      `${n(row.won)} / ${n(finished)}`,
                      finished ? `${Math.round((row.won / finished) * 100)}%` : "—",
                    ];
                  })}
                />
              )}
            </Panel>

            <Panel title={t("overview.hats.title")} hint={t("overview.hats.hint")}>
              <DataTable
                minWidth={360}
                head={[t("overview.hats.rarity"), t("overview.hats.kinds"), t("overview.hats.owners"), t("overview.hats.copies")]}
                align={["left", "right", "right", "right"]}
                rows={stats.hats_by_rarity.map((row) => [
                  <span key={row.rarity} className={RARITIES[row.rarity as Rarity]?.text}>
                    {tHats(`rarities.${row.rarity}`)}
                  </span>,
                  n(row.kinds),
                  n(row.owners),
                  n(row.copies),
                ])}
              />
            </Panel>

            <Panel title={t("overview.mostActive")} hint={t("overview.mostActiveHint")}>
              <Ranking
                rows={stats.most_active.map((row) => [row.username, t("overview.activeDays", { count: row.days })])}
                empty={t("overview.nobody")}
              />
            </Panel>

            <Panel title={t("overview.richest")}>
              <Ranking
                rows={stats.richest.map((row) => [row.username, `${n(row.coins)}¤`])}
                empty={t("overview.nobody")}
              />
            </Panel>
          </div>
        </>
      )}

      <Panel title={t("supabaseUsage.title")}>
        <div className="grid gap-8 md:grid-cols-2">
          <div className="flex flex-col items-start gap-3">
            {storage ? (
              <>
                <UsageMeter
                  label={t("stickerStorage.title")}
                  bytes={storage.bytes}
                  quota={STORAGE_QUOTA_BYTES}
                  detail={t("stickerStorage.photos", { count: storage.photos })}
                  share={(values) => t("stickerStorage.quota", values)}
                  locale={locale}
                />
                {storage.unused_photos > 0 && (
                  <div className="flex flex-col items-start gap-2">
                    <p className="text-xs text-party-red">
                      {t("stickerStorage.unused", {
                        count: storage.unused_photos,
                        size: formatBytes(storage.unused_bytes, locale),
                      })}
                    </p>
                    <CleanUnusedPhotosButton />
                  </div>
                )}
                <LinkButton href="/stickers" variant="secondary" className="px-4 py-2 text-xs">
                  {t("stickerStorage.manage")}
                </LinkButton>
              </>
            ) : (
              <p className="text-sm text-party-cream/50">{t("stickerStorage.unavailable")}</p>
            )}
          </div>
          <div>
            {databaseBytes !== null ? (
              <UsageMeter
                label={t("supabaseUsage.database")}
                bytes={databaseBytes}
                quota={DATABASE_QUOTA_BYTES}
                share={(values) => t("supabaseUsage.databaseQuota", values)}
                locale={locale}
              />
            ) : (
              <p className="text-sm text-party-cream/50">{t("supabaseUsage.databaseUnavailable")}</p>
            )}
          </div>
        </div>
      </Panel>
    </>
  );
}

/** Coins created minus coins destroyed over the window. */
function net(stats: AdminStatistics) {
  return stats.coins_by_reason.reduce((sum, row) => sum + row.created - row.destroyed, 0);
}

function Ranking({ rows, empty }: { rows: [string, string][]; empty: string }) {
  if (rows.length === 0) return <p className="text-sm text-party-cream/50">{empty}</p>;
  return (
    <ol className="border-t border-party-cream/10">
      {rows.map(([name, value], i) => (
        <li key={name} className="flex items-center justify-between gap-4 border-b border-party-cream/10 py-2 text-sm">
          <span className="flex min-w-0 items-center gap-3 text-party-cream/80">
            <span className="w-5 text-xs text-party-cream/40">{i + 1}.</span>
            <span className="truncate">{name}</span>
          </span>
          <span className="font-display tabular-nums text-party-cream">{value}</span>
        </li>
      ))}
    </ol>
  );
}
