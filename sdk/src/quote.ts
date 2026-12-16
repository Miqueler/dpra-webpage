/**
 * What a trade costs, worked out without asking the server: the same sums as
 * the market itself. The server has the last word, since the price may move
 * before an order arrives.
 *
 * Buying n shares of a company with price p and liquidity L costs
 * p × L × (e^(n/L) − 1) and leaves the price at p × e^(n/L); selling them
 * brings in p × L × (1 − e^(−n/L)) and leaves it at p × e^(−n/L). The Ministry
 * of Plenty takes 1% of every trade.
 */

export const LEVY = 0.01;

export type Quote = {
  shares: number;
  /** Coins paid for a purchase, or received for a sale, levy included. */
  coins: number;
  /** The price once the trade is done. */
  after: number;
};

type Priced = { price: number; liquidity: number };

/** The cost of buying `shares`, or null if one purchase cannot take that many. */
export function buyQuote(company: Priced, shares: number): Quote | null {
  const { price, liquidity: l } = company;
  if (!Number.isInteger(shares) || shares < 1 || shares > l) return null;
  return {
    shares,
    coins: Math.ceil(price * l * Math.expm1(shares / l) * (1 + LEVY)),
    after: price * Math.exp(shares / l),
  };
}

/** What selling `shares` brings in. */
export function sellQuote(company: Priced, shares: number): Quote | null {
  const { price, liquidity: l } = company;
  if (!Number.isInteger(shares) || shares < 1) return null;
  return {
    shares,
    coins: Math.floor(price * l * -Math.expm1(-shares / l) * (1 - LEVY)),
    after: Math.max(0.01, price * Math.exp(-shares / l)),
  };
}

/** The most shares `coins` can buy in one purchase. */
export function affordableShares(company: Priced, coins: number) {
  const { price, liquidity: l } = company;
  if (coins <= 0) return 0;
  let shares = Math.min(Math.floor(l), Math.floor(l * Math.log1p(coins / (price * l * (1 + LEVY)))));
  while (shares > 0 && (buyQuote(company, shares)?.coins ?? Infinity) > coins) shares -= 1;
  return Math.max(0, shares);
}
