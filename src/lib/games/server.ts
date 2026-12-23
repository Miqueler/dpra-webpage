import "server-only";
import type { Locale } from "@/i18n/routing";
import { isWord } from "./newspeak-dictionary";
import { GAMES, type GameSlug } from "./registry";
import { puzzleSeed } from "./secret";
import { MoveError, type GameStatus, type PuzzleSource } from "./types";

export type GameState = { status: GameStatus; score: number | null; view: unknown };

/** The puzzle for a source, built from the server's secret. */
export function puzzleFor(slug: GameSlug, source: PuzzleSource, locale: Locale) {
  return GAMES[slug].puzzle(source, locale, (key) => puzzleSeed(slug, key));
}

/** Replays the moves made so far: what the player sees. */
export function replay(
  slug: GameSlug,
  source: PuzzleSource,
  locale: Locale,
  moves: unknown[],
): GameState {
  return GAMES[slug].play(puzzleFor(slug, source, locale), moves);
}

/**
 * A move's checkMove, for games whose rules module can't define it directly.
 * Newspeak's dictionary lookup needs node:fs (newspeak-dictionary.ts), which
 * can't live in newspeak.ts itself since that file is shared with client
 * components — this is the server-only counterpart to `GAMES[slug].checkMove`.
 */
export async function checkMove(slug: GameSlug, move: unknown, locale: Locale) {
  await GAMES[slug].checkMove?.(move, locale);
  if (slug === "newspeak" && !(await isWord(move as string, locale))) throw new MoveError("not_a_word");
}
