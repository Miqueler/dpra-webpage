/**
 * Hats: cosmetics worn on the profile picture, found only in lootboxes.
 *
 * Every hat and rarity here is also a row of public.hats and
 * public.hat_rarities (migration 0019), which hold the odds and the coins a
 * duplicate pays: tests check the two agree. The drawings are in
 * public/hats, from game-icons.net (see public/hats/README.md).
 */

export type Rarity = "common" | "rare" | "epic" | "legendary";

export type RarityInfo = {
  /** Chance out of 100 that a lootbox holds a hat of this rarity. */
  weight: number;
  /** DPRA coins paid for a hat the citizen already has. */
  dupeCoins: number;
  /** Tailwind classes for its colour. */
  text: string;
  border: string;
};

/** DPRA coins a lootbox costs. */
export const LOOTBOX_PRICE = 100;

export const RARITIES: Record<Rarity, RarityInfo> = {
  common: { weight: 60, dupeCoins: 25, text: "text-party-cream/80", border: "border-party-cream/40" },
  rare: { weight: 28, dupeCoins: 50, text: "text-sky-300", border: "border-sky-400" },
  epic: { weight: 10, dupeCoins: 100, text: "text-fuchsia-300", border: "border-fuchsia-400" },
  legendary: { weight: 2, dupeCoins: 250, text: "text-atzar-gold-bright", border: "border-atzar-gold-bright" },
};

export const RARITY_ORDER: Rarity[] = ["common", "rare", "epic", "legendary"];

/**
 * Rarer versions of a hat, found now and then in a crate (migration 0032):
 * about one crate in a hundred together. They are rows of public.hat_finishes.
 */
export type Finish = "shiny" | "golden" | "official";

export type FinishInfo = {
  /** Chance out of 100 that a crate's hat has this finish. */
  weight: number;
  /** A duplicate of a finish pays the hat's duplicate coins times this. */
  dupeMultiplier: number;
  /** Tailwind classes for its colour. */
  text: string;
};

export const FINISHES: Record<Finish, FinishInfo> = {
  shiny: { weight: 0.6, dupeMultiplier: 3, text: "text-cyan-200" },
  golden: { weight: 0.3, dupeMultiplier: 5, text: "text-atzar-gold-bright" },
  official: { weight: 0.1, dupeMultiplier: 10, text: "text-party-red" },
};

/** The commonest first. */
export const FINISH_ORDER: Finish[] = ["shiny", "golden", "official"];

export function isFinish(value: unknown): value is Finish {
  return typeof value === "string" && value in FINISHES;
}

/** A hat as it is worn: which one, and its finish if any. */
export type WornHat = { hat: string; finish: Finish | null };

export type Hat = {
  id: string;
  rarity: Rarity;
  author: "Delapouite" | "Lorc";
  /** Worn around the head, the face showing through its visor, not on top. */
  helmet?: true;
};

export const HATS: Hat[] = [
  { id: "billed-cap", rarity: "common", author: "Delapouite" },
  { id: "winter-hat", rarity: "common", author: "Delapouite" },
  { id: "party-hat", rarity: "common", author: "Delapouite" },
  { id: "propeller-beanie", rarity: "common", author: "Delapouite" },
  { id: "chef-toque", rarity: "common", author: "Delapouite" },
  { id: "graduate-cap", rarity: "common", author: "Delapouite" },
  { id: "skimmer-hat", rarity: "common", author: "Delapouite" },
  { id: "mining-helmet", rarity: "common", author: "Delapouite" },

  { id: "ushanka", rarity: "rare", author: "Delapouite" },
  { id: "phrygian-cap", rarity: "rare", author: "Delapouite" },
  { id: "fedora", rarity: "rare", author: "Lorc" },
  { id: "western-hat", rarity: "rare", author: "Delapouite" },
  { id: "sombrero", rarity: "rare", author: "Delapouite" },
  { id: "pirate-hat", rarity: "rare", author: "Delapouite" },
  { id: "santa-hat", rarity: "rare", author: "Delapouite" },

  { id: "top-hat", rarity: "epic", author: "Lorc" },
  { id: "magic-hat", rarity: "epic", author: "Delapouite" },
  { id: "pointy-hat", rarity: "epic", author: "Lorc" },
  { id: "viking-helmet", rarity: "epic", author: "Delapouite" },
  { id: "jester-hat", rarity: "epic", author: "Delapouite" },

  { id: "imperial-crown", rarity: "legendary", author: "Delapouite" },
  { id: "laurel-crown", rarity: "legendary", author: "Lorc" },
  { id: "astronaut-helmet", rarity: "legendary", author: "Delapouite", helmet: true },
];

const BY_ID = new Map(HATS.map((hat) => [hat.id, hat]));

export function hatById(id: string | null | undefined) {
  return id ? BY_ID.get(id) : undefined;
}

export function hatImage(id: string) {
  return `/hats/${id}.svg`;
}
