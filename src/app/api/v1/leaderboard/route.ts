import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { apiError, cached, intParam, withBot } from "@/lib/api/bot";

/**
 * GET /api/v1/leaderboard?limit=10 — the citizens who have made the most
 * from the market (up to 50): coins from sales, minus purchases, plus what
 * selling their shares would bring in now. Cached for 60s: ranking changes slowly.
 */
export async function GET(request: NextRequest) {
  const limit = intParam(request, "limit", 10, 1, 50);
  if (limit === null) return apiError("bad_request", "limit must be a whole number.");
  return withBot(request, async (bot) => {
    const { data, error } = await bot.admin.rpc("market_leaderboard", { how_many: limit });
    if (error) return apiError("failed");
    return cached(
      NextResponse.json({
        leaders: (data ?? []).map((row, index) => ({
          rank: index + 1,
          username: row.username,
          profit: row.profit,
          holdings: row.holdings,
          trades: row.trades,
        })),
      }),
      60,
    );
  });
}
