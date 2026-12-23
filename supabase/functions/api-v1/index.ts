import { apiError, cached, headline, intParam, language, marketOpen, withBot, type ApiError, type Bot } from "../_shared/bot.ts";
import { companies } from "../_shared/market.ts";
import { sellQuote } from "../../../src/lib/market/quote.ts";

/**
 * Draft migration of the bot API off Vercel: this is the same
 * src/app/api/v1/*\/route.ts logic, ported to a Supabase Edge Function so
 * bot traffic stops costing Vercel Active CPU hours (guide/12-reducing-
 * vercel-usage.md explains why, and how to cut over).
 *
 * Deploy with: supabase functions deploy api-v1 --no-verify-jwt
 * (bots send their own dpra_... key, not a Supabase auth JWT, so Supabase's
 * own JWT check must be off for this function.)
 *
 * Routing is done by hand below because one Edge Function serves one URL
 * (https://<project-ref>.functions.supabase.co/api-v1/...); Deno has no
 * built-in router and pulling one in isn't worth it for nine routes.
 */

const TRADE_ERRORS: ApiError[] = ["invalid_shares", "unknown_company", "insufficient_coins", "not_enough_shares", "too_large"];

Deno.serve(async (req) => {
  const url = new URL(req.url);
  const segments = url.pathname.replace(/^\/api-v1\/?/, "").split("/").filter(Boolean);

  try {
    if (segments.length === 1 && segments[0] === "me" && req.method === "GET") return await me(req);
    if (segments.length === 1 && segments[0] === "market" && req.method === "GET") return await marketList(req, url);
    if (segments.length === 2 && segments[0] === "market" && req.method === "GET") return await marketOne(req, url, segments[1]);
    if (segments.length === 3 && segments[0] === "market" && segments[2] === "history" && req.method === "GET") {
      return await marketHistory(req, url, segments[1]);
    }
    if (segments.length === 1 && segments[0] === "news" && req.method === "GET") return await news(req, url);
    if (segments.length === 1 && segments[0] === "portfolio" && req.method === "GET") return await portfolio(req);
    if (segments.length === 1 && segments[0] === "trades" && req.method === "GET") return await trades(req, url);
    if (segments.length === 1 && segments[0] === "orders" && req.method === "POST") return await orders(req);
    if (segments.length === 1 && segments[0] === "leaderboard" && req.method === "GET") return await leaderboard(req, url);
  } catch {
    return apiError("failed");
  }
  return apiError("not_found", "Nothing here.");
});

/** GET /me — the key's citizen, their coins, and what the key may do. */
function me(req: Request) {
  return withBot(req, async (bot) => {
    const [{ data: profile }, { data: key }] = await Promise.all([
      bot.admin.from("profiles").select("username, coins").eq("id", bot.userId).single(),
      bot.admin.from("api_keys").select("name, prefix, can_trade").eq("id", bot.keyId).single(),
    ]);
    if (!profile || !key) return apiError("failed");
    return Response.json({
      username: profile.username,
      coins: profile.coins,
      key: { name: key.name, prefix: key.prefix, can_trade: key.can_trade },
    });
  });
}

/** GET /market?lang=en — every company and its price, and whether trading is open. Cached 20s. */
function marketList(req: Request, url: URL) {
  return withBot(req, async (bot) => {
    const lang = language(url);
    const [list, open] = await Promise.all([companies(bot, lang), marketOpen(bot)]);
    return cached(Response.json({ open, at: new Date().toISOString(), companies: list }), 20);
  });
}

/** GET /market/{symbol}?lang=en — one company. Cached 20s. */
function marketOne(req: Request, url: URL, rawSymbol: string) {
  const symbol = rawSymbol.trim().toUpperCase();
  return withBot(req, async (bot) => {
    const company = (await companies(bot, language(url))).find((c) => c.symbol === symbol);
    return company ? cached(Response.json(company), 20) : apiError("unknown_company");
  });
}

/** GET /market/{symbol}/history?hours=24 — oldest-first prices, up to ~480 points. Cached 30s. */
function marketHistory(req: Request, url: URL, rawSymbol: string) {
  const symbol = rawSymbol.trim().toUpperCase();
  const hours = intParam(url, "hours", 24, 1, 24 * 366);
  if (hours === null) return apiError("bad_request", "hours must be a whole number.");
  return withBot(req, async (bot) => {
    const { data: company } = await bot.admin.from("market_companies").select("symbol").eq("symbol", symbol).maybeSingle();
    if (!company) return apiError("unknown_company");
    await bot.admin.rpc("market_advance");
    const { data, error } = await bot.admin.rpc("market_history", { company: symbol, hours });
    if (error) return apiError("failed");
    return cached(
      Response.json({
        symbol,
        hours,
        prices: (data ?? []).map((row: { recorded_at: string; price: number | string }) => ({ at: row.recorded_at, price: Number(row.price) })),
      }),
      30,
    );
  });
}

/** GET /news?symbol=&limit=20&before=&lang=en — newest first. Cached 20s. */
function news(req: Request, url: URL) {
  const limit = intParam(url, "limit", 20, 1, 100);
  const before = intParam(url, "before", 0, 1, Number.MAX_SAFE_INTEGER);
  if (limit === null || before === null) return apiError("bad_request", "limit and before must be whole numbers.");
  const symbol = url.searchParams.get("symbol")?.trim().toUpperCase() || null;
  const lang = language(url);

  return withBot(req, async (bot) => {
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
      Response.json({
        news: (data ?? []).map((row: { id: number; kind: string; symbol: string | null; shock: number | string; published_at: string }) => ({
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

/** GET /portfolio — the citizen's own coins and shares. Never cached: it's per-citizen. */
function portfolio(req: Request) {
  return withBot(req, async (bot) => {
    await bot.admin.rpc("market_advance");
    const [{ data: profile }, { data: held }] = await Promise.all([
      bot.admin.from("profiles").select("coins").eq("id", bot.userId).single(),
      bot.admin.from("market_holdings").select("symbol, shares, cost").eq("user_id", bot.userId).order("symbol"),
    ]);
    if (!profile) return apiError("failed");
    const symbols = (held ?? []).map((row) => row.symbol);
    const { data: companyRows } = symbols.length
      ? await bot.admin.from("market_companies").select("symbol, price, depth, listing_price").in("symbol", symbols)
      : { data: [] as { symbol: string; price: number | string; depth: number | string; listing_price: number | string }[] };
    const bySymbol = new Map((companyRows ?? []).map((c) => [c.symbol, c]));

    const holdings = (held ?? []).map((row) => {
      const company = bySymbol.get(row.symbol);
      const price = Number(company?.price ?? 0);
      const liquidity = company ? Number(company.depth) / Number(company.listing_price) : 1;
      return {
        symbol: row.symbol,
        shares: row.shares,
        cost: Number(row.cost),
        price,
        value: company ? (sellQuote(price, liquidity, row.shares)?.coins ?? 0) : 0,
      };
    });
    return Response.json({
      coins: profile.coins,
      holdings,
      worth: profile.coins + holdings.reduce((sum, h) => sum + h.value, 0),
    });
  });
}

/** GET /trades?limit=50&before= — the citizen's own trades, newest first. Never cached: per-citizen. */
function trades(req: Request, url: URL) {
  const limit = intParam(url, "limit", 50, 1, 200);
  const before = intParam(url, "before", 0, 1, Number.MAX_SAFE_INTEGER);
  if (limit === null || before === null) return apiError("bad_request", "limit and before must be whole numbers.");
  return withBot(req, async (bot) => {
    let query = bot.admin
      .from("market_trades")
      .select("id, symbol, shares, coins, price, traded_at")
      .eq("user_id", bot.userId)
      .order("id", { ascending: false })
      .limit(limit);
    if (before) query = query.lt("id", before);
    const { data, error } = await query;
    if (error) return apiError("failed");
    return Response.json({
      trades: (data ?? []).map((row: { id: number; symbol: string; shares: number; coins: number; price: number | string; traded_at: string }) => ({
        id: row.id,
        symbol: row.symbol,
        side: row.shares > 0 ? "buy" : "sell",
        shares: row.shares,
        coins: row.coins,
        price: Number(row.price),
        at: row.traded_at,
      })),
    });
  });
}

/** POST /orders { symbol, side, shares } — buys or sells at once, at the market price. */
async function orders(req: Request) {
  const body = (await req.json().catch(() => null)) as { symbol?: unknown; side?: unknown; shares?: unknown } | null;
  const symbol = typeof body?.symbol === "string" ? body.symbol.trim().toUpperCase() : "";
  const side = body?.side;
  const shares = body?.shares;
  if (!symbol || (side !== "buy" && side !== "sell")) {
    return apiError("bad_request", 'Send JSON: { "symbol": "TLSC", "side": "buy" or "sell", "shares": 10 }.');
  }
  if (typeof shares !== "number" || !Number.isInteger(shares) || shares < 1) return apiError("invalid_shares");

  return withBot(req, async (bot: Bot) => {
    if (!bot.canTrade) return apiError("forbidden");

    const args = { target_user: bot.userId, company: symbol, shares };
    const result =
      side === "buy"
        ? await bot.admin.rpc("market_buy_for", args).then(({ data, error }) => ({ error, coins: data?.[0]?.paid, price: data?.[0]?.price }))
        : await bot.admin.rpc("market_sell_for", args).then(({ data, error }) => ({ error, coins: data?.[0]?.received, price: data?.[0]?.price }));

    if (result.error) {
      const text = result.error.message ?? "";
      if (text.includes("feature_disabled")) return apiError("market_closed");
      const code = TRADE_ERRORS.find((known) => text.includes(known));
      return apiError(code ?? "failed");
    }
    if (result.coins === undefined) return apiError("failed");

    const { data: profile } = await bot.admin.from("profiles").select("coins").eq("id", bot.userId).single();
    return Response.json({
      symbol,
      side,
      shares,
      coins: result.coins,
      price: Number(result.price),
      balance: profile?.coins ?? null,
    });
  });
}

/** GET /leaderboard?limit=10 — the citizens who have made the most from the market. Cached 60s. */
function leaderboard(req: Request, url: URL) {
  const limit = intParam(url, "limit", 10, 1, 50);
  if (limit === null) return apiError("bad_request", "limit must be a whole number.");
  return withBot(req, async (bot) => {
    const { data, error } = await bot.admin.rpc("market_leaderboard", { how_many: limit });
    if (error) return apiError("failed");
    return cached(
      Response.json({
        leaders: (data ?? []).map((row: { username: string; profit: number; holdings: number; trades: number }, index: number) => ({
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
