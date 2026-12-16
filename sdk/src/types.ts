/** What the API answers. Times are ISO 8601 strings; coins are whole numbers. */

export type Me = {
  username: string;
  coins: number;
  key: { name: string; prefix: string; can_trade: boolean };
};

export type Company = {
  symbol: string;
  name: string;
  sector: string;
  price: number;
  /** In shares: buying `liquidity` shares raises the price by a factor of e. */
  liquidity: number;
  /** The most shares one purchase may take. */
  max_buy: number;
  /** The price a day and a week ago, or the first known price if younger. */
  day_ago: number | null;
  week_ago: number | null;
};

export type Market = { open: boolean; at: string; companies: Company[] };

export type PricePoint = { at: string; price: number };

export type History = { symbol: string; hours: number; prices: PricePoint[] };

export type NewsItem = {
  id: number;
  kind: string;
  /** null for news about the whole market. */
  symbol: string | null;
  headline: string | null;
  /** The immediate move of the price, in percent. */
  shock: number;
  at: string;
};

export type Holding = {
  symbol: string;
  shares: number;
  /** Coins paid for the shares still held, levy included. */
  cost: number;
  price: number;
  /** What selling them all at once would bring in now, levy included. */
  value: number;
};

export type Portfolio = { coins: number; holdings: Holding[]; worth: number };

export type Trade = {
  id: number;
  symbol: string;
  side: "buy" | "sell";
  /** Negative for a sale. */
  shares: number;
  /** Paid (positive) or received (negative), levy included. */
  coins: number;
  /** The price after the trade. */
  price: number;
  at: string;
};

export type Side = "buy" | "sell";

export type OrderResult = {
  symbol: string;
  side: Side;
  shares: number;
  /** Coins paid for a purchase or received for a sale, levy included. */
  coins: number;
  /** The price after the trade. */
  price: number;
  /** The citizen's coins after the trade. */
  balance: number | null;
};

export type Leader = { rank: number; username: string; profit: number; holdings: number; trades: number };

export type Language = "en" | "es" | "ca";
