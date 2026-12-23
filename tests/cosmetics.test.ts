import { describe, expect, it } from "vitest";
import { interrogation } from "@/lib/games/interrogation";
import { newspeak } from "@/lib/games/newspeak";
import { quota, type QuotaMove } from "@/lib/games/quota";
import { SHOP_STICKERS, STICKER_GROUPS, STICKER_IDS, STICKERS } from "@/lib/cosmetics/catalog";
import { FAST_INTERROGATION, practiceAchievementsEarned, stickersEarned } from "@/lib/cosmetics/earn";
import { segments } from "@/components/cosmetics/StickerArt";
import { LOCALES, messages } from "./helpers/messages";

describe("the sticker catalogue", () => {
  it("has each sticker once, in a group the album shows", () => {
    expect(new Set(STICKER_IDS).size).toBe(STICKERS.length);
    for (const sticker of STICKERS) expect(STICKER_GROUPS).toContain(sticker.group);
  });

  it("sells only the shop's stickers, for a day or two of coins each", () => {
    for (const sticker of STICKERS) {
      expect(sticker.price !== undefined, sticker.id).toBe(sticker.group === "shop");
    }
    expect(SHOP_STICKERS.length).toBeGreaterThanOrEqual(10);
    for (const { price } of SHOP_STICKERS) {
      expect(price).toBeGreaterThanOrEqual(50);
      expect(price).toBeLessThanOrEqual(150);
    }
    for (const id of ["pi", "prometo", "vap", "vep", "r3"]) expect(STICKER_IDS).toContain(id);
  });

  it("names every sticker in every language, and says how to earn the earned ones", () => {
    for (const locale of LOCALES) {
      const items = (messages[locale].games as never as { stickers: { items: Record<string, { name?: string; hint?: string }> } })
        .stickers.items;
      expect(Object.keys(items).sort()).toEqual([...STICKER_IDS].sort());
      for (const sticker of STICKERS) {
        expect(items[sticker.id].name, `${locale}: ${sticker.id}`).toBeTruthy();
        if (sticker.group !== "shop") expect(items[sticker.id].hint, `${locale}: ${sticker.id}`).toBeTruthy();
      }
    }
  });

  it("draws at most four lines on each, and a hat needs none", () => {
    for (const { art } of STICKERS) {
      expect(art.lines.length).toBeGreaterThanOrEqual(art.shape === "hat" ? 0 : 1);
      expect(art.lines.length).toBeLessThanOrEqual(4);
    }
  });

  it("sets ^{…} as a superscript", () => {
    expect(segments("e^{iπ} + 1 = 0")).toEqual([
      { text: "e", sup: false },
      { text: "iπ", sup: true },
      { text: " + 1 = 0", sup: false },
    ]);
    expect(segments("π")).toEqual([{ text: "π", sup: false }]);
  });
});

describe("stickers earned by playing", () => {
  it("gives a sticker for each operator used in the Five-Year Plan, even if undone", () => {
    const puzzle = { numbers: [1, 2, 3, 4, 5, 6], target: 721 };
    const moves: QuotaMove[] = [
      { kind: "combine", a: 0, op: "+", b: 1 },
      { kind: "undo" },
      { kind: "combine", a: 5, op: "/", b: 2 },
    ];
    expect(stickersEarned("quota", quota.play(puzzle, moves), moves).sort()).toEqual(["op-add", "op-div"]);
  });

  it("gives the plan's stickers for meeting it with all four operators and all six numbers", () => {
    // ((6 × 5 + 4) − 3) ÷ 1 … then × 2 = 62
    const puzzle = { numbers: [1, 2, 3, 4, 5, 6], target: 62 };
    const moves: QuotaMove[] = [
      { kind: "combine", a: 5, op: "*", b: 4 }, // 30 → id 6
      { kind: "combine", a: 6, op: "+", b: 3 }, // 34 → id 7
      { kind: "combine", a: 7, op: "-", b: 2 }, // 31 → id 8
      { kind: "combine", a: 8, op: "/", b: 0 }, // 31 → id 9
      { kind: "combine", a: 9, op: "*", b: 1 }, // 62
    ];
    const state = quota.play(puzzle, moves);
    expect(state.status).toBe("won");
    expect(stickersEarned("quota", state, moves).sort()).toEqual(
      ["op-add", "op-div", "op-mul", "op-sub", "quota-all-ops", "quota-met", "quota-six"].sort(),
    );
  });

  it("gives The Interrogation's stickers for a quick win with one accusation", () => {
    const puzzle = { secret: 600, lieAt: 12 };
    const quick = [{ kind: "accuse" as const, n: 600 }];
    expect(stickersEarned("interrogation", interrogation.play(puzzle, quick), quick).sort()).toEqual(
      ["interrogation-fast", "interrogation-longshot", "interrogation-one-shot", "interrogation-won"].sort(),
    );

    const slow = [
      ...Array.from({ length: FAST_INTERROGATION }, () => ({ kind: "above" as const, n: 500 })),
      { kind: "accuse" as const, n: 1 },
      { kind: "accuse" as const, n: 600 },
    ];
    expect(stickersEarned("interrogation", interrogation.play(puzzle, slow), slow).sort()).toEqual(
      ["interrogation-longshot", "interrogation-won"].sort(),
    );

    const playing = [{ kind: "above" as const, n: 500 }];
    expect(stickersEarned("interrogation", interrogation.play(puzzle, playing), playing)).toEqual([]);
  });

  it("gives Lucky guess only with 20 or more suspects still open", () => {
    const puzzle = { secret: 600, lieAt: 5 };
    // Narrow enough, with a dozen or so well-spread questions, that fewer
    // than 20 suspects are still open even allowing for the one lie.
    const narrow = [500, 750, 625, 562, 593, 609, 601, 597, 599, 603, 600, 580, 620, 640];
    const narrowed = [...narrow.map((n) => ({ kind: "above" as const, n })), { kind: "accuse" as const, n: 600 }];
    expect(stickersEarned("interrogation", interrogation.play(puzzle, narrowed), narrowed)).not.toContain(
      "interrogation-longshot",
    );

    const blind = [{ kind: "accuse" as const, n: 600 }];
    expect(stickersEarned("interrogation", interrogation.play(puzzle, blind), blind)).toContain(
      "interrogation-longshot",
    );
  });

  it("gives Newspeak's stickers for solving it, and solving it quickly", () => {
    const quick = ["power", "party"];
    expect(stickersEarned("newspeak", newspeak.play({ answer: "party", maxLetters: 8 }, quick), quick).sort()).toEqual([
      "newspeak-quick",
      "newspeak-won",
    ]);
    const slow = ["power", "pacts", "party"];
    expect(stickersEarned("newspeak", newspeak.play({ answer: "party", maxLetters: 8 }, slow), slow)).toEqual([
      "newspeak-won",
    ]);
  });
});

describe("practice achievements", () => {
  const quotaWon = (steps: object[]) => ({ status: "won" as const, view: { steps, numbers: [], target: 0 } });
  const newspeakWon = (answer: string, guesses: string[] = []) => ({ status: "won" as const, view: { guesses, answer } });

  it("gives each game a first win and its milestones, all in the catalogue", () => {
    for (const slug of ["quota", "interrogation", "newspeak"] as const) {
      const view = slug === "quota" ? { steps: [] } : slug === "newspeak" ? { answer: "party" } : {};
      expect(practiceAchievementsEarned(slug, { status: "won", view }, 1)).toEqual([`practice-${slug}-won`]);
      expect(practiceAchievementsEarned(slug, { status: "won", view }, 50)).toEqual([
        `practice-${slug}-won`,
        `practice-${slug}-10`,
        `practice-${slug}-50`,
      ]);
      expect(practiceAchievementsEarned(slug, { status: "lost", view }, 50)).toEqual([]);
    }
    const all = ["quota", "interrogation", "newspeak"].flatMap((slug) => [
      `practice-${slug}-won`,
      `practice-${slug}-10`,
      `practice-${slug}-50`,
    ]);
    for (const id of [...all, "practice-quota-extra", "practice-newspeak-long"]) expect(STICKER_IDS).toContain(id);
  });

  it("gives Advanced planning only for a plan met with an extra operation", () => {
    const basic = [{ a: 2, op: "*", b: 3, result: 6 }];
    expect(practiceAchievementsEarned("quota", quotaWon(basic), 1)).not.toContain("practice-quota-extra");
    expect(practiceAchievementsEarned("quota", quotaWon([...basic, { a: 6, op: "^", b: 2, result: 36 }]), 1)).toContain(
      "practice-quota-extra",
    );
    expect(practiceAchievementsEarned("quota", quotaWon([{ a: 4, fn: "sqrt", result: 2 }]), 1)).toContain(
      "practice-quota-extra",
    );
  });

  it("gives Doubleplus long only for a word of more than 8 letters, and Doubleplus fast on top of it for two guesses or fewer", () => {
    expect(practiceAchievementsEarned("newspeak", newspeakWon("comrades"), 1)).not.toContain("practice-newspeak-long");
    expect(practiceAchievementsEarned("newspeak", newspeakWon("revolution", ["power", "revolution"]), 1)).toEqual(
      expect.arrayContaining(["practice-newspeak-long", "practice-newspeak-long-quick"]),
    );
    const slow = practiceAchievementsEarned("newspeak", newspeakWon("revolution", ["power", "pacts", "revolution"]), 1);
    expect(slow).toContain("practice-newspeak-long");
    expect(slow).not.toContain("practice-newspeak-long-quick");
  });

  it("gives Sin aritmética for a plan met using only the extra operations", () => {
    const basic = [{ a: 2, op: "*", b: 3, result: 6 }];
    const extra = [{ a: 6, op: "^", b: 2, result: 36 }, { a: 36, fn: "sqrt", result: 6 }];
    expect(practiceAchievementsEarned("quota", quotaWon(extra), 1)).toContain("practice-quota-only-extra");
    expect(practiceAchievementsEarned("quota", quotaWon([...basic, ...extra]), 1)).not.toContain(
      "practice-quota-only-extra",
    );
    expect(practiceAchievementsEarned("quota", quotaWon([]), 1)).not.toContain("practice-quota-only-extra");
  });

  it("gives Clean sweep only for every extra operation once, and exactly two basic ones", () => {
    const allExtraOnce = [
      { a: 2, op: "^" as const, b: 3, result: 8 },
      { a: 8, op: "root" as const, b: 3, result: 2 },
      { a: 100, op: "log" as const, b: 10, result: 2 },
      { a: 4, fn: "sqrt" as const, result: 2 },
      { a: 8, fn: "cbrt" as const, result: 2 },
      { a: 3, fn: "square" as const, result: 9 },
      { a: 1, fn: "ln" as const, result: 0 },
      { a: 100, fn: "log10" as const, result: 2 },
      { a: 4, fn: "factorial" as const, result: 24 },
    ];
    const twoBasic = [
      { a: 2, op: "+" as const, b: 3, result: 5 },
      { a: 5, op: "*" as const, b: 2, result: 10 },
    ];
    expect(practiceAchievementsEarned("quota", quotaWon([...allExtraOnce, ...twoBasic]), 1)).toContain(
      "practice-quota-exact",
    );
    // All four basic operators, not exactly two.
    const fourBasic = [...twoBasic, { a: 1, op: "-" as const, b: 1, result: 0 }, { a: 1, op: "/" as const, b: 1, result: 1 }];
    expect(practiceAchievementsEarned("quota", quotaWon([...allExtraOnce, ...fourBasic]), 1)).not.toContain(
      "practice-quota-exact",
    );
    // One extra operation missing.
    expect(practiceAchievementsEarned("quota", quotaWon([...allExtraOnce.slice(1), ...twoBasic]), 1)).not.toContain(
      "practice-quota-exact",
    );
    // A basic operator repeated, instead of each exactly once.
    expect(
      practiceAchievementsEarned("quota", quotaWon([...allExtraOnce, ...twoBasic, twoBasic[0]]), 1),
    ).not.toContain("practice-quota-exact");
  });
});

describe("the hat catalogue", () => {
  it("has a drawing, a credit and a name in every language for each hat", async () => {
    const { existsSync, readFileSync } = await import("node:fs");
    const { HATS } = await import("@/lib/cosmetics/hats");
    const credits = readFileSync("public/hats/README.md", "utf8");
    expect(new Set(HATS.map((h) => h.id)).size).toBe(HATS.length);
    for (const hat of HATS) {
      expect(existsSync(`public/hats/${hat.id}.svg`), hat.id).toBe(true);
      expect(credits).toContain(`| ${hat.id}.svg |`);
      for (const locale of LOCALES) {
        const names = (messages[locale].games as never as { hats: { names: Record<string, string> } }).hats.names;
        expect(names[hat.id], `${locale}: ${hat.id}`).toBeTruthy();
      }
    }
  });

  it("has hats of every rarity, rarer ones less likely and paying more as duplicates", async () => {
    const { HATS, RARITIES, RARITY_ORDER, LOOTBOX_PRICE } = await import("@/lib/cosmetics/hats");
    expect(LOOTBOX_PRICE).toBe(100);
    for (const rarity of RARITY_ORDER) expect(HATS.some((h) => h.rarity === rarity)).toBe(true);
    for (let i = 1; i < RARITY_ORDER.length; i++) {
      const [before, after] = [RARITIES[RARITY_ORDER[i - 1]], RARITIES[RARITY_ORDER[i]]];
      expect(after.weight).toBeLessThan(before.weight);
      expect(after.dupeCoins).toBeGreaterThan(before.dupeCoins);
    }
    expect(RARITY_ORDER.reduce((sum, r) => sum + RARITIES[r].weight, 0)).toBe(100);
  });
});

