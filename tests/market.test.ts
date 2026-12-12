import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { affordableShares, buyQuote, change, LEVY, sellQuote, tradeLimit } from "@/lib/market/quote";
import { SECTORS, SYMBOLS } from "@/lib/market/companies";
import { LOCALES, messages, type MessageTree } from "./helpers/messages";

const MIGRATION = readFileSync(join(process.cwd(), "supabase/migrations/0029_stock_market.sql"), "utf8");

describe("quotes", () => {
  it("make buying push the price up and selling push it down, by the same factor", () => {
    const buy = buyQuote(40, 500, 100)!;
    const sell = sellQuote(buy.after, 500, 100)!;
    expect(buy.after).toBeGreaterThan(40);
    expect(sell.after).toBeCloseTo(40, 6);
  });

  it("charge more per share the more is bought at once", () => {
    const small = buyQuote(40, 500, 10)!;
    const large = buyQuote(40, 500, 300)!;
    expect(large.coins / 300).toBeGreaterThan(small.coins / 10);
  });

  it("lose the levy on both sides when buying and selling straight back", () => {
    const buy = buyQuote(40, 500, 200)!;
    const sell = sellQuote(buy.after, 500, 200)!;
    const lost = buy.coins - sell.coins;
    expect(lost / buy.coins).toBeGreaterThan(2 * LEVY * 0.9);
    expect(lost / buy.coins).toBeLessThan(2 * LEVY * 1.1 + 0.01);
  });

  it("refuse what cannot be traded", () => {
    expect(buyQuote(40, 500, 0)).toBeNull();
    expect(buyQuote(40, 500, 1.5)).toBeNull();
    expect(buyQuote(40, 500, tradeLimit(500) + 1)).toBeNull();
    expect(sellQuote(40, 500, -1)).toBeNull();
  });

  it("find the most shares a balance can buy", () => {
    for (const coins of [0, 30, 41, 1000, 7777, 1_000_000]) {
      const shares = affordableShares(40, 500, coins);
      if (shares > 0) expect(buyQuote(40, 500, shares)!.coins).toBeLessThanOrEqual(coins);
      if (shares < tradeLimit(500)) {
        expect(buyQuote(40, 500, shares + 1)!.coins).toBeGreaterThan(coins);
      }
    }
  });

  it("measure changes as fractions", () => {
    expect(change(50, 55)).toBeCloseTo(0.1);
    expect(change(null, 55)).toBeNull();
  });
});

describe("the catalogue", () => {
  const listed = [...MIGRATION.matchAll(/^\s*\('([A-Z0-9]{3,5})', '(\w+)', /gm)].map((m) => ({ symbol: m[1], sector: m[2] }));
  const events = [...MIGRATION.matchAll(/^\s*\('([a-z_0-9]+)', '(company|market)', /gm)].map((m) => m[1]);

  it("lists the same companies in the database and the site, each in a known sector", () => {
    expect(listed.map((c) => c.symbol)).toEqual([...SYMBOLS]);
    expect(listed.every((c) => (SECTORS as readonly string[]).includes(c.sector))).toBe(true);
  });

  it("has a name and description for every company, and a headline and real case for every event", () => {
    expect(events.length).toBeGreaterThan(50);
    expect(new Set(events).size).toBe(events.length);
    for (const locale of LOCALES) {
      const market = messages[locale].market as MessageTree;
      const companies = market.companies as Record<string, Record<string, string>>;
      const known = market.events as Record<string, Record<string, string>>;
      for (const { symbol } of listed) {
        expect(companies[symbol]?.name, `${locale} ${symbol}`).toBeTruthy();
        expect(companies[symbol]?.about, `${locale} ${symbol}`).toBeTruthy();
      }
      expect(Object.keys(known).sort()).toEqual([...events].sort());
      for (const id of events) {
        expect(known[id].headline, `${locale} ${id}`).toBeTruthy();
        expect(known[id].real, `${locale} ${id}`).toBeTruthy();
      }
    }
  });

  it("names the company in every headline about one", () => {
    const companyEvents = [...MIGRATION.matchAll(/^\s*\('([a-z_0-9]+)', 'company', /gm)].map((m) => m[1]);
    for (const locale of LOCALES) {
      const known = (messages[locale].market as MessageTree).events as Record<string, Record<string, string>>;
      for (const id of companyEvents) expect(known[id].headline, `${locale} ${id}`).toContain("{company}");
    }
  });
});
