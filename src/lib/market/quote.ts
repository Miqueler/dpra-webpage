/**
 * What a trade costs, the same sums as market_buy() and market_sell() in
 * supabase/migrations/0029_stock_market.sql, to show a quote before the
 * citizen confirms. The database has the last word: its price may have moved
 * by the time the order arrives.
 *
 * Each company has a fixed liquidity L, in shares. Buying n shares costs
 * price × L × (e^(n/L) − 1) and leaves the price at price × e^(n/L); selling
 * them gets price × L × (1 − e^(−n/L)) and leaves it at price × e^(−n/L), so
 * a sale undoes a purchase exactly. The Ministry of Plenty takes 1% of every
 * trade.
 */
export const LEVY = 0.01;

export type Quote = {
  shares: number;
  /** Coins paid for a purchase, or received for a sale, levy included. */
  coins: number;
  /** The price once the trade is done. */
  after: number;
};

/** The most shares one trade can take: enough to move the price by a factor of e. */
export function tradeLimit(liquidity: number) {
  return Math.floor(liquidity);
}

export function buyQuote(price: number, liquidity: number, shares: number): Quote | null {
  if (!Number.isInteger(shares) || shares < 1) return null;
  const l = liquidity;
  if (shares > l) return null;
  return {
    shares,
    coins: Math.ceil(price * l * Math.expm1(shares / l) * (1 + LEVY)),
    after: price * Math.exp(shares / l),
  };
}

export function sellQuote(price: number, liquidity: number, shares: number): Quote | null {
  if (!Number.isInteger(shares) || shares < 1) return null;
  const l = liquidity;
  return {
    shares,
    coins: Math.floor(price * l * -Math.expm1(-shares / l) * (1 - LEVY)),
    after: Math.max(0.01, price * Math.exp(-shares / l)),
  };
}

/** The most shares `coins` can buy, within one trade's limit. */
export function affordableShares(price: number, liquidity: number, coins: number) {
  if (coins <= 0) return 0;
  const l = liquidity;
  let shares = Math.min(tradeLimit(l), Math.floor(l * Math.log1p(coins / (price * l * (1 + LEVY)))));
  while (shares > 0 && (buyQuote(price, l, shares)?.coins ?? Infinity) > coins) shares -= 1;
  return Math.max(0, shares);
}

/** The change from `from` to `to`, as a fraction (0.05 is 5% up). */
export function change(from: number | null | undefined, to: number) {
  if (!from) return null;
  return to / from - 1;
}
