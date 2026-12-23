import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { apiError, cached, headline, intParam, language, withBot } from "@/lib/api/bot";

/**
 * GET /api/v1/news?symbol=TLSC&limit=20&before=123&lang=en — the latest news,
 * newest first. symbol keeps one company's news (and none about the whole
 * market); before pages back, from the id of the last item seen. shock is the
 * immediate move of the price, in percent. Cached for 20s, same as /market.
 */
export async function GET(request: NextRequest) {
  const limit = intParam(request, "limit", 20, 1, 100);
  const before = intParam(request, "before", 0, 1, Number.MAX_SAFE_INTEGER);
  if (limit === null || before === null) return apiError("bad_request", "limit and before must be whole numbers.");
  const symbol = request.nextUrl.searchParams.get("symbol")?.trim().toUpperCase() || null;
  const lang = language(request);

  return withBot(request, async (bot) => {
    await bot.admin.rpc("market_advance");
    let query = bot.admin
      .from("market_news")
      .select("id, kind, symbol, shock, published_at")
      .order("id", { ascending: false })
      .limit(limit);
    if (symbol) query = query.eq("symbol", symbol);
    if (before) query = query.lt("id", before);
    const { data, error } = await query;
    if (error) return apiError("failed");
    return cached(
      NextResponse.json({
        news: (data ?? []).map((row) => ({
          id: row.id,
          kind: row.kind,
          symbol: row.symbol,
          headline: headline(row.kind, row.symbol, lang),
          shock: Number(row.shock),
          at: row.published_at,
        })),
      }),
      20,
    );
  });
}
