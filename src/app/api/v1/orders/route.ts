import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { apiError, withBot, type ApiError } from "@/lib/api/bot";

const TRADE_ERRORS: ApiError[] = ["invalid_shares", "unknown_company", "insufficient_coins", "not_enough_shares", "too_large"];

/**
 * POST /api/v1/orders  { "symbol": "TLSC", "side": "buy" | "sell", "shares": 10 }
 *
 * Buys or sells at once at the market price, like the trade form on the site:
 * the same prices, levy and limits. Needs a key with trading on. Answers what
 * was traded, the coins paid or received, the price after the trade and the
 * citizen's coins left.
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { symbol?: unknown; side?: unknown; shares?: unknown } | null;
  const symbol = typeof body?.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
  const side = body?.side;
  const shares = body?.shares;
  if (!symbol || (side !== "buy" && side !== "sell")) {
    return apiError("bad_request", 'Send JSON: { "symbol": "TLSC", "side": "buy" or "sell", "shares": 10 }.');
  }
  if (typeof shares !== "number" || !Number.isInteger(shares) || shares < 1) return apiError("invalid_shares");

  return withBot(request, async (bot) => {
    if (!bot.canTrade) return apiError("forbidden");

    const args = { target_user: bot.userId, company: symbol, shares };
    const result =
      side === "buy"
        ? await bot.admin.rpc("market_buy_for", args).then(({ data, error }) => ({
            error,
            coins: data?.[0]?.paid,
            price: data?.[0]?.price,
          }))
        : await bot.admin.rpc("market_sell_for", args).then(({ data, error }) => ({
            error,
            coins: data?.[0]?.received,
            price: data?.[0]?.price,
          }));

    if (result.error) {
      const text = result.error.message ?? "";
      if (text.includes("feature_disabled")) return apiError("market_closed");
      const code = TRADE_ERRORS.find((known) => text.includes(known));
      return apiError(code ?? "failed");
    }
    if (result.coins === undefined) return apiError("failed");

    const { data: profile } = await bot.admin.from("profiles").select("coins").eq("id", bot.userId).single();
    return NextResponse.json({
      symbol,
      side,
      shares,
      coins: result.coins,
      price: Number(result.price),
      balance: profile?.coins ?? null,
    });
  });
}
