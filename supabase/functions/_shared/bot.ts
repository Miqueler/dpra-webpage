import { createClient } from "npm:@supabase/supabase-js@2";
import enMarket from "../../../src/messages/en/market.json" with { type: "json" };
import esMarket from "../../../src/messages/es/market.json" with { type: "json" };
import caMarket from "../../../src/messages/ca/market.json" with { type: "json" };

/**
 * Deno port of src/lib/api/bot.ts, for the Edge Function draft of the bot
 * API (guide/12-reducing-vercel-usage.md). Deliberately kept close to the
 * Next.js version line for line, so the two are easy to keep in step: the
 * only differences are Web APIs (Request/Response, crypto.subtle) in place
 * of Next's NextRequest/NextResponse and node:crypto.
 */

export type Bot = {
  keyId: string;
  userId: string;
  canTrade: boolean;
  admin: ReturnType<typeof createClient>;
};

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
  failed: "Something went wrong.",
};

export function apiError(code: ApiError, message = MESSAGES[code], headers?: HeadersInit) {
  return Response.json({ error: code, message }, { status: API_ERRORS[code], headers });
}

/** Same as src/lib/api/bot.ts's cached(): lets a CDN in front of this function answer repeat calls without re-running it. */
export function cached(response: Response, seconds: number) {
  response.headers.set("Cache-Control", `public, s-maxage=${seconds}, stale-while-revalidate=${seconds * 4}`);
  return response;
}

/** Supabase Edge Functions get these as env vars automatically; no secrets to set. */
export function createAdminClient() {
  const url = Deno.env.get("SUPABASE_URL")!;
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  return createClient(url, key, { auth: { persistSession: false } });
}

export async function hashKey(token: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

/** The bot behind a request, or the error to answer it with. */
export async function authenticate(request: Request): Promise<Bot | Response> {
  const header = request.headers.get("authorization") ?? "";
  const token = /^Bearer\s+(dpra_[0-9a-f]{64})\s*$/i.exec(header)?.[1];
  if (!token) return apiError("unauthorized");

  const admin = createAdminClient();
  const { data, error } = await admin.rpc("api_key_use", { hash: await hashKey(token) });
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
export async function withBot(request: Request, handler: (bot: Bot) => Promise<Response>) {
  const bot = await authenticate(request);
  if (bot instanceof Response) return bot;
  try {
    return await handler(bot);
  } catch {
    return apiError("failed");
  }
}

/** A whole-number query parameter between min and max, or the fallback. */
export function intParam(url: URL, name: string, fallback: number, min: number, max: number) {
  const raw = url.searchParams.get(name);
  if (raw === null || raw.trim() === "") return fallback;
  const value = Number(raw);
  if (!Number.isInteger(value)) return null;
  return Math.min(max, Math.max(min, value));
}

export const LANGUAGES = ["en", "es", "ca"] as const;
export type Language = (typeof LANGUAGES)[number];

const MARKET_MESSAGES: Record<Language, typeof enMarket> = { en: enMarket, es: esMarket, ca: caMarket };

/** The ?lang= of a request: en, es or ca, English by default. */
export function language(url: URL): Language {
  const lang = url.searchParams.get("lang");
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
