import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { cached, language, marketOpen, withBot } from "@/lib/api/bot";
import { companies } from "@/lib/api/market";

/**
 * GET /api/v1/market?lang=en — every company and its price, and whether
 * trading is open. Cached for 20s at the edge (guide/12-reducing-vercel-usage.md):
 * prices only move once a minute anyway, so this barely costs freshness.
 */
export async function GET(request: NextRequest) {
  return withBot(request, async (bot) => {
    const [list, open] = await Promise.all([companies(bot, language(request)), marketOpen(bot)]);
    return cached(NextResponse.json({ open, at: new Date().toISOString(), companies: list }), 20);
  });
}
