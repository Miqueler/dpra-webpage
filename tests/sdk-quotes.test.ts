import { describe, expect, it } from "vitest";
import { affordableShares, buyQuote, sellQuote } from "@/lib/market/quote";
import table from "./fixtures/sdk-quotes.json";

/**
 * The market SDKs (https://github.com/Reivaxmar/DPRA-Stock) work out quotes
 * without asking the server, and test them against testdata/quotes.json in
 * their repository. tests/fixtures/sdk-quotes.json is a copy of that file.
 *
 * If this test fails, the site's formulas have changed: update the values
 * here and in the SDK repository's testdata/quotes.json together, and the
 * SDKs' quote functions with them (guide/11-market-bots.md).
 */
describe("the SDKs' quote values", () => {
  it.each(table.cases)("still match the site: price $price, liquidity $liquidity, $shares shares", (c) => {
    const buy = buyQuote(c.price, c.liquidity, c.shares);
    if (c.buy === null) expect(buy).toBeNull();
    else {
      expect(buy?.coins).toBe(c.buy.coins);
      expect(buy?.after).toBeCloseTo(c.buy.after, 9);
    }
    const sell = sellQuote(c.price, c.liquidity, c.shares);
    expect(sell?.coins).toBe(c.sell.coins);
    expect(sell?.after).toBeCloseTo(c.sell.after, 9);
    expect(affordableShares(c.price, c.liquidity, c.coins)).toBe(c.affordable);
  });

  it("refuse the same shares and coins", () => {
    for (const shares of table.invalidShares) {
      expect(buyQuote(10, 100, shares)).toBeNull();
      expect(sellQuote(10, 100, shares)).toBeNull();
    }
    for (const coins of table.nonPositiveCoins) expect(affordableShares(10, 100, coins)).toBe(0);
  });
});
