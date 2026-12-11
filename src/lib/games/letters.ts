import type { Locale } from "@/i18n/routing";

/** The letters of each language's keyboard; ç and ñ are letters of their own. */
export const ALPHABETS: Record<Locale, string> = {
  ca: "abcdefghijklmnopqrstuvwxyzç",
  es: "abcdefghijklmnñopqrstuvwxyz",
  en: "abcdefghijklmnopqrstuvwxyz",
};

/** Lowercase, without accents, keeping ç and ñ; "l·l" becomes "ll". */
export function normalizeWord(word: string) {
  return word
    .trim()
    .toLowerCase()
    .replace(/·/g, "")
    .replace(/ñ/g, "\u0000")
    .replace(/ç/g, "\u0001")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/\u0000/g, "ñ")
    .replace(/\u0001/g, "ç");
}

/**
 * Each language's keyboard, row by row, as on a QWERTY keyboard: Spanish
 * keyboards have ñ after l, and Catalan ones put ç in the same row.
 */
export const KEYBOARDS: Record<Locale, [string, string, string]> = {
  ca: ["qwertyuiop", "asdfghjklç", "zxcvbnm"],
  es: ["qwertyuiop", "asdfghjklñ", "zxcvbnm"],
  en: ["qwertyuiop", "asdfghjkl", "zxcvbnm"],
};
