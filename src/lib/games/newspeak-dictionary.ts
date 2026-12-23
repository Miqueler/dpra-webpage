import "server-only";
import type { Locale } from "@/i18n/routing";
import { MAX_LETTERS } from "./newspeak";
import { loadWordList } from "./word-list";

/**
 * Newspeak's dictionary lookups, split out of newspeak.ts (server-only) —
 * see newspeak.ts for why. Imported only from src/lib/games/server.ts,
 * which is itself server-only and never reachable from a client component.
 */

const dictionaries = new Map<Locale, Promise<Set<string>>>();
const longDictionaries = new Map<Locale, Promise<Set<string>>>();

/** The language's dictionary of 4 to 8 letters, loaded once per server process. */
export function dictionary(locale: Locale) {
  let loaded = dictionaries.get(locale);
  if (!loaded) {
    loaded = loadWordList(`/words/${locale}.json`).then((text) => new Set(text.split("\n")));
    dictionaries.set(locale, loaded);
  }
  return loaded;
}

/**
 * The language's words of 9 letters or more, loaded once per server process
 * and only by a practice game of any length: the daily game never needs them.
 */
export function longDictionary(locale: Locale) {
  let loaded = longDictionaries.get(locale);
  if (!loaded) {
    loaded = loadWordList(`/words/long/${locale}.json`).then((text) => new Set(text.split("\n")));
    longDictionaries.set(locale, loaded);
  }
  return loaded;
}

/** Whether a word is in the language's dictionaries, of whatever length. */
export async function isWord(word: string, locale: Locale) {
  return (await (word.length > MAX_LETTERS ? longDictionary(locale) : dictionary(locale))).has(word);
}
