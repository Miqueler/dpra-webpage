import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET as marketRoute } from "@/app/api/v1/market/route";
import { POST as orderRoute } from "@/app/api/v1/orders/route";
import * as site from "@/lib/market/quote";
import { createAdminClient } from "@/lib/supabase/admin";
import { DpraApiError, DpraMarket, affordableShares, buyQuote, runBot, sellQuote } from "../sdk/src/index.js";
import { fakeQuery, fakeSupabase, routeTables } from "./helpers/supabase";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

const KEY = `dpra_${"0f".repeat(32)}`;
const BASE = "https://dpra.example.com";

function json(body: unknown, status = 200, headers: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", ...headers } });
}

function client(fetch: ReturnType<typeof vi.fn>, retries = 2) {
  return new DpraMarket({ apiKey: KEY, baseUrl: `${BASE}/`, retries, fetch: fetch as unknown as typeof globalThis.fetch });
}

afterEach(() => {
  vi.useRealTimers();
});

describe("the SDK's quotes", () => {
  it("work out the same prices as the site", () => {
    for (let i = 0; i < 300; i += 1) {
      const price = 1 + Math.random() * 300;
      const liquidity = 50 + Math.random() * 3000;
      const shares = 1 + Math.floor(Math.random() * liquidity * 1.5);
      const coins = Math.floor(Math.random() * 50_000);
      const company = { price, liquidity };
      expect(buyQuote(company, shares)).toEqual(site.buyQuote(price, liquidity, shares));
      expect(sellQuote(company, shares)).toEqual(site.sellQuote(price, liquidity, shares));
      expect(affordableShares(company, coins)).toBe(site.affordableShares(price, liquidity, coins));
    }
  });
});

describe("DpraMarket", () => {
  it("refuses a key that is not one", () => {
    expect(() => new DpraMarket({ apiKey: "password", baseUrl: BASE })).toThrow(/dpra_/);
    expect(() => new DpraMarket({ apiKey: KEY, baseUrl: "" })).toThrow(/baseUrl/);
  });

  it("sends the key and the query, and answers the JSON", async () => {
    const fetch = vi.fn(async () => json({ news: [{ id: 1 }] }));
    expect(await client(fetch).news({ symbol: "TLSC", limit: 5 })).toEqual([{ id: 1 }]);
    const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.toString()).toBe(`${BASE}/api/v1/news?symbol=TLSC&limit=5&lang=en`);
    expect((init.headers as Record<string, string>).authorization).toBe(`Bearer ${KEY}`);
  });

  it("sends orders as JSON", async () => {
    const fetch = vi.fn(async () => json({ symbol: "TLSC", side: "sell", shares: 2, coins: 230, price: 119, balance: 300 }));
    expect((await client(fetch).sell("TLSC", 2)).coins).toBe(230);
    const [url, init] = fetch.mock.calls[0] as unknown as [URL, RequestInit];
    expect(url.pathname).toBe("/api/v1/orders");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual({ symbol: "TLSC", side: "sell", shares: 2 });
  });

  it("throws the API's error code", async () => {
    const fetch = vi.fn(async () => json({ error: "insufficient_coins", message: "Not enough coins." }, 409));
    const error = await client(fetch).buy("TLSC", 2).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(DpraApiError);
    expect(error).toMatchObject({ code: "insufficient_coins", status: 409, message: "Not enough coins." });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("waits as long as the server asks after a rate limit, then tries again", async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(json({ error: "rate_limited" }, 429, { "retry-after": "7" }))
      .mockResolvedValueOnce(json({ open: true, at: "", companies: [] }));
    const pending = client(fetch).companies();
    await vi.advanceTimersByTimeAsync(6_900);
    expect(fetch).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(200);
    expect(await pending).toEqual([]);
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("tries a read again after a server failure, but never an order", async () => {
    vi.useFakeTimers();
    const fetch = vi.fn(async () => json({ error: "failed" }, 500));
    const read = client(fetch).me().catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(await read).toMatchObject({ code: "failed" });
    expect(fetch).toHaveBeenCalledTimes(3);

    fetch.mockClear();
    const failingFetch = vi.fn(async () => {
      throw new TypeError("socket hang up");
    });
    expect(await client(failingFetch).buy("TLSC", 1).catch((e: unknown) => e)).toMatchObject({ code: "network" });
    expect(failingFetch).toHaveBeenCalledTimes(1);
    expect(await client(fetch).buy("TLSC", 1).catch((e: unknown) => e)).toMatchObject({ status: 500 });
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("talks to the real API routes", async () => {
    const admin = fakeSupabase();
    const rpcs: Record<string, unknown> = {
      api_key_use: [{ key_id: "k1", user_id: "u1", can_trade: true, rate_limited: false }],
      market_overview: [{ symbol: "TLSC", sector: "tech", price: "120", liquidity: "500", day_ago: "118", week_ago: "100", spark: [] }],
      feature_enabled: true,
      market_buy_for: [{ bought: 2, paid: 245, price: "120.48" }],
    };
    admin.rpc.mockImplementation((async (name: string) => ({ data: rpcs[name] ?? null, error: null })) as never);
    routeTables(admin, { profiles: fakeQuery({ data: { coins: 755 } }) });
    vi.mocked(createAdminClient).mockReturnValue(admin as never);

    const routes: Record<string, (request: NextRequest) => Promise<Response>> = {
      "GET /api/v1/market": marketRoute,
      "POST /api/v1/orders": orderRoute,
    };
    const fetch = vi.fn(async (url: URL, init: RequestInit) =>
      routes[`${init.method} ${url.pathname}`](new NextRequest(url, init as ConstructorParameters<typeof NextRequest>[1])),
    );
    const market = client(fetch);

    const [company] = await market.companies();
    expect(company).toMatchObject({ symbol: "TLSC", name: "Telescreen Industries", price: 120, max_buy: 500 });
    expect(await market.buy("TLSC", 2)).toEqual({ symbol: "TLSC", side: "buy", shares: 2, coins: 245, price: 120.48, balance: 755 });
  });
});

describe("runBot", () => {
  beforeEach(() => {
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("runs a turn every minute and goes on after a failing one", async () => {
    vi.useFakeTimers();
    const market = client(vi.fn());
    const turns: number[] = [];
    const done = runBot({
      client: market,
      turns: 3,
      tick: (_m, turn) => {
        turns.push(turn);
        if (turn === 2) throw new Error("oops");
      },
    });
    await vi.advanceTimersByTimeAsync(0);
    expect(turns).toEqual([1]);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(turns).toEqual([1, 2]);
    await vi.advanceTimersByTimeAsync(60_000);
    await done;
    expect(turns).toEqual([1, 2, 3]);
    expect(console.error).toHaveBeenCalledWith("[dpra bot]", "oops");
  });

  it("stops when its key is refused, or when aborted", async () => {
    const market = client(vi.fn());
    let calls = 0;
    await runBot({
      client: market,
      every: 1,
      tick: () => {
        calls += 1;
        throw new DpraApiError("unauthorized", "No.", 401);
      },
    });
    expect(calls).toBe(1);

    const stop = new AbortController();
    await runBot({ client: market, every: 1, signal: stop.signal, tick: (_m, turn) => void (turn === 4 && stop.abort()) });
  });
});
