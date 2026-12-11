import { describe, expect, it } from "vitest";
import { interrogation } from "@/lib/games/interrogation";
import { newspeak } from "@/lib/games/newspeak";
import { quota, type QuotaMove } from "@/lib/games/quota";
import { SHOP_STICKERS, STICKER_GROUPS, STICKER_IDS, STICKERS } from "@/lib/cosmetics/catalog";
import { FAST_INTERROGATION, stickersEarned } from "@/lib/cosmetics/earn";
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

  it("draws one to four lines on each", () => {
    for (const { art } of STICKERS) {
      expect(art.lines.length).toBeGreaterThanOrEqual(1);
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
      ["interrogation-fast", "interrogation-one-shot", "interrogation-won"].sort(),
    );

    const slow = [
      ...Array.from({ length: FAST_INTERROGATION }, () => ({ kind: "above" as const, n: 500 })),
      { kind: "accuse" as const, n: 1 },
      { kind: "accuse" as const, n: 600 },
    ];
    expect(stickersEarned("interrogation", interrogation.play(puzzle, slow), slow)).toEqual([
      "interrogation-won",
    ]);

    const playing = [{ kind: "above" as const, n: 500 }];
    expect(stickersEarned("interrogation", interrogation.play(puzzle, playing), playing)).toEqual([]);
  });

  it("gives Newspeak's stickers for solving it, and solving it quickly", () => {
    const quick = ["power", "party"];
    expect(stickersEarned("newspeak", newspeak.play({ answer: "party" }, quick), quick).sort()).toEqual([
      "newspeak-quick",
      "newspeak-won",
    ]);
    const slow = ["power", "pacts", "party"];
    expect(stickersEarned("newspeak", newspeak.play({ answer: "party" }, slow), slow)).toEqual([
      "newspeak-won",
    ]);
  });
});
