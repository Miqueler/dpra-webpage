/**
 * The Republic's stickers: cosmetics a citizen collects in their album.
 *
 * Some are earned by playing (the daily games, streaks, ATZAR); the rest
 * are sold in the games shop for DPRA coins. For now they are only kept in
 * the album.
 *
 * Every id here is also a row of public.stickers (migration 0018), which
 * holds the shop prices the database charges: tests check the two agree.
 * Names and how-to-earn hints are in the games.stickers.items messages.
 */

export type StickerShape = "circle" | "square" | "hex" | "star" | "banner" | "shield" | "hat";

/** How a sticker is drawn. In a line, `^{…}` is set as a superscript. */
export type StickerArt = {
  shape: StickerShape;
  /** One to four lines of text, largest first. */
  lines: string[];
  /** Background and text colours. */
  bg: string;
  fg: string;
};

export type StickerGroup =
  | "quota"
  | "interrogation"
  | "newspeak"
  | "market"
  | "hats"
  | "territory"
  | "streak"
  | "atzar"
  | "gifts"
  | "shop";

export type Sticker = {
  id: string;
  group: StickerGroup;
  art: StickerArt;
  /** DPRA coins in the shop. Earned stickers are not for sale. */
  price?: number;
};

const RED = "#a3201e";
const CREAM = "#f1e9d8";
const BLACK = "#15120f";
const GOLD = "#d9a441";
const GOLD_BRIGHT = "#f2c14e";
const BLUE = "#2b4c7e";
const GREEN = "#2f6b4f";
const PURPLE = "#5b3a7a";
const GREY = "#5c554d";

export const STICKERS: Sticker[] = [
  // The Five-Year Plan: one per operator, and for meeting the plan.
  { id: "op-add", group: "quota", art: { shape: "circle", lines: ["+"], bg: RED, fg: CREAM } },
  { id: "op-sub", group: "quota", art: { shape: "circle", lines: ["−"], bg: BLUE, fg: CREAM } },
  { id: "op-mul", group: "quota", art: { shape: "circle", lines: ["×"], bg: GOLD, fg: BLACK } },
  { id: "op-div", group: "quota", art: { shape: "circle", lines: ["÷"], bg: GREEN, fg: CREAM } },
  { id: "quota-met", group: "quota", art: { shape: "shield", lines: ["100%", "PLAN"], bg: RED, fg: GOLD_BRIGHT } },
  { id: "quota-all-ops", group: "quota", art: { shape: "square", lines: ["+ −", "× ÷"], bg: BLACK, fg: GOLD_BRIGHT } },
  { id: "quota-six", group: "quota", art: { shape: "hex", lines: ["6/6"], bg: CREAM, fg: RED } },
  // Practice: the Five-Year Plan's drills.
  { id: "practice-quota-won", group: "quota", art: { shape: "square", lines: ["DRILL", "x = 24"], bg: GREY, fg: CREAM } },
  { id: "practice-quota-10", group: "quota", art: { shape: "hex", lines: ["10", "DRILLS"], bg: GREEN, fg: GOLD_BRIGHT } },
  { id: "practice-quota-50", group: "quota", art: { shape: "star", lines: ["50"], bg: GOLD_BRIGHT, fg: GREEN } },
  { id: "practice-quota-extra", group: "quota", art: { shape: "circle", lines: ["√ ^ log", "n!"], bg: PURPLE, fg: GOLD_BRIGHT } },
  { id: "practice-quota-exact", group: "quota", art: { shape: "shield", lines: ["≡", "9 + 2"], bg: PURPLE, fg: GOLD_BRIGHT } },
  { id: "practice-quota-only-extra", group: "quota", art: { shape: "circle", lines: ["∉", "+ − × ÷"], bg: BLACK, fg: PURPLE } },

  // The Interrogation.
  { id: "interrogation-won", group: "interrogation", art: { shape: "shield", lines: ["x = ?", "FOUND"], bg: BLACK, fg: CREAM } },
  { id: "interrogation-fast", group: "interrogation", art: { shape: "square", lines: ["log₂ n"], bg: BLUE, fg: GOLD_BRIGHT } },
  { id: "interrogation-one-shot", group: "interrogation", art: { shape: "square", lines: ["∎", "Q.E.D."], bg: CREAM, fg: BLACK } },
  { id: "interrogation-longshot", group: "interrogation", art: { shape: "star", lines: ["|S|", "≥ 20"], bg: RED, fg: CREAM } },
  // Practice: mock interrogations.
  { id: "practice-interrogation-won", group: "interrogation", art: { shape: "square", lines: ["MOCK", "TRIAL"], bg: GREY, fg: CREAM } },
  { id: "practice-interrogation-10", group: "interrogation", art: { shape: "hex", lines: ["10", "SUSPECTS"], bg: BLUE, fg: CREAM } },
  { id: "practice-interrogation-50", group: "interrogation", art: { shape: "star", lines: ["50"], bg: GOLD_BRIGHT, fg: BLUE } },

  // Newspeak.
  { id: "newspeak-won", group: "newspeak", art: { shape: "banner", lines: ["UNGOOD", "→ BAD"], bg: RED, fg: CREAM } },
  { id: "newspeak-quick", group: "newspeak", art: { shape: "circle", lines: ["2+2=5"], bg: BLACK, fg: RED } },
  { id: "newspeak-polyglot", group: "newspeak", art: { shape: "banner", lines: ["CA · ES · EN"], bg: GOLD, fg: BLACK } },
  // Practice: dictionary drills.
  { id: "practice-newspeak-won", group: "newspeak", art: { shape: "banner", lines: ["DRILL", "DOUBLEPLUS"], bg: GREY, fg: CREAM } },
  { id: "practice-newspeak-10", group: "newspeak", art: { shape: "hex", lines: ["10", "WORDS"], bg: RED, fg: CREAM } },
  { id: "practice-newspeak-50", group: "newspeak", art: { shape: "star", lines: ["50"], bg: GOLD_BRIGHT, fg: RED } },
  { id: "practice-newspeak-long", group: "newspeak", art: { shape: "banner", lines: ["n > 8"], bg: BLACK, fg: GOLD_BRIGHT } },
  { id: "practice-newspeak-long-quick", group: "newspeak", art: { shape: "banner", lines: ["n > 8", "g ≤ 2"], bg: RED, fg: GOLD_BRIGHT } },

  // The People's Stock Exchange.
  { id: "market-all-companies", group: "market", art: { shape: "shield", lines: ["∀", "16/16"], bg: GOLD, fg: BLACK } },
  { id: "market-profit-100", group: "market", art: { shape: "circle", lines: ["10^{2}¤"], bg: GREEN, fg: CREAM } },
  { id: "market-profit-1000", group: "market", art: { shape: "hex", lines: ["10^{3}¤"], bg: GOLD, fg: BLACK } },
  { id: "market-profit-1000000", group: "market", art: { shape: "star", lines: ["10^{6}¤"], bg: GOLD_BRIGHT, fg: RED } },

  // The Ministry of Supply: hats. A hat shape of its own, coloured by rarity.
  { id: "hat-common", group: "hats", art: { shape: "hat", lines: [], bg: CREAM, fg: BLACK } },
  { id: "hat-rare", group: "hats", art: { shape: "hat", lines: [], bg: BLUE, fg: GOLD_BRIGHT } },
  { id: "hat-epic", group: "hats", art: { shape: "hat", lines: [], bg: PURPLE, fg: GOLD_BRIGHT } },
  { id: "hat-legendary", group: "hats", art: { shape: "hat", lines: [], bg: GOLD_BRIGHT, fg: RED } },
  { id: "hat-special", group: "hats", art: { shape: "hat", lines: ["✦"], bg: GOLD, fg: BLACK } },
  { id: "hat-special-legendary", group: "hats", art: { shape: "hat", lines: ["✦"], bg: GOLD_BRIGHT, fg: BLACK } },
  { id: "hat-collection", group: "hats", art: { shape: "hat", lines: ["23/23"], bg: BLACK, fg: GOLD_BRIGHT } },
  { id: "hat-buy", group: "hats", art: { shape: "hat", lines: [], bg: GREEN, fg: CREAM } },
  { id: "hat-sell", group: "hats", art: { shape: "hat", lines: [], bg: RED, fg: CREAM } },
  { id: "hat-craft", group: "hats", art: { shape: "hat", lines: [], bg: GREY, fg: GOLD_BRIGHT } },

  // Operation Sticker Takeover: liberating territory.
  { id: "territory-sticker", group: "territory", art: { shape: "circle", lines: ["⚑"], bg: RED, fg: CREAM } },

  // Streaks: days in a row with some activity.
  { id: "streak-7", group: "streak", art: { shape: "star", lines: ["7"], bg: GOLD_BRIGHT, fg: BLACK } },
  { id: "streak-30", group: "streak", art: { shape: "star", lines: ["30"], bg: GOLD, fg: RED } },
  { id: "streak-100", group: "streak", art: { shape: "star", lines: ["100"], bg: RED, fg: GOLD_BRIGHT } },
  { id: "streak-365", group: "streak", art: { shape: "circle", lines: ["365", "2π rad"], bg: BLACK, fg: GOLD_BRIGHT } },

  // ATZAR.
  { id: "atzar-first", group: "atzar", art: { shape: "hex", lines: ["P(x)"], bg: BLACK, fg: GOLD } },
  // One per tier a roll can land in: the share of all rolls it beats.
  { id: "atzar-trash", group: "atzar", art: { shape: "square", lines: ["0–1%"], bg: GREY, fg: CREAM } },
  { id: "atzar-common", group: "atzar", art: { shape: "circle", lines: ["1–50%"], bg: CREAM, fg: BLACK } },
  { id: "atzar-uncommon", group: "atzar", art: { shape: "circle", lines: ["50–75%"], bg: GREEN, fg: CREAM } },
  { id: "atzar-rare", group: "atzar", art: { shape: "hex", lines: ["75–90%"], bg: BLUE, fg: GOLD_BRIGHT } },
  { id: "atzar-epic", group: "atzar", art: { shape: "shield", lines: ["90–95%"], bg: PURPLE, fg: GOLD_BRIGHT } },
  { id: "atzar-anomaly", group: "atzar", art: { shape: "star", lines: ["95–99%"], bg: RED, fg: GOLD_BRIGHT } },
  { id: "atzar-mythic", group: "atzar", art: { shape: "star", lines: ["TOP", "1%"], bg: GOLD_BRIGHT, fg: RED } },

  // Gifts: supply crates bought for other citizens.
  { id: "good-friend", group: "gifts", art: { shape: "circle", lines: ["♥", "1 CRATE"], bg: RED, fg: CREAM } },
  { id: "good-friend-20", group: "gifts", art: { shape: "star", lines: ["20", "CRATES"], bg: GOLD_BRIGHT, fg: RED } },

  // The shop: a day or two of coins each.
  { id: "pi", group: "shop", price: 80, art: { shape: "circle", lines: ["π"], bg: RED, fg: CREAM } },
  {
    id: "prometo",
    group: "shop",
    price: 150,
    art: { shape: "banner", lines: ["PUEDO", "PROMETER", "Y PROMETO"], bg: CREAM, fg: RED },
  },
  { id: "vap", group: "shop", price: 90, art: { shape: "square", lines: ["VAP", "Av = λv"], bg: BLUE, fg: CREAM } },
  { id: "vep", group: "shop", price: 90, art: { shape: "square", lines: ["VEP", "v ≠ 0"], bg: GREEN, fg: CREAM } },
  { id: "r3", group: "shop", price: 80, art: { shape: "hex", lines: ["ℝ³"], bg: BLACK, fg: GOLD_BRIGHT } },
  { id: "euler", group: "shop", price: 150, art: { shape: "banner", lines: ["e^{iπ} + 1 = 0"], bg: PURPLE, fg: CREAM } },
  { id: "infinity", group: "shop", price: 60, art: { shape: "circle", lines: ["∞"], bg: BLACK, fg: CREAM } },
  { id: "aleph", group: "shop", price: 100, art: { shape: "shield", lines: ["ℵ₀"], bg: PURPLE, fg: GOLD_BRIGHT } },
  { id: "epsilon", group: "shop", price: 70, art: { shape: "square", lines: ["SEA", "ε > 0"], bg: CREAM, fg: BLUE } },
  { id: "trivial", group: "shop", price: 60, art: { shape: "banner", lines: ["TRIVIAL"], bg: GOLD, fg: BLACK } },
  { id: "nabla", group: "shop", price: 70, art: { shape: "circle", lines: ["∇"], bg: GREEN, fg: CREAM } },
  { id: "integral", group: "shop", price: 70, art: { shape: "square", lines: ["∫"], bg: RED, fg: GOLD_BRIGHT } },
  { id: "phi", group: "shop", price: 90, art: { shape: "hex", lines: ["φ", "1.618…"], bg: GOLD_BRIGHT, fg: BLACK } },
  { id: "sum", group: "shop", price: 60, art: { shape: "square", lines: ["∑"], bg: BLUE, fg: GOLD_BRIGHT } },
  { id: "point-nine", group: "shop", price: 100, art: { shape: "banner", lines: ["0.999… = 1"], bg: BLACK, fg: CREAM } },
  { id: "exists-unique", group: "shop", price: 80, art: { shape: "circle", lines: ["∃!"], bg: CREAM, fg: PURPLE } },
];

export const STICKER_IDS = STICKERS.map((s) => s.id);

const BY_ID = new Map(STICKERS.map((s) => [s.id, s]));

export function stickerById(id: string) {
  return BY_ID.get(id);
}

export const SHOP_STICKERS = STICKERS.filter((s) => s.price !== undefined);

/** The order the album shows its pages in. */
export const STICKER_GROUPS: StickerGroup[] = [
  "quota",
  "interrogation",
  "newspeak",
  "market",
  "hats",
  "territory",
  "streak",
  "atzar",
  "gifts",
  "shop",
];
