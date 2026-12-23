import { getTranslations, setRequestLocale } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { SectionHeading } from "@/components/ui/PosterCard";
import { featureOpen } from "@/lib/features";
import { toQuote } from "@/lib/market/format";
import { NEWS_LIMIT } from "@/components/market/constants";
import { MarketBoard } from "@/components/market/MarketBoard";
import { MarketLeaderboard, Portfolio } from "@/components/market/Portfolio";
import { wornHats } from "@/lib/cosmetics/worn";
import { citizenAccount, eventReferences } from "./data";

export default async function MarketPage({ params }: { params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  setRequestLocale(locale);

  const t = await getTranslations("market");
  const tGames = await getTranslations("games.stickers");
  const supabase = await createClient();
  // Bring the market up to this minute first. Harmless if Cron just did.
  await supabase.rpc("market_advance");

  const [{ data: auth }, open, overview, news, references, leaders] = await Promise.all([
    getAuthUser(),
    featureOpen(supabase, "market"),
    supabase.rpc("market_overview"),
    supabase
      .from("market_news")
      .select("id, kind, symbol, shock, published_at")
      .order("published_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(NEWS_LIMIT),
    eventReferences(supabase),
    supabase.rpc("market_leaderboard", { how_many: 10 }),
  ]);
  const [account, hats] = await Promise.all([
    citizenAccount(supabase, auth.user?.id),
    // No ids, and so no hats, until 0029 has been run in its latest version.
    wornHats(supabase, (leaders.data ?? []).flatMap((row) => (row.user_id ? [row.user_id] : []))),
  ]);
  const quotes = (overview.data ?? []).map(toQuote);
  const quoteOf = new Map(quotes.map((quote) => [quote.symbol, quote]));

  return (
    <div className="mx-auto max-w-6xl px-4 py-16 sm:px-8">
      <Link
        href="/games"
        className="mb-6 inline-block text-xs uppercase tracking-widest text-party-cream/50 hover:text-party-cream"
      >
        ← {tGames("album.back")}
      </Link>
      <SectionHeading eyebrow={t("eyebrow")} title={t("title")} />
      <p className="mb-6 max-w-3xl text-party-cream/70">{t("intro")}</p>

      <details className="mb-8 max-w-3xl border border-party-cream/15 px-4 py-3 text-sm text-party-cream/70">
        <summary className="cursor-pointer text-xs uppercase tracking-widest text-party-cream">{t("rules.title")}</summary>
        <ul className="mt-3 list-disc space-y-2 pl-5">
          <li>{t("rules.drift")}</li>
          <li>{t("rules.impact")}</li>
          <li>{t("rules.bubbles")}</li>
          <li>{t("rules.levy")}</li>
        </ul>
      </details>
      <p className="-mt-4 mb-8 text-sm">
        <Link href="/games/market/bots" className="text-party-red underline underline-offset-4">
          {t("bots.link")}
        </Link>
      </p>

      {!open && (
        <p className="mb-6 max-w-3xl border border-party-red/60 px-4 py-3 text-sm text-party-red">{t("closed")}</p>
      )}
      <div className="mb-10">
        {account ? (
          <p className="font-display text-lg uppercase tracking-widest text-atzar-gold">
            {t("balance", { coins: account.coins })}
          </p>
        ) : (
          <p className="text-sm text-party-cream/70">
            {t("loggedOut")}{" "}
            <Link href="/login" className="text-party-red underline underline-offset-4">
              {t("login")}
            </Link>
          </p>
        )}
      </div>

      <MarketBoard
        initialQuotes={quotes}
        initialNews={news.data ?? []}
        references={references}
        updatedAt={new Date().toISOString()}
      />

      <div className="mt-12 grid gap-10 md:grid-cols-2">
        {account && (
          <section aria-labelledby="portfolio-title">
            <h2 id="portfolio-title" className="font-display mb-3 text-xl uppercase tracking-wide text-party-cream">
              {t("portfolio.title")}
            </h2>
            <Portfolio
              lines={account.holdings.map((holding) => ({
                ...holding,
                price: quoteOf.get(holding.symbol)?.price ?? 0,
                liquidity: quoteOf.get(holding.symbol)?.liquidity ?? 1,
              }))}
            />
          </section>
        )}
        <section aria-labelledby="leaders-title">
          <h2 id="leaders-title" className="font-display mb-1 text-xl uppercase tracking-wide text-party-cream">
            {t("leaderboard.title")}
          </h2>
          <p className="mb-3 text-xs text-party-cream/50">{t("leaderboard.hint")}</p>
          <MarketLeaderboard rows={leaders.data ?? []} hats={hats} />
        </section>
      </div>
    </div>
  );
}
