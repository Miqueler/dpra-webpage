import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { apiError, withBot } from "@/lib/api/bot";
import { sellQuote } from "@/lib/market/quote";

/**
 * GET /api/v1/portfolio — the citizen's coins and shares. value is what
 * selling a holding at once would bring in now, levy included; worth is the
 * coins plus every holding's value.
 */
export async function GET(request: NextRequest) {
  return withBot(request, async (bot) => {
    await bot.admin.rpc("market_advance");
    const [{ data: profile }, { data: held }] = await Promise.all([
      bot.admin.from("profiles").select("coins").eq("id", bot.userId).single(),
      bot.admin.from("market_holdings").select("symbol, shares, cost").eq("user_id", bot.userId).order("symbol"),
    ]);
    if (!profile) return apiError("failed");
    const symbols = (held ?? []).map((row) => row.symbol);
    const { data: companies } = symbols.length
      ? await bot.admin.from("market_companies").select("symbol, price, depth, listing_price").in("symbol", symbols)
      : { data: [] };
    const bySymbol = new Map((companies ?? []).map((c) => [c.symbol, c]));

    const holdings = (held ?? []).map((row) => {
      const company = bySymbol.get(row.symbol);
      const price = Number(company?.price ?? 0);
      const liquidity = company ? company.depth / Number(company.listing_price) : 1;
      return {
        symbol: row.symbol,
        shares: row.shares,
        cost: Number(row.cost),
        price,
        value: company ? (sellQuote(price, liquidity, row.shares)?.coins ?? 0) : 0,
      };
    });
    return NextResponse.json({
      coins: profile.coins,
      holdings,
      worth: profile.coins + holdings.reduce((sum, h) => sum + h.value, 0),
    });
  });
}
