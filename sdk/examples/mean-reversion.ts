/**
 * An example bot: buys a company when its price is well below its price a day
 * ago, and sells when it has made 5% or lost 10%. Not financial advice, comrade.
 *
 * From the sdk folder:
 *
 *   DPRA_URL=https://dpra.example.com DPRA_API_KEY=dpra_... npx tsx examples/mean-reversion.ts
 *
 * In your own project, import from "dpra-market" instead.
 */
import { DpraMarket, affordableShares, runBot } from "../src/index.js";

const market = DpraMarket.fromEnv();

const me = await market.me();
console.log(`Trading as ${me.username}, with ${me.coins} coins.`);
if (!me.key.can_trade) throw new Error("This key can only read: make one with trading on.");

await runBot({
  client: market,
  every: 5 * 60_000,
  async tick(m, turn) {
    const [{ open, companies }, portfolio] = await Promise.all([m.market(), m.portfolio()]);
    if (!open) return console.log(`#${turn}: the market is closed.`);

    // Sell what has gone well, or badly enough.
    for (const holding of portfolio.holdings) {
      const result = holding.value / holding.cost - 1;
      if (result > 0.05 || result < -0.1) {
        const sold = await m.sell(holding.symbol, holding.shares);
        console.log(`#${turn}: sold ${sold.shares} ${sold.symbol} for ${sold.coins} (${(result * 100).toFixed(1)}%).`);
      }
    }

    // Buy the company furthest below yesterday's price, with a tenth of the coins.
    const held = new Set(portfolio.holdings.map((h) => h.symbol));
    const cheapest = companies
      .filter((c) => c.day_ago && !held.has(c.symbol))
      .map((c) => ({ company: c, drop: c.price / c.day_ago! - 1 }))
      .sort((a, b) => a.drop - b.drop)[0];
    if (cheapest && cheapest.drop < -0.04) {
      const shares = affordableShares(cheapest.company, Math.floor(portfolio.coins / 10));
      if (shares > 0) {
        const bought = await m.buy(cheapest.company.symbol, shares);
        console.log(`#${turn}: bought ${bought.shares} ${bought.symbol} for ${bought.coins}; ${bought.balance} coins left.`);
      }
    }
  },
});
