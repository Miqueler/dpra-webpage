import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { apiError, intParam, withBot } from "@/lib/api/bot";

/**
 * GET /api/v1/trades?limit=50&before=123 — the citizen's own trades, newest
 * first, from the site and from bots alike. shares is negative for a sale;
 * coins is what was paid (positive) or received (negative), levy included;
 * price is the price after the trade.
 */
export async function GET(request: NextRequest) {
  const limit = intParam(request, "limit", 50, 1, 200);
  const before = intParam(request, "before", 0, 1, Number.MAX_SAFE_INTEGER);
  if (limit === null || before === null) return apiError("bad_request", "limit and before must be whole numbers.");
  return withBot(request, async (bot) => {
    let query = bot.admin
      .from("market_trades")
      .select("id, symbol, shares, coins, price, traded_at")
      .eq("user_id", bot.userId)
      .order("id", { ascending: false })
      .limit(limit);
    if (before) query = query.lt("id", before);
    const { data, error } = await query;
    if (error) return apiError("failed");
    return NextResponse.json({
      trades: (data ?? []).map((row) => ({
        id: row.id,
        symbol: row.symbol,
        side: row.shares > 0 ? "buy" : "sell",
        shares: row.shares,
        coins: row.coins,
        price: Number(row.price),
        at: row.traded_at,
      })),
    });
  });
}
