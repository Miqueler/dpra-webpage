/** The companies listed in migration 0029, in the order the market lists them. */
export const SYMBOLS = [
  "TLSC",
  "SPKW",
  "ATZR",
  "VGIN",
  "VCIG",
  "RAZR",
  "PLTY",
  "CHOC",
  "PIGS",
  "AIR1",
  "FORT",
  "HATE",
  "NWSP",
  "TWO2",
  "LOTT",
  "MHOL",
] as const;

export type Ticker = (typeof SYMBOLS)[number];

export const SECTORS = ["tech", "consumer", "food", "transport", "defence", "media", "finance", "energy"] as const;
export type Sector = (typeof SECTORS)[number];

export function isSymbol(value: string): value is Ticker {
  return (SYMBOLS as readonly string[]).includes(value);
}

/** The errors market_buy() and market_sell() raise, as the trade form names them. */
export const TRADE_ERRORS = [
  "insufficient_coins",
  "not_enough_shares",
  "too_large",
  "invalid_shares",
  "unknown_company",
  "feature_disabled",
] as const;
