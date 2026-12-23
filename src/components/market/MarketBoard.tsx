"use client";

import { useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { change } from "@/lib/market/quote";
import { formatMarketTime, formatPrice, toQuote, type CompanyQuote } from "@/lib/market/format";
import { NEWS_LIMIT } from "./constants";
import { Change, MarketNewsList, Sparkline, type NewsItem } from "./MarketParts";
import { useMarketRefresh } from "./useMarketRefresh";

/** Every company and the latest news, read again every minute. */
export function MarketBoard({
  initialQuotes,
  initialNews,
  references,
  updatedAt,
}: {
  initialQuotes: CompanyQuote[];
  initialNews: NewsItem[];
  references: Record<string, string>;
  updatedAt: string;
}) {
  const t = useTranslations("market");
  const locale = useLocale();
  const [quotes, setQuotes] = useState(initialQuotes);
  const [news, setNews] = useState(initialNews);
  const [updated, setUpdated] = useState(updatedAt);
  const router = useRouter();

  const { refreshNow, refreshing } = useMarketRefresh(async () => {
    const supabase = createClient();
    await supabase.rpc("market_advance");
    const [overview, latest] = await Promise.all([
      supabase.rpc("market_overview"),
      supabase
        .from("market_news")
        .select("id, kind, symbol, shock, published_at")
        .order("published_at", { ascending: false })
        .order("id", { ascending: false })
        .limit(NEWS_LIMIT),
    ]);
    if (overview.data) setQuotes(overview.data.map(toQuote));
    if (latest.data) setNews(latest.data);
    setUpdated(new Date().toISOString());
  });

  return (
    <div className="grid gap-10 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <section aria-labelledby="board-title">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="board-title" className="font-display text-xl uppercase tracking-wide text-party-cream">
            {t("board.title")}
          </h2>
          <div className="flex items-center gap-3">
            <p className="text-xs text-party-cream/50" aria-live="polite">
              {t("updated", { time: formatMarketTime(updated, locale, false) })}
            </p>
            <button
              type="button"
              onClick={async () => {
                await refreshNow();
                // The portfolio and the leaderboard are drawn on the server.
                router.refresh();
              }}
              disabled={refreshing}
              className="flex items-center gap-1.5 border border-party-cream/25 px-2.5 py-1 text-xs uppercase tracking-widest text-party-cream/70 hover:border-atzar-gold hover:text-atzar-gold disabled:cursor-wait disabled:opacity-60"
            >
              <span aria-hidden className={refreshing ? "inline-block animate-spin" : "inline-block"}>
                ↻
              </span>
              {refreshing ? t("refreshing") : t("refresh")}
            </button>
          </div>
        </div>
        <div className="overflow-x-auto border border-party-cream/15 bg-party-black-soft">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-party-cream/15 text-left text-xs uppercase tracking-widest text-party-cream/50">
                <th scope="col" className="px-3 py-2 font-normal">{t("board.company")}</th>
                <th scope="col" className="hidden px-3 py-2 font-normal sm:table-cell">
                  <span className="sr-only">{t("board.trend")}</span>
                </th>
                <th scope="col" className="px-3 py-2 text-right font-normal">{t("board.price")}</th>
                <th scope="col" className="px-3 py-2 text-right font-normal">{t("board.day")}</th>
                <th scope="col" className="hidden px-3 py-2 text-right font-normal md:table-cell">{t("board.week")}</th>
              </tr>
            </thead>
            <tbody>
              {quotes.map((quote) => (
                <tr key={quote.symbol} className="border-b border-party-cream/5 last:border-0 hover:bg-party-cream/5">
                  <td className="px-3 py-2">
                    <Link href={`/games/market/${quote.symbol}`} className="group block">
                      <span className="font-display mr-2 tracking-widest text-party-cream group-hover:text-party-red">
                        {quote.symbol}
                      </span>
                      <span className="text-party-cream/70">{t(`companies.${quote.symbol}.name`)}</span>
                      <span className="block text-[10px] uppercase tracking-widest text-party-cream/40">
                        {t(`sectors.${quote.sector}`)}
                      </span>
                    </Link>
                  </td>
                  <td className="hidden px-3 py-2 sm:table-cell">
                    <Sparkline points={quote.spark} />
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-party-cream">{formatPrice(quote.price, locale)}¤</td>
                  <td className="px-3 py-2 text-right">
                    <Change value={change(quote.dayAgo, quote.price)} />
                  </td>
                  <td className="hidden px-3 py-2 text-right md:table-cell">
                    <Change value={change(quote.weekAgo, quote.price)} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="news-title">
        <h2 id="news-title" className="font-display mb-3 text-xl uppercase tracking-wide text-party-cream">
          {t("news.title")}
        </h2>
        {/*
          contain-layout, not just overflow-y-auto: without it, Chromium still
          counts this list's full unclipped height against the *document's*
          scrollHeight once there are enough news items, leaving a long blank
          gap below the footer even though the list itself renders and
          scrolls correctly in place.
        */}
        <div className="max-h-[42rem] overflow-y-auto contain-layout border border-party-cream/15 bg-party-black-soft px-4">
          <MarketNewsList items={news} references={references} emptyText={t("news.empty")} />
        </div>
      </section>
    </div>
  );
}
