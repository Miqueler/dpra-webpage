import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { apiError, cached, language, withBot } from "@/lib/api/bot";
import { companies } from "@/lib/api/market";

/** GET /api/v1/market/{symbol}?lang=en — one company. Cached for 20s, as /api/v1/market is. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  return withBot(request, async (bot) => {
    const company = (await companies(bot, language(request))).find((c) => c.symbol === symbol.trim().toUpperCase());
    return company ? cached(NextResponse.json(company), 20) : apiError("unknown_company");
  });
}
