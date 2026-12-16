import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { apiError, language, withBot } from "@/lib/api/bot";
import { companies } from "@/lib/api/market";

/** GET /api/v1/market/{symbol}?lang=en — one company. */
export async function GET(request: NextRequest, { params }: { params: Promise<{ symbol: string }> }) {
  const { symbol } = await params;
  return withBot(request, async (bot) => {
    const company = (await companies(bot, language(request))).find((c) => c.symbol === symbol.trim().toUpperCase());
    return company ? NextResponse.json(company) : apiError("unknown_company");
  });
}
