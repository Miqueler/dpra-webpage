import type { WornHat } from "@/lib/cosmetics/hats";
import { notFound } from "next/navigation";
import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { computeStreak } from "@/lib/atzar/streak";
import { gameDay, puzzleNumber } from "@/lib/games/day";
import { isGameSlug } from "@/lib/games/registry";
import { replay } from "@/lib/games/server";
import { PosterCard } from "@/components/ui/PosterCard";
import { GameScreen } from "@/components/games/GameScreen";
import { outcomeLabel } from "@/components/games/outcome";
import { Avatar } from "@/components/cosmetics/Avatar";
import { wornHats } from "@/lib/cosmetics/worn";
import type { DailyGameResult } from "@/types/database";
import { featureOpen } from "@/lib/features";

/** How far back a streak is counted. */
const STREAK_DAYS = 400;

export default async function GamePage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string; slug: string }>;
  searchParams: Promise<{ lang?: string | string[]; mode?: string | string[] }>;
}) {
  const { locale, slug } = await params;
  const query = await searchParams;
  if (!isGameSlug(slug)) notFound();
  setRequestLocale(locale);

  const t = await getTranslations(`games.${slug}`);
  const tg = await getTranslations("games");
  const tLanguages = await getTranslations("common.language");
  const supabase = await createClient();
  const [{ data: auth }, open] = await Promise.all([getAuthUser(), featureOpen(supabase, slug)]);

  const day = gameDay();
  const number = puzzleNumber(day);
  let daily = null;
  // Newspeak is played in any language, each with its own word and results;
  // it starts in the page's.
  const newspeak = slug === "newspeak";
  const gameLocale: Locale =
    (newspeak && routing.locales.find((l) => l === query.lang)) || (locale as Locale);
  let results: DailyGameResult[] = [];
  let hats = new Map<string, WornHat>();
  let streak = 0;

  if (auth.user) {
    let today = supabase
      .from("game_sessions")
      .select("*")
      .eq("user_id", auth.user.id)
      .eq("game", slug)
      .eq("day", day);
    let won = supabase
      .from("game_sessions")
      .select("day")
      .eq("user_id", auth.user.id)
      .eq("game", slug)
      .eq("status", "won");
    if (newspeak) {
      today = today.eq("locale", gameLocale);
      won = won.eq("locale", gameLocale);
    }
    const [{ data: row }, { data: resultRows }, { data: wins }] = await Promise.all([
      today.maybeSingle(),
      supabase.rpc("daily_game_results", {
        game_slug: slug,
        game_day: day,
        game_locale: newspeak ? gameLocale : null,
      }),
      won.order("day", { ascending: false }).limit(STREAK_DAYS),
    ]);
    daily = replay(slug, { kind: "daily", day }, row?.locale ?? gameLocale, row?.moves ?? []);
    results = resultRows ?? [];
    hats = await wornHats(supabase, results.map((result) => result.user_id));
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

      {!open ? (
        <PosterCard className="mb-10 border-party-red/60 text-center">
          <p className="font-display mb-2 text-xl uppercase tracking-widest text-party-red">{tg("closed.title")}</p>
          <p className="text-sm text-party-cream/70">{tg("closed.body")}</p>
        </PosterCard>
      ) : (
      <PosterCard className="mb-10">
        <GameScreen
          key={gameLocale}
          slug={slug}
          title={t("name")}
          number={number}
          daily={daily}
          language={newspeak ? gameLocale : undefined}
          initialMode={query.mode === "practice" ? "practice" : undefined}
        />
      </PosterCard>
      )}

      {auth.user && (
        <section>
          <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="font-display text-xl uppercase tracking-wide text-party-cream">
              {newspeak
                ? tg("newspeak.results", { number, language: tLanguages(gameLocale) })
                : tg("screen.results", { number })}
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
                  key={result.user_id}
                  className="flex items-center justify-between gap-4 border-b border-party-cream/10 py-2 text-sm"
                >
                  <span className="flex min-w-0 items-center gap-3 text-party-cream/80">
                    <span className="w-6 shrink-0 text-xs text-party-cream/40">{i + 1}.</span>
                    <Avatar
                      src={result.avatar_url}
                      username={result.username}
                      hat={hats.get(result.user_id)}
                      size={28}
                      className="mt-3"
                    />
                    <span className="min-w-0 truncate">{result.username}</span>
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
