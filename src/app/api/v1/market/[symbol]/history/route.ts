import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { apiError, cached, intParam, withBot } from "@/lib/api/bot";

/**
 * GET /api/v1/market/{symbol}/history?hours=24 — the company's prices over
 * the last 1 to 8784 hours (366 days), at most about 480 points, oldest first.
 * Prices are kept by the minute for two days, by the hour for thirty, and by
 * the day after that. Cached for 30s: history barely changes within that window.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ symbol: string }> }) {
  const { symbol: raw } = await params;
  const symbol = raw.trim().toUpperCase();
  const hours = intParam(request, "hours", 24, 1, 24 * 366);
  if (hours === null) return apiError("bad_request", "hours must be a whole number.");
  return withBot(request, async (bot) => {
    const { data: company } = await bot.admin.from("market_companies").select("symbol").eq("symbol", symbol).maybeSingle();
    if (!company) return apiError("unknown_company");
    await bot.admin.rpc("market_advance");
    const { data, error } = await bot.admin.rpc("market_history", { company: symbol, hours });
    if (error) return apiError("failed");
    return cached(
      NextResponse.json({
        symbol,
        hours,
        prices: (data ?? []).map((row) => ({ at: row.recorded_at, price: Number(row.price) })),
      }),
      30,
    );
  });
}
