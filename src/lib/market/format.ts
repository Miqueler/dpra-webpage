import type { MarketOverviewRow } from "@/types/database";

/** The site's clock: the Republic lives in Barcelona. */
export const MARKET_TIME_ZONE = "Europe/Madrid";

/** How often the open pages move the market and read it again. */
export const MARKET_REFRESH_MS = 60_000;

export function formatPrice(value: number, locale: string) {
  return new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value);
}

export function formatCoins(value: number, locale: string) {
  return new Intl.NumberFormat(locale, { maximumFractionDigits: 0 }).format(value);
}

/** A change as a fraction (0.052) to "+5.2%". */
export function formatPercent(value: number, locale: string, sign = true) {
  return new Intl.NumberFormat(locale, {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
    signDisplay: sign ? "exceptZero" : "auto",
  }).format(value);
}

export function formatMarketTime(iso: string, locale: string, withDay = true) {
  return new Date(iso).toLocaleString(locale, {
    timeZone: MARKET_TIME_ZONE,
    ...(withDay ? { day: "numeric", month: "short" } : {}),
    hour: "2-digit",
    minute: "2-digit",
  });
}

/** A company as the pages use it: Postgres sends numerics as strings. */
export type CompanyQuote = {
  symbol: string;
  sector: string;
  price: number;
  /** Shares that move the price by a factor of e: see lib/market/quote.ts. */
  liquidity: number;
  dayAgo: number | null;
  weekAgo: number | null;
  spark: number[];
};

export function toQuote(row: MarketOverviewRow): CompanyQuote {
  const num = (value: number | string | null) => (value === null ? null : Number(value));
  return {
    symbol: row.symbol,
    sector: row.sector,
    price: Number(row.price),
    liquidity: Number(row.liquidity),
    dayAgo: num(row.day_ago),
    weekAgo: num(row.week_ago),
    spark: (row.spark ?? []).map(Number),
  };
}
