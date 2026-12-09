import "server-only";
import type { Locale } from "@/i18n/routing";
import { GAMES, type GameSlug } from "./registry";
import { puzzleSeed } from "./secret";
import type { GameStatus, PuzzleSource } from "./types";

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
