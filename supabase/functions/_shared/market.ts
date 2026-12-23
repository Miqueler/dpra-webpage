import { tradeLimit } from "../../../src/lib/market/quote.ts";
import { companyName, num, type Bot, type Language } from "./bot.ts";

/** Deno port of src/lib/api/market.ts. Row shape matches market_overview's columns. */
export function apiCompany(
  row: { symbol: string; sector: string; price: number | string; liquidity: number | string; day_ago: number | string | null; week_ago: number | string | null },
  lang: Language,
) {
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
