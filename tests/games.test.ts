import { describe, expect, it, vi } from "vitest";
import { routing } from "@/i18n/routing";
import { gameDay, puzzleNumber } from "@/lib/games/day";
import {
  axisTicks,
  HIGHEST,
  INTERROGATION_TURNS,
  interrogation,
  suspicion,
  zoomWindow,
  type InterrogationMove,
} from "@/lib/games/interrogation";
import { ALPHABETS, KEYBOARDS, normalizeWord } from "@/lib/games/letters";
import { ANY_LENGTH_LIMIT, markGuess, MAX_LETTERS, newspeak, NEWSPEAK_GUESSES } from "@/lib/games/newspeak";
import { dictionary, longDictionary } from "@/lib/games/newspeak-dictionary";
import { NEWSPEAK_ANSWERS } from "@/lib/games/newspeak-answers";
import { checkMove } from "@/lib/games/server";
import { NEWSPEAK_LONG_ANSWERS } from "@/lib/games/newspeak-long-answers";
import {
  apply,
  applyFunction,
  applyReal,
  formatQuota,
  generateQuota,
  oneStep,
  quota,
  type QuotaMove,
} from "@/lib/games/quota";
import { seededRandom } from "@/lib/games/random";
import { MoveError, type PuzzleSource } from "@/lib/games/types";

vi.mock("server-only", () => ({}));

const seedFor = (key: string) => `test-secret:${key}`;
const day = (d: string): PuzzleSource => ({ kind: "daily", day: d });
const practice = (id: string): PuzzleSource => ({ kind: "practice", id });

function moveError(fn: () => unknown) {
  try {
    fn();
  } catch (error) {
    if (error instanceof MoveError) return error.code;
    throw error;
  }
  return null;
}

describe("the game day", () => {
  it("turns over at midnight in Barcelona, not in UTC", () => {
    // 23:30 UTC on 9 December is already 10 December in Barcelona.
    expect(gameDay(new Date("2026-12-09T23:30:00Z"))).toBe("2026-12-10");
    expect(gameDay(new Date("2026-12-09T22:30:00Z"))).toBe("2026-12-09");
    // Summer time.
    expect(gameDay(new Date("2027-07-01T22:30:00Z"))).toBe("2027-07-02");
  });

  it("numbers the puzzles from the first day", () => {
    expect(puzzleNumber("2026-12-10")).toBe(1);
    expect(puzzleNumber("2027-01-09")).toBe(31);
  });
});

describe("seeded randomness", () => {
  it("gives the same numbers for the same seed, and others for another", () => {
    const a = seededRandom("x");
    const b = seededRandom("x");
    const c = seededRandom("y");
    const first = [a.next(), a.next(), a.next()];
    expect([b.next(), b.next(), b.next()]).toEqual(first);
    expect([c.next(), c.next(), c.next()]).not.toEqual(first);
  });
});

describe("Newspeak", () => {
  it("normalizes words: no accents, but ç and ñ stay letters", () => {
    expect(normalizeWord(" Cançó ")).toBe("canço");
    expect(normalizeWord("Montaña")).toBe("montaña");
    expect(normalizeWord("col·legi")).toBe("collegi");
  });

  it("marks letters as Wordle does, repeated letters included", () => {
    expect(markGuess("cabra", "barca")).toEqual(["present", "correct", "present", "present", "correct"]);
    // Only one L in the answer: the second L is not in it.
    expect(markGuess("llop", "pala")).toEqual(["present", "absent", "absent", "present"]);
  });

  it("never marks a letter past the end of the word as in the right place", () => {
    // Answer "pau" is 3 letters; the guess's 4th and 5th letters are past its end.
    expect(markGuess("paupa", "pau")).toEqual(["correct", "correct", "correct", "absent", "absent"]);
    expect(markGuess("xxxxp", "pala")).toEqual(["absent", "absent", "absent", "absent", "present"]);
  });

  it("has daily words that are all real words of 4 to 8 letters", async () => {
    for (const locale of routing.locales) {
      const words = await dictionary(locale);
      const alphabet = new Set(ALPHABETS[locale]);
      for (const answer of NEWSPEAK_ANSWERS[locale]) {
        expect(answer.length).toBeGreaterThanOrEqual(4);
        expect(answer.length).toBeLessThanOrEqual(8);
        expect([...answer].every((letter) => alphabet.has(letter))).toBe(true);
        expect(words.has(answer), `${locale}: ${answer}`).toBe(true);
      }
      expect(new Set(NEWSPEAK_ANSWERS[locale]).size).toBe(NEWSPEAK_ANSWERS[locale].length);
    }
  });

  it("has a QWERTY keyboard with every letter of each language once", () => {
    for (const locale of routing.locales) {
      const keys = KEYBOARDS[locale].join("");
      expect(KEYBOARDS[locale][0]).toBe("qwertyuiop");
      expect([...keys].sort()).toEqual([...ALPHABETS[locale]].sort());
    }
  });

  it("goes through every daily word before repeating one", () => {
    const words = NEWSPEAK_ANSWERS.en;
    const seen = new Set<string>();
    const start = Date.UTC(2026, 11, 10);
    for (let i = 0; i < words.length; i++) {
      const d = new Date(start + i * 86_400_000).toISOString().slice(0, 10);
      seen.add(newspeak.puzzle(day(d), "en", seedFor).answer);
    }
    expect(seen.size).toBe(words.length);
  });

  it("gives everyone the same daily word, and each language its own", () => {
    const a = newspeak.puzzle(day("2026-12-10"), "ca", seedFor);
    expect(newspeak.puzzle(day("2026-12-10"), "ca", seedFor)).toEqual(a);
    expect(NEWSPEAK_ANSWERS.ca).toContain(a.answer);
    expect(NEWSPEAK_ANSWERS.en).toContain(newspeak.puzzle(day("2026-12-10"), "en", seedFor).answer);
  });

  it("checks a guess's letters, length and dictionary", async () => {
    expect(newspeak.parseMove("Pàrtit")).toBe("partit");
    expect(moveError(() => newspeak.parseMove("abc"))).toBe("length");
    // Longer guesses pass here; play() refuses them in a game of 4 to 8 letters.
    expect(newspeak.parseMove("abcdefghi")).toBe("abcdefghi");
    expect(moveError(() => newspeak.parseMove("a".repeat(ANY_LENGTH_LIMIT + 1)))).toBe("length");
    expect(moveError(() => newspeak.parseMove("ab1d"))).toBe("letters_only");
    await expect(checkMove("newspeak", "zzzzq", "en")).rejects.toThrow("not_a_word");
    await expect(checkMove("newspeak", "party", "en")).resolves.toBeUndefined();
    await expect(checkMove("newspeak", "revolution", "en")).resolves.toBeUndefined();
    await expect(checkMove("newspeak", "zzzzqzzzzq", "en")).rejects.toThrow("not_a_word");
    // Practice of any length takes the famous long words, even the silly ones.
    for (const [word, locale] of [
      ["pneumonoultramicroscopicsilicovolcanoconiosis", "en"],
      ["supercalifragilisticexpialidocious", "en"],
      ["electrodomestico", "es"],
      ["esternocleidomastoideo", "es"],
      ["anticonstitucionalment", "ca"],
      ["otorinolaringoleg", "ca"],
    ] as const) {
      expect(newspeak.parseMove(word)).toBe(word);
      await expect(checkMove("newspeak", word, locale)).resolves.toBeUndefined();
    }
  }, 30_000); // The lists of long words take a few seconds to load.

  it("refuses guesses over 8 letters unless the practice is of any length", () => {
    const daily = newspeak.puzzle(day("2026-12-10"), "en", seedFor);
    expect(daily.maxLetters).toBe(MAX_LETTERS);
    expect(moveError(() => newspeak.play(daily, ["revolution"]))).toBe("length");
    expect(newspeak.play(daily, []).view.maxLetters).toBe(MAX_LETTERS);

    const open = newspeak.puzzle({ kind: "practice", id: "long-1", anyLength: true }, "en", seedFor);
    expect(open.maxLetters).toBeNull();
    expect(newspeak.play(open, ["revolution"]).view).toMatchObject({ maxLetters: null });
  });

  it("deals long words as well as short ones in a practice of any length", () => {
    const answers = Array.from(
      { length: 200 },
      (_, i) => newspeak.puzzle({ kind: "practice", id: `any-${i}`, anyLength: true }, "es", seedFor).answer,
    );
    const long = answers.filter((answer) => answer.length > MAX_LETTERS);
    expect(long.length).toBeGreaterThan(50);
    expect(long.length).toBeLessThan(150);
    for (const answer of answers) {
      expect([...NEWSPEAK_ANSWERS.es, ...NEWSPEAK_LONG_ANSWERS.es]).toContain(answer);
    }
    // Asking for any length gives another puzzle than the same id without it.
    const plain = newspeak.puzzle(practice("same"), "es", seedFor);
    expect(plain.maxLetters).toBe(MAX_LETTERS);
  });

  it("has long answers that are real long words of their language", async () => {
    for (const locale of routing.locales) {
      const words = await longDictionary(locale);
      const alphabet = new Set(ALPHABETS[locale]);
      expect(NEWSPEAK_LONG_ANSWERS[locale].length).toBeGreaterThanOrEqual(40);
      for (const answer of NEWSPEAK_LONG_ANSWERS[locale]) {
        expect(answer.length).toBeGreaterThan(MAX_LETTERS);
        expect([...answer].every((letter) => alphabet.has(letter))).toBe(true);
        expect(words.has(answer), `${locale}: ${answer}`).toBe(true);
      }
      expect(new Set(NEWSPEAK_LONG_ANSWERS[locale]).size).toBe(NEWSPEAK_LONG_ANSWERS[locale].length);
    }
  });

  it("is won with the word, lost after 8 guesses, and only then reveals it", () => {
    const puzzle = { answer: "party", maxLetters: 8 };
    const playing = newspeak.play(puzzle, ["power"]);
    expect(playing).toMatchObject({ status: "playing", score: null, view: { answer: null } });

    expect(newspeak.play(puzzle, ["power", "party"])).toMatchObject({
      status: "won",
      score: 2,
      view: { answer: "party" },
    });
    const lost = newspeak.play(puzzle, new Array(NEWSPEAK_GUESSES).fill("power"));
    expect(lost).toMatchObject({ status: "lost", score: null, view: { answer: "party" } });
    expect(moveError(() => newspeak.play(puzzle, ["party", "power"]))).toBe("finished");
  });
});

describe("The Interrogation", () => {
  const ask = (n: number): InterrogationMove => ({ kind: "above", n });
  const accuse = (n: number): InterrogationMove => ({ kind: "accuse", n });

  it("zooms the bar in on the numbers that could still be it", () => {
    expect(zoomWindow(suspicion([]))).toEqual({ from: 1, to: HIGHEST });
    // Above 500? No. Above 250? Yes. The number is 251–500, or anywhere if one was a lie.
    const turns = interrogation.play({ secret: 300, lieAt: 20 }, [ask(500), ask(250)]).view.turns;
    expect(zoomWindow(suspicion(turns))).toEqual({ from: 1, to: HIGHEST });
    // Two more answers rule the far ends out even with a lie.
    const narrowed = interrogation.play({ secret: 300, lieAt: 20 }, [ask(500), ask(250), ask(400), ask(260), ask(450), ask(255)])
      .view.turns;
    const view = zoomWindow(suspicion(narrowed));
    expect(view.from).toBeGreaterThan(200);
    expect(view.to).toBeLessThan(500);
    expect(view.from).toBeLessThanOrEqual(256);
    expect(view.to).toBeGreaterThanOrEqual(400);
  });

  it("marks round numbers along the bar, more of them as it zooms in", () => {
    expect(axisTicks(1, 1000)).toEqual([200, 400, 600, 800, 1000]);
    expect(axisTicks(1, 500)).toEqual([100, 200, 300, 400, 500]);
    expect(axisTicks(250, 500)).toEqual([250, 300, 350, 400, 450, 500]);
    expect(axisTicks(470, 530)).toEqual([470, 480, 490, 500, 510, 520, 530]);
    expect(axisTicks(598, 603)).toEqual([598, 599, 600, 601, 602, 603]);
  });

  it("lies on exactly one question, and never about an accusation", () => {
    const puzzle = { secret: 600, lieAt: 2 };
    const { view } = interrogation.play(puzzle, [ask(500), ask(700), ask(550), accuse(601)]);
    expect(view.turns.map((t) => t.answer)).toEqual([true, true, true, false]);
    // The second answer was the lie: 600 is not above 700.
  });

  it("reveals the secret and the lie only once the game is over", () => {
    const puzzle = { secret: 600, lieAt: 2 };
    const playing = interrogation.play(puzzle, [ask(500), ask(700)]);
    expect(playing.view.secret).toBeNull();
    expect(playing.view.turns.some((t) => "lie" in t)).toBe(false);

    const won = interrogation.play(puzzle, [ask(500), ask(700), accuse(600)]);
    expect(won).toMatchObject({ status: "won", score: 3, view: { secret: 600 } });
    expect(won.view.turns[1]).toMatchObject({ lie: true });
  });

  it("is lost after 20 turns without the right accusation", () => {
    const puzzle = { secret: 600, lieAt: 1 };
    const moves = new Array(INTERROGATION_TURNS).fill(accuse(1));
    expect(interrogation.play(puzzle, moves)).toMatchObject({ status: "lost", view: { secret: 600 } });
    expect(moveError(() => interrogation.play(puzzle, [...moves, accuse(600)]))).toBe("finished");
  });

  it("checks the numbers asked about", () => {
    expect(interrogation.parseMove({ kind: "above", n: 999 })).toEqual(ask(999));
    expect(moveError(() => interrogation.parseMove({ kind: "above", n: HIGHEST }))).toBe(
      "out_of_range",
    );
    expect(moveError(() => interrogation.parseMove({ kind: "accuse", n: 0 }))).toBe("out_of_range");
    expect(moveError(() => interrogation.parseMove({ kind: "above", n: 2.5 }))).toBe("invalid");
  });

  it("shades each number by how many answers it contradicts", () => {
    const runs = suspicion([
      { kind: "above", n: 500, answer: true },
      { kind: "above", n: 700, answer: false },
      { kind: "accuse", n: 600, answer: false },
    ]);
    expect(runs).toEqual([
      { from: 1, to: 500, count: 1 },
      { from: 501, to: 599, count: 0 },
      { from: 600, to: 600, count: 2 },
      { from: 601, to: 700, count: 0 },
      { from: 701, to: 1000, count: 1 },
    ]);
  });

  it("picks a secret and a lie within range", () => {
    for (let i = 0; i < 50; i++) {
      const puzzle = interrogation.puzzle(practice(`p${i}`), "en", seedFor);
      expect(puzzle.secret).toBeGreaterThanOrEqual(1);
      expect(puzzle.secret).toBeLessThanOrEqual(HIGHEST);
      expect(puzzle.lieAt).toBeGreaterThanOrEqual(1);
    }
  });
});

describe("The Five-Year Plan", () => {
  /** Finds a way to meet the quota, to show it can be met. */
  function solve(numbers: number[], target: number): boolean {
    if (numbers.includes(target)) return true;
    for (let i = 0; i < numbers.length; i++) {
      for (let j = 0; j < numbers.length; j++) {
        if (i === j) continue;
        for (const op of ["+", "-", "*", "/"] as const) {
          const r = apply(numbers[i], op, numbers[j]);
          if (r === null) continue;
          const rest = numbers.filter((_, k) => k !== i && k !== j);
          if (solve([...rest, r], target)) return true;
        }
      }
    }
    return false;
  }

  it("always deals six numbers and a quota between 101 and 999 that can be met", () => {
    for (let i = 0; i < 25; i++) {
      const { numbers, target } = quota.puzzle(practice(`q${i}`), "en", seedFor);
      expect(numbers).toHaveLength(6);
      expect(target).toBeGreaterThanOrEqual(101);
      expect(target).toBeLessThanOrEqual(999);
      expect(numbers).not.toContain(target);
      expect(oneStep(numbers).has(target)).toBe(false);
      expect(solve(numbers, target)).toBe(true);
    }
  });

  it("is the same puzzle for everyone on a day", () => {
    expect(generateQuota(seededRandom("a"))).toEqual(generateQuota(seededRandom("a")));
  });

  const puzzle = { numbers: [100, 7, 3, 2, 5, 1], target: 703 };
  const combine = (a: number, op: "+" | "-" | "*" | "/", b: number): QuotaMove => ({
    kind: "combine",
    a,
    op,
    b,
  });

  it("replaces two numbers with their result, and wins on the quota", () => {
    const step = quota.play(puzzle, [combine(0, "*", 1)]);
    expect(step.view.tiles.map((t) => t.value)).toEqual([3, 2, 5, 1, 700]);
    expect(step.status).toBe("playing");

    const won = quota.play(puzzle, [combine(0, "*", 1), combine(6, "+", 2)]);
    expect(won).toMatchObject({ status: "won", score: 0, view: { best: 703 } });
  });

  it("allows only whole, positive results", () => {
    expect(moveError(() => quota.play(puzzle, [combine(1, "/", 2)]))).toBe("not_whole");
    expect(moveError(() => quota.play(puzzle, [combine(2, "-", 1)]))).toBe("not_positive");
    expect(moveError(() => quota.play(puzzle, [combine(0, "+", 0)]))).toBe("invalid");
    expect(moveError(() => quota.play(puzzle, [combine(0, "+", 42)]))).toBe("invalid");
  });

  it("undoes and resets steps", () => {
    const undone = quota.play(puzzle, [combine(0, "*", 1), { kind: "undo" }]);
    expect(undone.view.tiles.map((t) => t.value)).toEqual(puzzle.numbers);
    expect(undone.view.steps).toEqual([]);

    const reset = quota.play(puzzle, [combine(0, "*", 1), combine(2, "+", 3), { kind: "reset" }]);
    expect(reset.view.tiles.map((t) => t.value)).toEqual(puzzle.numbers);
    expect(moveError(() => quota.play(puzzle, [{ kind: "undo" }]))).toBe("nothing_to_undo");
  });

  it("scores a report by how far its closest figure is from the quota", () => {
    const reported = quota.play(puzzle, [combine(0, "*", 1), { kind: "submit" }]);
    expect(reported).toMatchObject({ status: "lost", score: 3, view: { best: 700 } });
    expect(moveError(() => quota.play(puzzle, [{ kind: "submit" }, { kind: "undo" }]))).toBe(
      "finished",
    );
  });

  describe("with the extra operators", () => {
    const extra = { ...puzzle, extra: true };
    const real = (a: number, op: "+" | "-" | "*" | "/" | "^" | "root" | "log", b: number): QuotaMove => ({
      kind: "combine",
      a,
      op,
      b,
    });
    const fn = (a: number, f: "sqrt" | "cbrt" | "square" | "ln" | "log10" | "factorial"): QuotaMove => ({
      kind: "apply",
      a,
      fn: f,
    });

    it("are dealt only to a practice game that asks for them", () => {
      expect(quota.puzzle({ kind: "practice", id: "x1", extraOps: true }, "en", seedFor).extra).toBe(true);
      expect(quota.puzzle(practice("x1"), "en", seedFor).extra).toBeUndefined();
      expect(quota.puzzle(day("2026-12-10"), "en", seedFor).extra).toBeUndefined();
      expect(quota.play(extra, []).view.extra).toBe(true);
      expect(quota.play(puzzle, []).view.extra).toBe(false);
    });

    it("are refused in a game without them", () => {
      expect(moveError(() => quota.play(puzzle, [real(4, "^", 3)]))).toBe("invalid");
      expect(moveError(() => quota.play(puzzle, [fn(0, "sqrt")]))).toBe("invalid");
    });

    it("work on real numbers, decimals and negatives included", () => {
      expect(applyReal(7, "/", 2)).toBe(3.5);
      expect(applyReal(2, "-", 7)).toBe(-5);
      expect(applyReal(2, "^", 10)).toBe(1024);
      expect(applyReal(16, "root", 4)).toBe(2);
      expect(applyReal(-27, "root", 3)).toBe(-3);
      expect(applyReal(8, "log", 2)).toBe(3);
      expect(applyReal(1000, "log", 10)).toBe(3);
      expect(applyFunction(2, "sqrt")).toBeCloseTo(1.41421356);
      expect(applyFunction(-8, "cbrt")).toBe(-2);
      expect(applyFunction(5, "factorial")).toBe(120);
      expect(applyFunction(100, "log10")).toBe(2);
    });

    it("say why an operation has no result", () => {
      expect(applyReal(1, "/", 0)).toBe("not_real");
      expect(applyFunction(-4, "sqrt")).toBe("not_real");
      expect(applyFunction(0, "ln")).toBe("not_real");
      expect(applyReal(8, "log", 1)).toBe("not_real");
      expect(applyReal(-16, "root", 2)).toBe("not_real");
      expect(applyReal(-2, "^", 0.5)).toBe("not_real");
      expect(applyReal(100, "^", 100)).toBe("too_large");
      expect(applyFunction(21, "factorial")).toBe("factorial");
      expect(applyFunction(2.5, "factorial")).toBe("factorial");
      // ln 1 = 0 becomes tile 6; dividing by it has no result.
      expect(moveError(() => quota.play(extra, [fn(5, "ln"), real(0, "/", 6)]))).toBe("not_real");
    });

    it("round a hair's breadth to the whole number, so √2 squared is 2", () => {
      // 2 is tile 3; √2 becomes tile 6, and squared tile 7.
      const played = quota.play(extra, [fn(3, "sqrt"), fn(6, "square")]);
      expect(played.view.tiles.map((t) => t.value)).toContain(2);
      expect(played.view.steps.map((step) => step.result)).toEqual([Math.SQRT2, 2]);
    });

    it("win on the quota and score a report to the decimal", () => {
      // 100 × 7 = 700; 3! = 6; 700 + 6 = 706; 2 + 1 = 3; 706 − 3 = 703.
      const won = quota.play(extra, [
        real(0, "*", 1),
        fn(2, "factorial"),
        real(6, "+", 7),
        real(3, "+", 5),
        real(8, "-", 9),
      ]);
      expect(won).toMatchObject({ status: "won", score: 0 });

      // 100 × 7 = 700; 5 ÷ 2 = 2.5; 700 + 2.5 = 702.5.
      const reported = quota.play(extra, [real(0, "*", 1), real(4, "/", 3), real(6, "+", 7), { kind: "submit" }]);
      expect(reported.view.best).toBe(702.5);
      expect(reported.score).toBe(0.5);
    });

    it("show decimals to four places at most", () => {
      expect(formatQuota(3)).toBe("3");
      expect(formatQuota(3.5)).toBe("3.5");
      expect(formatQuota(Math.SQRT2)).toBe("1.4142…");
      expect(formatQuota(-5)).toBe("-5");
    });
  });
});
