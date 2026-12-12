"use client";

import { useState, type ReactNode } from "react";
import { useLocale, useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";
import { change, sellQuote } from "@/lib/market/quote";
import { formatCoins, formatPrice, toQuote, type CompanyQuote } from "@/lib/market/format";
import { Change } from "./MarketParts";
import { PriceChart, type PricePoint, type Range } from "./PriceChart";
import { TradeForm } from "./TradeForm";
import { useMarketRefresh } from "./useMarketRefresh";

/** A company's price, chart and trade form, read again every minute. */
export function CompanyLive({
  initialQuote,
  initialHistory,
  coins,
  held,
  tradeClosed,
}: {
  initialQuote: CompanyQuote;
  initialHistory: PricePoint[];
  /** Null for a visitor who is not logged in. */
  coins: number | null;
  held: number;
  /** In place of the form: why the citizen cannot trade (logged out, closed). */
  tradeClosed?: ReactNode;
}) {
  const t = useTranslations("market");
  const locale = useLocale();
  const [quote, setQuote] = useState(initialQuote);
  const [history, setHistory] = useState(initialHistory);
  const [range, setRange] = useState<Range>(24);
  const [loading, setLoading] = useState(false);
  const symbol = quote.symbol;
  const name = t(`companies.${symbol}.name`);

  async function load(hours: Range, advance: boolean) {
    const supabase = createClient();
    if (advance) await supabase.rpc("market_advance");
    const [overview, prices] = await Promise.all([
      supabase.rpc("market_overview"),
      supabase.rpc("market_history", { company: symbol, hours }),
    ]);
    const row = overview.data?.find((r) => r.symbol === symbol);
    if (row) setQuote(toQuote(row));
    if (prices.data) setHistory(prices.data.map((p) => ({ at: p.recorded_at, price: Number(p.price) })));
  }

  useMarketRefresh(() => load(range, true));

  async function changeRange(hours: Range) {
    setRange(hours);
    setLoading(true);
    try {
      await load(hours, false);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <div>
        <dl className="mb-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Stat label={t("company.price")}>
            <span className="tabular-nums">{formatPrice(quote.price, locale)}¤</span>
          </Stat>
          <Stat label={t("company.day")}>
            <Change value={change(quote.dayAgo, quote.price)} />
          </Stat>
          <Stat label={t("company.week")}>
            <Change value={change(quote.weekAgo, quote.price)} />
          </Stat>
          <Stat label={t("company.held")}>
            {held > 0 ? (
              <span className="text-base">
                {t("company.heldValue", {
                  shares: held,
                  value: formatCoins(sellQuote(quote.price, quote.liquidity, held)?.coins ?? 0, locale),
                })}
              </span>
            ) : (
              <span className="text-party-cream/40">{t("company.none")}</span>
            )}
          </Stat>
        </dl>
        <PriceChart company={name} points={history} range={range} onRange={changeRange} loading={loading} />
      </div>
      <div>
        {tradeClosed ?? (
          <TradeForm
            symbol={symbol}
            company={name}
            price={quote.price}
            liquidity={quote.liquidity}
            coins={coins ?? 0}
            held={held}
            onTraded={() => void load(range, false)}
          />
        )}
      </div>
    </div>
  );
}

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border border-party-cream/15 bg-party-black-soft p-3">
      <dt className="text-[10px] uppercase tracking-widest text-party-cream/50">{label}</dt>
      <dd className="font-display mt-1 text-xl text-party-cream">{children}</dd>
    </div>
  );
}
