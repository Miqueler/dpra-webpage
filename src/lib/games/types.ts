import type { Locale } from "@/i18n/routing";

export type GameStatus = "playing" | "won" | "lost";

/**
 * Which puzzle: the one for a day, or a practice puzzle with its own id.
 * `anyLength` asks a practice Newspeak for a word of any length, and
 * `extraOps` a practice Five-Year Plan for the extra operators.
 */
export type PuzzleSource =
  | { kind: "daily"; day: string }
  | { kind: "practice"; id: string; anyLength?: boolean; extraOps?: boolean };

/** Turns a key into a secret seed: puzzleSeed() on the server, a stand-in in tests. */
export type SeedFor = (key: string) => string;

export function sourceKey(source: PuzzleSource) {
  if (source.kind === "daily") return `daily:${source.day}`;
  return source.anyLength ? `practice-any:${source.id}` : `practice:${source.id}`;
}

/** A move the rules do not allow. `code` is translated on the page. */
export class MoveError extends Error {
  constructor(public code: string) {
    super(code);
  }
}

/**
 * A daily game. The server rebuilds a game from its puzzle and the moves made
 * so far every time, so the moves are all that is ever stored.
 */
export type Game<Puzzle, Move, View> = {
  slug: string;
  /** Moves a game may hold, as a guard on what is stored. */
  maxMoves: number;
  puzzle: (source: PuzzleSource, locale: Locale, seedFor: SeedFor) => Puzzle;
  /** Checks a move's shape. Throws MoveError. */
  parseMove: (raw: unknown) => Move;
  /** Checks a new move against things play() does not know, such as the dictionary. */
  checkMove?: (move: Move, locale: Locale) => Promise<void>;
  /** Replays the moves. Throws MoveError if one is not allowed. */
  play: (puzzle: Puzzle, moves: Move[]) => { status: GameStatus; score: number | null; view: View };
};
