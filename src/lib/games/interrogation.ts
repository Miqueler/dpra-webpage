import { seededRandom } from "./random";
import { MoveError, sourceKey, type Game } from "./types";

/**
 * The Interrogation: find the dissident's number, from 1 to 1000. Ask the
 * informant "is it higher than X?"; they answer yes or no, and lie at most
 * once. An accusation ("it is X") is always answered truthfully. Every
 * question and every accusation costs one of 20 turns.
 *
 * With one lie, 1000 numbers can always be pinned down in 14 questions
 * (Ulam's game), so 20 turns leave room for an accusation or two.
 */
export const LOWEST = 1;
export const HIGHEST = 1000;
export const INTERROGATION_TURNS = 20;
/** The informant's lie, if any, falls on one of the first this-many questions. */
export const LIE_WINDOW = 12;

export type InterrogationMove = { kind: "above" | "accuse"; n: number };
export type InterrogationPuzzle = { secret: number; lieAt: number };
export type InterrogationView = {
  turns: { kind: "above" | "accuse"; n: number; answer: boolean; lie?: boolean }[];
  maxTurns: number;
  /** Only once the game is over. */
  secret: number | null;
};

/**
 * For every number, how many answers it contradicts, as runs of numbers with
 * the same count. A number contradicting two or more cannot be the secret.
 * Uses only the questions and answers, which the player already has.
 */
export function suspicion(turns: InterrogationView["turns"]) {
  const counts = new Array<number>(HIGHEST + 1).fill(0);
  for (const turn of turns) {
    for (let x = LOWEST; x <= HIGHEST; x++) {
      if (turn.kind === "above" && x > turn.n !== turn.answer) counts[x] += 1;
      // Accusations are answered truthfully.
      if (turn.kind === "accuse" && !turn.answer && x === turn.n) counts[x] += 2;
    }
  }
  const runs: { from: number; to: number; count: number }[] = [];
  for (let x = LOWEST; x <= HIGHEST; x++) {
    const count = Math.min(counts[x], 2);
    const last = runs[runs.length - 1];
    if (last && last.count === count) last.to = x;
    else runs.push({ from: x, to: x, count });
  }
  return runs;
}

/**
 * The stretch of numbers the bar should show: from the lowest to the highest
 * that could still be the number (even with a lie), with a little room on
 * each side, so the bar zooms in as the suspects narrow down.
 */
export function zoomWindow(runs: ReturnType<typeof suspicion>) {
  const open = runs.filter((run) => run.count < 2);
  if (open.length === 0) return { from: LOWEST, to: HIGHEST };
  const low = open[0].from;
  const high = open[open.length - 1].to;
  const room = Math.max(2, Math.ceil((high - low + 1) * 0.06));
  return { from: Math.max(LOWEST, low - room), to: Math.min(HIGHEST, high + room) };
}

/**
 * Round numbers to label a stretch of the bar with: about five of them, a
 * step of 1, 2 or 5 times a power of ten, so 1 to 1000 reads 200, 400… and
 * 250 to 500 reads 300, 350, 400…
 */
export function axisTicks(from: number, to: number) {
  const rough = Math.max(1, (to - from) / 5);
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough * 0.75) ?? 10 * power;
  const ticks: number[] = [];
  for (let n = Math.ceil(from / step) * step; n <= to; n += step) ticks.push(n);
  return ticks;
}

export const interrogation: Game<InterrogationPuzzle, InterrogationMove, InterrogationView> = {
  slug: "interrogation",
  maxMoves: INTERROGATION_TURNS,

  puzzle(source, _locale, seedFor) {
    const random = seededRandom(seedFor(sourceKey(source)));
    return { secret: random.int(LOWEST, HIGHEST), lieAt: random.int(1, LIE_WINDOW) };
  },

  parseMove(raw) {
    const move = raw as Partial<InterrogationMove> | null;
    if (!move || (move.kind !== "above" && move.kind !== "accuse")) throw new MoveError("invalid");
    const n = move.n;
    if (typeof n !== "number" || !Number.isInteger(n)) throw new MoveError("invalid");
    const max = move.kind === "above" ? HIGHEST - 1 : HIGHEST;
    if (n < LOWEST || n > max) throw new MoveError("out_of_range");
    return { kind: move.kind, n };
  },

  play({ secret, lieAt }, moves) {
    if (moves.length > INTERROGATION_TURNS) throw new MoveError("finished");
    const turns: InterrogationView["turns"] = [];
    let questions = 0;
    let won = false;

    for (const move of moves) {
      if (won) throw new MoveError("finished");
      if (move.kind === "accuse") {
        won = move.n === secret;
        turns.push({ kind: "accuse", n: move.n, answer: won });
      } else {
        questions += 1;
        const lie = questions === lieAt;
        turns.push({ kind: "above", n: move.n, answer: secret > move.n !== lie, lie });
      }
    }

    const status = won ? "won" : moves.length === INTERROGATION_TURNS ? "lost" : "playing";
    const over = status !== "playing";
    return {
      status,
      score: won ? moves.length : null,
      view: {
        // Which answer was the lie stays hidden until the game is over.
        turns: turns.map(({ lie, ...turn }) => (over && lie ? { ...turn, lie } : turn)),
        maxTurns: INTERROGATION_TURNS,
        secret: over ? secret : null,
      },
    };
  },
};
