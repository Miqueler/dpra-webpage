import type { RollTier } from "./badges";

/**
 * DPRA coins a roll pays by its tier (migration 0033, table roll_prizes;
 * a test checks the two agree). The site's server pays them as each roll is
 * recorded, online or on the machine.
 */
export const ROLL_PRIZES: Record<RollTier, number> = {
  trash: 0,
  common: 5,
  uncommon: 10,
  rare: 20,
  epic: 40,
  anomaly: 80,
  mythic: 300,
};

/**
 * About how often a roll lands in each tier: the tiers are cut at the share
 * of all possible rolls a roll beats (see rollTier()). On average a roll pays
 * about 16¤, less than the 20¤ an extra roll costs.
 */
export const ROLL_TIER_SHARE: Record<RollTier, number> = {
  trash: 0.01,
  common: 0.49,
  uncommon: 0.25,
  rare: 0.15,
  epic: 0.05,
  anomaly: 0.04,
  mythic: 0.01,
};
