import { createHash } from "node:crypto";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { GET as me } from "@/app/api/v1/me/route";
import { GET as market } from "@/app/api/v1/market/route";
import { GET as company } from "@/app/api/v1/market/[symbol]/route";
import { GET as history } from "@/app/api/v1/market/[symbol]/history/route";
import { GET as news } from "@/app/api/v1/news/route";
import { GET as portfolio } from "@/app/api/v1/portfolio/route";
import { GET as trades } from "@/app/api/v1/trades/route";
import { POST as order } from "@/app/api/v1/orders/route";
import { GET as leaderboard } from "@/app/api/v1/leaderboard/route";
import { sellQuote } from "@/lib/market/quote";
import { createAdminClient } from "@/lib/supabase/admin";
import { fakeQuery, fakeSupabase, routeTables, type FakeSupabase } from "./helpers/supabase";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

const TOKEN = `dpra_${"ab".repeat(32)}`;
const KEY = { key_id: "k1", user_id: "u1", can_trade: true, rate_limited: false };
const OVERVIEW = [
  { symbol: "TLSC", sector: "tech", price: "120.5000", liquidity: "500.0", day_ago: "110", week_ago: null, spark: [] },
  { symbol: "PLTY", sector: "food", price: "30.0000", liquidity: "1666.6", day_ago: "30", week_ago: "29", spark: [] },
];

let admin: FakeSupabase;
let rpcs: Record<string, { data?: unknown; error?: { message: string } | null }>;

beforeEach(() => {
  admin = fakeSupabase();
  rpcs = { api_key_use: { data: [KEY] }, market_overview: { data: OVERVIEW }, feature_enabled: { data: true } };
  admin.rpc.mockImplementation((async (name: string) => ({ data: null, error: null, ...rpcs[name] })) as never);
  vi.mocked(createAdminClient).mockReturnValue(admin as never);
});

function get(path: string, token: string | null = TOKEN) {
  return new NextRequest(`https://dpra.example.com/api/v1${path}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
}

function post(body: unknown, token = TOKEN) {
  return new NextRequest("https://dpra.example.com/api/v1/orders", {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

const params = (symbol: string) => ({ params: Promise.resolve({ symbol }) });

describe("API keys", () => {
  it("looks a key up by its hash only", async () => {
    expect((await market(get("/market"))).status).toBe(200);
    expect(admin.rpc).toHaveBeenCalledWith("api_key_use", {
      hash: createHash("sha256").update(TOKEN).digest("hex"),
    });
  });

  it.each([
    ["no key", null],
    ["a malformed key", "hunter2"],
  ])("refuses %s without asking the database", async (_case, token) => {
    const response = await market(get("/market", token));
    expect(response.status).toBe(401);
    expect((await response.json()).error).toBe("unauthorized");
    expect(admin.rpc).not.toHaveBeenCalled();
  });

  it("refuses an unknown key", async () => {
    rpcs.api_key_use = { data: [] };
    expect((await market(get("/market"))).status).toBe(401);
  });

  it("refuses every bot while the API switch is closed, without checking the key", async () => {
    rpcs.feature_enabled = { data: false };
    const response = await market(get("/market"));
    expect(response.status).toBe(503);
    expect((await response.json()).error).toBe("api_disabled");
    expect(admin.rpc).not.toHaveBeenCalledWith("api_key_use", expect.anything());
  });

  it("says when to come back after 60 requests in a minute", async () => {
    rpcs.api_key_use = { data: [{ ...KEY, rate_limited: true }] };
    const response = await market(get("/market"));
    expect(response.status).toBe(429);
    expect(Number(response.headers.get("retry-after"))).toBeGreaterThan(0);
    expect(admin.rpc).not.toHaveBeenCalledWith("market_overview");
  });
});

describe("reading the market", () => {
  it("lists the companies with their names, numbers as numbers, and whether trading is open", async () => {
    const body = await (await market(get("/market?lang=es"))).json();
    expect(admin.rpc).toHaveBeenCalledWith("market_advance");
    expect(body.open).toBe(true);
    expect(body.companies[0]).toEqual({
      symbol: "TLSC",
      name: "Industrias Telepantalla",
      sector: "tech",
      price: 120.5,
      liquidity: 500,
      max_buy: 500,
      day_ago: 110,
      week_ago: null,
    });
  });

  it("finds one company, in any case, or says there is none", async () => {
    const body = await (await company(get("/market/tlsc"), params("tlsc"))).json();
    expect(body.name).toBe("Telescreen Industries");
    const missing = await company(get("/market/NOPE"), params("NOPE"));
    expect(missing.status).toBe(404);
    expect((await missing.json()).error).toBe("unknown_company");
  });

  it("gives a company's price history", async () => {
    routeTables(admin, { market_companies: fakeQuery({ data: { symbol: "TLSC" } }) });
    rpcs.market_history = { data: [{ recorded_at: "2026-12-16T10:00:00Z", price: "120.1" }] };
    const body = await (await history(get("/market/TLSC/history?hours=48"), params("TLSC"))).json();
    expect(admin.rpc).toHaveBeenCalledWith("market_history", { company: "TLSC", hours: 48 });
    expect(body).toEqual({ symbol: "TLSC", hours: 48, prices: [{ at: "2026-12-16T10:00:00Z", price: 120.1 }] });
    expect((await history(get("/market/TLSC/history?hours=abc"), params("TLSC"))).status).toBe(400);
  });

  it("gives the news with its headline", async () => {
    const query = fakeQuery({
      data: [{ id: 9, kind: "ceo_affair", symbol: "TLSC", shock: "-4.20", published_at: "2026-12-16T10:00:00Z" }],
    });
    routeTables(admin, { market_news: query });
    const body = await (await news(get("/news?symbol=tlsc&limit=5&before=10"))).json();
    expect(body.news).toEqual([
      {
        id: 9,
        kind: "ceo_affair",
        symbol: "TLSC",
        headline: "Telescreen Industries's chief executive resigns over a relationship with a subordinate.",
        shock: -4.2,
        at: "2026-12-16T10:00:00Z",
      },
    ]);
    expect(query.eq).toHaveBeenCalledWith("symbol", "TLSC");
    expect(query.lt).toHaveBeenCalledWith("id", 10);
    expect(query.limit).toHaveBeenCalledWith(5);
  });

  it("gives the leaderboard without ids or pictures", async () => {
    rpcs.market_leaderboard = {
      data: [{ user_id: "u9", username: "Winston", avatar_url: "x", profit: 300, holdings: 100, trades: 4 }],
    };
    const body = await (await leaderboard(get("/leaderboard?limit=3"))).json();
    expect(admin.rpc).toHaveBeenCalledWith("market_leaderboard", { how_many: 3 });
    expect(body.leaders).toEqual([{ rank: 1, username: "Winston", profit: 300, holdings: 100, trades: 4 }]);
  });
});

describe("the citizen's account", () => {
  it("says whose key it is", async () => {
    routeTables(admin, {
      profiles: fakeQuery({ data: { username: "Winston", coins: 420 } }),
      api_keys: fakeQuery({ data: { name: "My bot", prefix: "dpra_ababab", can_trade: true } }),
    });
    expect(await (await me(get("/me"))).json()).toEqual({
      username: "Winston",
      coins: 420,
      key: { name: "My bot", prefix: "dpra_ababab", can_trade: true },
    });
  });

  it("values the portfolio at what selling would bring in", async () => {
    const holdings = fakeQuery({ data: [{ symbol: "TLSC", shares: 10, cost: "1200.50" }] });
    routeTables(admin, {
      profiles: fakeQuery({ data: { coins: 100 } }),
      market_holdings: holdings,
      market_companies: fakeQuery({ data: [{ symbol: "TLSC", price: "120", depth: 60000, listing_price: "120" }] }),
    });
    const body = await (await portfolio(get("/portfolio"))).json();
    const value = sellQuote(120, 500, 10)!.coins;
    expect(body).toEqual({
      coins: 100,
      holdings: [{ symbol: "TLSC", shares: 10, cost: 1200.5, price: 120, value }],
      worth: 100 + value,
    });
    expect(holdings.eq).toHaveBeenCalledWith("user_id", "u1");
  });

  it("lists only the citizen's own trades", async () => {
    const query = fakeQuery({
      data: [{ id: 3, symbol: "TLSC", shares: -2, coins: -230, price: "119", traded_at: "2026-12-16T10:00:00Z" }],
    });
    routeTables(admin, { market_trades: query });
    const body = await (await trades(get("/trades"))).json();
    expect(query.eq).toHaveBeenCalledWith("user_id", "u1");
    expect(body.trades).toEqual([
      { id: 3, symbol: "TLSC", side: "sell", shares: -2, coins: -230, price: 119, at: "2026-12-16T10:00:00Z" },
    ]);
  });
});

describe("trading", () => {
  beforeEach(() => {
    routeTables(admin, { profiles: fakeQuery({ data: { coins: 50 } }) });
  });

  it("buys for the key's citizen", async () => {
    rpcs.market_buy_for = { data: [{ bought: 3, paid: 370, price: "121.9" }] };
    const response = await order(post({ symbol: "tlsc", side: "buy", shares: 3 }));
    expect(admin.rpc).toHaveBeenCalledWith("market_buy_for", { target_user: "u1", company: "TLSC", shares: 3 });
    expect(await response.json()).toEqual({ symbol: "TLSC", side: "buy", shares: 3, coins: 370, price: 121.9, balance: 50 });
  });

  it("sells for the key's citizen", async () => {
    rpcs.market_sell_for = { data: [{ sold: 2, received: 230, price: "119" }] };
    const body = await (await order(post({ symbol: "TLSC", side: "sell", shares: 2 }))).json();
    expect(admin.rpc).toHaveBeenCalledWith("market_sell_for", { target_user: "u1", company: "TLSC", shares: 2 });
    expect(body).toMatchObject({ side: "sell", coins: 230, price: 119 });
  });

  it("refuses a key that can only read", async () => {
    rpcs.api_key_use = { data: [{ ...KEY, can_trade: false }] };
    const response = await order(post({ symbol: "TLSC", side: "buy", shares: 1 }));
    expect(response.status).toBe(403);
    expect(admin.rpc).not.toHaveBeenCalledWith("market_buy_for", expect.anything());
  });

  it.each([
    [{ symbol: "TLSC", side: "hold", shares: 1 }, 400, "bad_request"],
    [{ side: "buy", shares: 1 }, 400, "bad_request"],
    [{ symbol: "TLSC", side: "buy", shares: 1.5 }, 400, "invalid_shares"],
    [{ symbol: "TLSC", side: "buy", shares: 0 }, 400, "invalid_shares"],
  ])("refuses a bad order %j", async (body, status, error) => {
    const response = await order(post(body));
    expect(response.status).toBe(status);
    expect((await response.json()).error).toBe(error);
  });

  it.each([
    ["insufficient_coins", 409, "insufficient_coins"],
    ["not_enough_shares", 409, "not_enough_shares"],
    ["too_large", 422, "too_large"],
    ["unknown_company", 404, "unknown_company"],
    ["feature_disabled", 503, "market_closed"],
    ["disk full", 500, "failed"],
  ])("answers the database's %s", async (message, status, error) => {
    rpcs.market_buy_for = { error: { message } };
    const response = await order(post({ symbol: "TLSC", side: "buy", shares: 1 }));
    expect(response.status).toBe(status);
    expect((await response.json()).error).toBe(error);
  });
});
