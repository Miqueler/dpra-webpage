import { clsx } from "clsx";
import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { PosterCard } from "@/components/ui/PosterCard";
import type { BestRoll } from "@/types/database";

export type BestRollPeriod = "day" | "week" | "all";
export const BEST_ROLL_PERIODS: BestRollPeriod[] = ["day", "week", "all"];

/** What the best roll of a day and of a week wins when it ends (migration 0034). */
export const CHAMPION_PRIZES = { day: 100, week: 500 } as const;

/** The last day's or week's winner: who, and with what score. */
export type Champion = { username: string; score: number };

/**
 * The best ATZAR rolls of the day, the week and all time: who rolled, the
 * number rolled and its score. Each citizen appears once per list.
 */
export async function BestRolls({
  lists,
  username,
  champions = {},
}: {
  lists: Record<BestRollPeriod, BestRoll[]>;
  /** The citizen looking, to point out their own rows. */
  username: string;
  /** Yesterday's and last week's winners, if any. */
  champions?: Partial<Record<"day" | "week", Champion>>;
}) {
  const t = await getTranslations("atzar.dashboard.ranking");

  return (
    <PosterCard className="mb-6 border-atzar-gold/25 bg-atzar-black/60">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-2">
        <div>
          <p className="font-display text-xs uppercase tracking-[0.3em] text-atzar-red">
            {t("eyebrow")}
          </p>
          <h3 className="font-display text-xl uppercase tracking-wide text-atzar-gold-bright">
            {t("title")}
          </h3>
        </div>
        <Link
          href="/atzar/leaderboard"
          className="text-xs uppercase tracking-widest text-party-cream/50 underline underline-offset-4 hover:text-party-cream"
        >
          {t("full")}
        </Link>
      </div>

      <div className="grid gap-6 md:grid-cols-3">
        {BEST_ROLL_PERIODS.map((period) => {
          const rows = lists[period];
          return (
            <section key={period} aria-labelledby={`best-rolls-${period}`}>
              <h4
                id={`best-rolls-${period}`}
                className="mb-2 border-b border-atzar-gold/20 pb-2 text-xs uppercase tracking-widest text-party-cream/60"
              >
                {t(period)}
              </h4>
              {period !== "all" && (
                <div className="mb-2 text-xs">
                  <p className="font-display uppercase tracking-widest text-atzar-gold-bright">
                    {t(`prize.${period}`, { coins: CHAMPION_PRIZES[period] })}
                  </p>
                  {champions[period] && (
                    <p className="mt-1 text-party-cream/50">
                      {t(`prize.last.${period}`, {
                        name: champions[period].username,
                        score: champions[period].score,
                      })}
                    </p>
                  )}
                </div>
              )}
              {rows.length === 0 ? (
                <p className="text-sm text-party-cream/40">{t("empty")}</p>
              ) : (
                <ol className="flex flex-col">
                  {rows.map((row, i) => {
                    const mine = row.username === username;
                    return (
                      <li
                        key={row.username}
                        className={clsx(
                          "grid grid-cols-[1.25rem_1fr_auto] items-baseline gap-x-2 border-b border-atzar-gold/10 py-2 last:border-0",
                          i === 0 && "py-3",
                        )}
                      >
                        <span
                          className={clsx(
                            "font-display",
                            i === 0 ? "text-atzar-gold-bright" : "text-party-cream/40",
                          )}
                        >
                          {i + 1}
                        </span>
                        <span className="min-w-0">
                          <span
                            className={clsx(
                              "block truncate text-sm",
                              mine ? "text-atzar-gold-bright" : "text-party-cream",
                            )}
                          >
                            {row.username}
                            {mine && (
                              <span className="ml-1 text-xs text-party-cream/50">({t("you")})</span>
                            )}
                          </span>
                          {row.roll !== null && (
                            <span className="block text-xs tracking-widest text-party-cream/50">
                              <span className="sr-only">{t("roll")}: </span>
                              {row.roll}
                            </span>
                          )}
                        </span>
                        <span
                          className={clsx(
                            "font-display text-right",
                            i === 0 ? "text-lg text-atzar-gold-bright" : "text-atzar-gold",
                          )}
                        >
                          <span className="sr-only">{t("score")}: </span>
                          {row.score}
                        </span>
                      </li>
                    );
                  })}
                </ol>
              )}
            </section>
          );
        })}
      </div>
    </PosterCard>
  );
}
