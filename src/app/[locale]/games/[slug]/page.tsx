import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import type { Locale } from "@/i18n/routing";
import { createClient } from "@/lib/supabase/server";
import { computeStreak } from "@/lib/atzar/streak";
import { gameDay, puzzleNumber } from "@/lib/games/day";
import { isGameSlug } from "@/lib/games/registry";
import { replay } from "@/lib/games/server";
import { PosterCard } from "@/components/ui/PosterCard";
import { GameScreen } from "@/components/games/GameScreen";
import { outcomeLabel } from "@/components/games/outcome";

/** How far back a streak is counted. */
const STREAK_DAYS = 400;

export default async function GamePage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  if (!isGameSlug(slug)) notFound();
  setRequestLocale(locale);

  const t = await getTranslations(`games.${slug}`);
  const tg = await getTranslations("games");
  const tLanguages = await getTranslations("common.language");
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();

  const day = gameDay();
  const number = puzzleNumber(day);
  let daily = null;
  let gameLocale: Locale = locale as Locale;
  let results: { username: string; status: "won" | "lost"; score: number | null }[] = [];
  let streak = 0;

  if (auth.user) {
    const [{ data: row }, { data: resultRows }, { data: wins }] = await Promise.all([
      supabase
        .from("game_sessions")
        .select("*")
        .eq("user_id", auth.user.id)
        .eq("game", slug)
        .eq("day", day)
        .maybeSingle(),
      supabase.rpc("daily_game_results", { game_slug: slug, game_day: day }),
      supabase
        .from("game_sessions")
        .select("day")
        .eq("user_id", auth.user.id)
        .eq("game", slug)
        .eq("status", "won")
        .order("day", { ascending: false })
        .limit(STREAK_DAYS),
    ]);
    gameLocale = row?.locale ?? gameLocale;
    daily = replay(slug, { kind: "daily", day }, gameLocale, row?.moves ?? []);
    results = resultRows ?? [];
    streak = computeStreak((wins ?? []).map((w) => w.day), day);
  }

  const rules = t.raw("rules") as string[];

  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-8">
      <Link
        href="/games"
        className="mb-6 inline-block text-xs uppercase tracking-widest text-party-cream/50 hover:text-party-cream"
      >
        ← {tg("hub.back")}
      </Link>
      <p className="font-display mb-2 text-xs uppercase tracking-[0.3em] text-party-red">
        {t("tagline")}
      </p>
      <h2 className="font-display mb-4 text-4xl uppercase tracking-wide text-party-cream">
        {t("name")}
      </h2>

      <details className="mb-8 border border-party-cream/15 px-4 py-3 text-sm text-party-cream/80">
        <summary className="cursor-pointer text-xs uppercase tracking-widest text-party-cream/60">
          {tg("screen.rules")}
        </summary>
        <ul className="mt-3 space-y-2">
          {rules.map((rule, i) => (
            <li key={i} className="flex gap-3">
              <span className="font-display text-party-red">—</span>
              <span>{rule}</span>
            </li>
          ))}
        </ul>
      </details>

      {slug === "newspeak" && gameLocale !== locale && (
        <p className="mb-4 text-xs text-atzar-gold">
          {tg("newspeak.lockedLanguage", { language: tLanguages(gameLocale) })}
        </p>
      )}

      <PosterCard className="mb-10">
        <GameScreen slug={slug} title={t("name")} number={number} daily={daily} />
      </PosterCard>

      {auth.user && (
        <section>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-xl uppercase tracking-wide text-party-cream">
              {tg("screen.results", { number })}
            </h3>
            {streak > 0 && (
              <p className="text-xs uppercase tracking-widest text-atzar-gold">
                {tg("screen.streak", { count: streak })}
              </p>
            )}
          </div>
          {results.length === 0 ? (
            <p className="text-sm text-party-cream/50">{tg("screen.noResults")}</p>
          ) : (
            <ol className="border-t border-party-cream/10">
              {results.map((result, i) => (
                <li
                  key={`${result.username}-${i}`}
                  className="flex items-baseline justify-between gap-4 border-b border-party-cream/10 py-2 text-sm"
                >
                  <span className="min-w-0 truncate text-party-cream/80">
                    <span className="mr-3 text-xs text-party-cream/40">{i + 1}.</span>
                    {result.username}
                  </span>
                  <span
                    className={
                      result.status === "won"
                        ? "font-display text-party-cream"
                        : "font-display text-party-cream/40"
                    }
                  >
                    {outcomeLabel(slug, result.status, result.score)}
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      )}
    </div>
  );
}
