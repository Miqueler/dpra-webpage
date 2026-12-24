import "server-only";
import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import caMarket from "@/messages/ca/market.json";
import enMarket from "@/messages/en/market.json";
import esMarket from "@/messages/es/market.json";

/**
 * The market API for bots, /api/v1/... (guide/11-market-bots.md).
 *
 * A bot sends `Authorization: Bearer dpra_...` with a key its citizen made on
 * /games/market/bots. The server looks up the key's hash (migration 0036),
 * and then reads and trades with the service role, for the key's owner only.
 */

export type Bot = {
  keyId: string;
  userId: string;
  canTrade: boolean;
  admin: ReturnType<typeof createAdminClient>;
};

/** The error codes the API answers with, and their HTTP status. */
export const API_ERRORS = {
  unauthorized: 401,
  forbidden: 403,
  not_found: 404,
  bad_request: 400,
  rate_limited: 429,
  invalid_shares: 400,
  unknown_company: 404,
  insufficient_coins: 409,
  not_enough_shares: 409,
  too_large: 422,
  market_closed: 503,
  api_disabled: 503,
  failed: 500,
} as const;

export type ApiError = keyof typeof API_ERRORS;

const MESSAGES: Record<ApiError, string> = {
  unauthorized: "Send a valid API key: Authorization: Bearer dpra_...",
  forbidden: "This key can only read. Make a key with trading on to buy and sell.",
  not_found: "Nothing here.",
  bad_request: "The request is not valid.",
  rate_limited: "Too many requests: a key may make 60 a minute.",
  invalid_shares: "Shares must be a whole number of at least 1.",
  unknown_company: "No company has that symbol.",
  insufficient_coins: "Not enough coins for this purchase.",
  not_enough_shares: "Not enough shares to sell.",
  too_large: "One purchase can move a price by at most a factor of e: buy fewer shares.",
  market_closed: "The market is closed for trading. Prices still move.",
  api_disabled: "The API is closed right now. Try again later.",
  failed: "Something went wrong.",
};

export function apiError(code: ApiError, message = MESSAGES[code], headers?: HeadersInit) {
  return NextResponse.json({ error: code, message }, { status: API_ERRORS[code], headers });
}

/**
 * Lets Vercel's CDN answer repeat calls to a shared, non-personalized GET
 * (market, history, news, leaderboard) without invoking the function again.
 * `public` applies even though the request carried an Authorization header,
 * so once a key has populated the cache, the same URL answers without
 * checking a key at all until it expires — fine here, since none of this
 * data is more private than the website already makes it (guide/12).
 */
export function cached(response: NextResponse, seconds: number) {
  response.headers.set("Cache-Control", `public, s-maxage=${seconds}, stale-while-revalidate=${seconds * 4}`);
  return response;
}

export function hashKey(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

/** The bot behind a request, or the error to answer it with. */
export async function authenticate(request: NextRequest): Promise<Bot | NextResponse> {
  const header = request.headers.get("authorization") ?? "";
  const token = /^Bearer\s+(dpra_[0-9a-f]{64})\s*$/i.exec(header)?.[1];
  if (!token) return apiError("unauthorized");

  const admin = createAdminClient();
  const { data: apiOpen } = await admin.rpc("feature_enabled", { feature_name: "api" });
  if (apiOpen === false) return apiError("api_disabled");

  const { data, error } = await admin.rpc("api_key_use", { hash: hashKey(token) });
  if (error) return apiError("failed");
  const key = data?.[0];
  if (!key) return apiError("unauthorized");
  if (key.rate_limited) {
    const retryAfter = 60 - new Date().getUTCSeconds();
    return apiError("rate_limited", undefined, { "Retry-After": String(retryAfter) });
  }
  return { keyId: key.key_id, userId: key.user_id, canTrade: key.can_trade, admin };
}

/** Runs a handler for an authenticated bot; anything thrown answers 500. */
export async function withBot(request: NextRequest, handler: (bot: Bot) => Promise<Response>) {
  const bot = await authenticate(request);
  if (bot instanceof NextResponse) return bot;
  try {
    return await handler(bot);
  } catch {
    return apiError("failed");
  }
}

/** A whole-number query parameter between min and max, or the fallback. */
export function intParam(request: NextRequest, name: string, fallback: number, min: number, max: number) {
  const raw = request.nextUrl.searchParams.get(name);
  if (raw === null || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value)) return null;
  return Math.min(max, Math.max(min, value));
}

export const LANGUAGES = ["en", "es", "ca"] as const;
export type Language = (typeof LANGUAGES)[number];

const MARKET_MESSAGES: Record<Language, typeof enMarket> = { en: enMarket, es: esMarket, ca: caMarket };

/** The ?lang= of a request: en, es or ca, English by default. */
export function language(request: NextRequest): Language {
  const lang = request.nextUrl.searchParams.get("lang");
  return LANGUAGES.find((known) => known === lang) ?? "en";
}

export function companyName(symbol: string, lang: Language) {
  const companies = MARKET_MESSAGES[lang].companies as Record<string, { name: string } | undefined>;
  return companies[symbol]?.name ?? symbol;
}

/** A news item's headline, with the company's name in it. */
export function headline(kind: string, symbol: string | null, lang: Language) {
  const events = MARKET_MESSAGES[lang].events as Record<string, { headline: string } | undefined>;
  const text = events[kind]?.headline;
  if (!text) return null;
  return text.replaceAll("{company}", symbol ? companyName(symbol, lang) : "");
}

/** Postgres numerics come back as strings. */
export const num = (value: number | string | null | undefined) => (value === null || value === undefined ? null : Number(value));

/** Is the market open for trading? Reads still work while it is closed. */
export async function marketOpen(bot: Bot) {
  const { data } = await bot.admin.rpc("feature_enabled", { feature_name: "market" });
  return data !== false;
}
