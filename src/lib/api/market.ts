import "server-only";
import { tradeLimit } from "@/lib/market/quote";
import type { MarketOverviewRow } from "@/types/database";
import { companyName, num, type Bot, type Language } from "./bot";

/** A company as the API shows it. */
export function apiCompany(row: MarketOverviewRow, lang: Language) {
  const liquidity = Number(row.liquidity);
  return {
    symbol: row.symbol,
    name: companyName(row.symbol, lang),
    sector: row.sector,
    price: Number(row.price),
    liquidity,
    max_buy: tradeLimit(liquidity),
    day_ago: num(row.day_ago),
    week_ago: num(row.week_ago),
  };
}

export type ApiCompany = ReturnType<typeof apiCompany>;

/** Every company, the market first brought up to this minute. */
export async function companies(bot: Bot, lang: Language) {
  await bot.admin.rpc("market_advance");
  const { data, error } = await bot.admin.rpc("market_overview");
  if (error) throw error;
  return (data ?? []).map((row) => apiCompany(row, lang));
}
