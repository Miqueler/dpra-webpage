import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { language, marketOpen, withBot } from "@/lib/api/bot";
import { companies } from "@/lib/api/market";

/** GET /api/v1/market?lang=en — every company and its price, and whether trading is open. */
export async function GET(request: NextRequest) {
  return withBot(request, async (bot) => {
    const [list, open] = await Promise.all([companies(bot, language(request)), marketOpen(bot)]);
    return NextResponse.json({ open, at: new Date().toISOString(), companies: list });
  });
}
