import type { Locale } from "@/i18n/routing";
import { puzzleNumber } from "./day";
import { normalizeWord } from "./letters";
import { NEWSPEAK_ANSWERS } from "./newspeak-answers";
import { NEWSPEAK_LONG_ANSWERS } from "./newspeak-long-answers";
import { seededRandom } from "./random";
import { MoveError, sourceKey, type Game } from "./types";

/**
 * Newspeak: guess the word in 8 tries, without being told how long it is
 * (4 to 8 letters). Each letter of a guess is marked as in Wordle: in the
 * right place, elsewhere in the word, or not in it. A letter past the end of
 * the word can only be "elsewhere" or "not in it", which is how the length
 * gives itself away.
 *
 * A practice game can also be of any length: the word may then be longer
 * than 8 letters, and so may the guesses.
 */
export const NEWSPEAK_GUESSES = 8;
export const MIN_LETTERS = 4;
export const MAX_LETTERS = 8;
/**
 * The longest guess any game takes: past every word in the dictionaries,
 * whose longest is pneumonoultramicroscopicsilicovolcanoconiosis (45).
 */
export const ANY_LENGTH_LIMIT = 60;

export type Mark = "correct" | "present" | "absent";
export type NewspeakPuzzle = {
  answer: string;
  /** The longest guess allowed, or null in a practice game of any length. */
  maxLetters: number | null;
};
export type NewspeakView = {
  guesses: { word: string; marks: Mark[] }[];
  maxGuesses: number;
  /** The longest guess allowed, or null when any length goes. */
  maxLetters: number | null;
  /** Only once the game is over. */
  answer: string | null;
};

/** Marks a guess against the answer, counting repeated letters as Wordle does. */
export function markGuess(guess: string, answer: string): Mark[] {
  const g = [...guess];
  const a = [...answer];
  const marks: Mark[] = g.map(() => "absent");
  const left = new Map<string, number>();

  for (let i = 0; i < a.length; i++) {
    if (g[i] === a[i]) marks[i] = "correct";
    else left.set(a[i], (left.get(a[i]) ?? 0) + 1);
  }
  for (let i = 0; i < g.length; i++) {
    if (marks[i] === "correct") continue;
    const n = left.get(g[i]) ?? 0;
    if (n > 0) {
      marks[i] = "present";
      left.set(g[i], n - 1);
    }
  }
  return marks;
}

const dictionaries = new Map<Locale, Promise<Set<string>>>();
const longDictionaries = new Map<Locale, Promise<Set<string>>>();

/**
 * The language's words of 9 letters or more, loaded once per server process
 * and only by a practice game of any length: the daily game never needs them.
 */
export function longDictionary(locale: Locale) {
  let loaded = longDictionaries.get(locale);
  if (!loaded) {
    const file =
      locale === "ca"
        ? import("./words/long/ca.json")
        : locale === "es"
          ? import("./words/long/es.json")
          : import("./words/long/en.json");
    loaded = file.then((m) => new Set((m.default as string).split("\n")));
    longDictionaries.set(locale, loaded);
  }
  return loaded;
}

/** Whether a word is in the language's dictionaries, of whatever length. */
export async function isWord(word: string, locale: Locale) {
  return (await (word.length > MAX_LETTERS ? longDictionary(locale) : dictionary(locale))).has(word);
}

/** The language's dictionary of 4 to 8 letters, loaded once per server process. */
export function dictionary(locale: Locale) {
  let loaded = dictionaries.get(locale);
  if (!loaded) {
    const file =
      locale === "ca"
        ? import("./words/ca.json")
        : locale === "es"
          ? import("./words/es.json")
          : import("./words/en.json");
    loaded = file.then((m) => new Set((m.default as string).split("\n")));
    dictionaries.set(locale, loaded);
  }
  return loaded;
}

export const newspeak: Game<NewspeakPuzzle, string, NewspeakView> = {
  slug: "newspeak",
  maxMoves: NEWSPEAK_GUESSES,

  puzzle(source, locale, seedFor) {
    const words = NEWSPEAK_ANSWERS[locale];
    if (source.kind === "practice") {
      const random = seededRandom(seedFor(sourceKey(source)));
      if (source.anyLength) {
        // Half the time a long word, so that the length really is open.
        const list = random.next() < 0.5 ? NEWSPEAK_LONG_ANSWERS[locale] : words;
        return { answer: random.pick(list), maxLetters: null };
      }
      return { answer: random.pick(words), maxLetters: MAX_LETTERS };
    }
    // Every word once, in a secret order, before the list starts over.
    const index = Math.max(0, puzzleNumber(source.day) - 1);
    const round = Math.floor(index / words.length);
    const order = seededRandom(seedFor(`daily-order:${locale}:${round}`)).shuffle(words);
    return { answer: order[index % words.length], maxLetters: MAX_LETTERS };
  },

  parseMove(raw) {
    if (typeof raw !== "string") throw new MoveError("invalid");
    const word = normalizeWord(raw);
    if (!/^[a-zçñ]+$/.test(word)) throw new MoveError("letters_only");
    if (word.length < MIN_LETTERS || word.length > ANY_LENGTH_LIMIT) throw new MoveError("length");
    return word;
  },

  async checkMove(word, locale) {
    if (!(await isWord(word, locale))) throw new MoveError("not_a_word");
  },

  play({ answer, maxLetters }, moves) {
    if (maxLetters !== null && moves.some((word) => word.length > maxLetters)) {
      throw new MoveError("length");
    }
    const guesses = moves.map((word) => ({ word, marks: markGuess(word, answer) }));
    const won = moves.includes(answer);
    if (won && moves.indexOf(answer) !== moves.length - 1) throw new MoveError("finished");
    if (moves.length > NEWSPEAK_GUESSES) throw new MoveError("finished");
    const status = won ? "won" : moves.length === NEWSPEAK_GUESSES ? "lost" : "playing";
    return {
      status,
      score: won ? moves.length : null,
      view: {
        guesses,
        maxGuesses: NEWSPEAK_GUESSES,
        maxLetters,
        answer: status === "playing" ? null : answer,
      },
    };
  },
};
