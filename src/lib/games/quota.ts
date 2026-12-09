import { seededRandom, type Random } from "./random";
import { MoveError, sourceKey, type Game } from "./types";

/**
 * The Five-Year Plan: meet the production quota by combining six numbers with
 * + − × ÷. Combining two numbers replaces them with the result; only whole,
 * positive results are allowed. Steps can be undone. Meeting the quota
 * exactly wins; otherwise the citizen reports their closest figure, and the
 * score is how far off it was.
 */
export const LARGE_NUMBERS = [25, 50, 75, 100] as const;
export const QUOTA_MIN = 101;
export const QUOTA_MAX = 999;
/** Steps, undos included, a game may hold. */
export const QUOTA_MAX_MOVES = 300;

export type Operator = "+" | "-" | "*" | "/";
export type QuotaMove =
  | { kind: "combine"; a: number; op: Operator; b: number }
  | { kind: "undo" }
  | { kind: "reset" }
  | { kind: "submit" };
export type QuotaPuzzle = { numbers: number[]; target: number };
export type Tile = { id: number; value: number };
export type QuotaView = {
  numbers: number[];
  target: number;
  /** The numbers still on the table. Ids 0–5 are the starting numbers. */
  tiles: Tile[];
  steps: { a: number; op: Operator; b: number; result: number }[];
  /** The figure reported: the target when met, else the closest one. */
  best: number | null;
};

export function apply(a: number, op: Operator, b: number): number | null {
  if (op === "+") return a + b;
  if (op === "*") return a * b;
  if (op === "-") return a > b ? a - b : null;
  return b !== 0 && a % b === 0 ? a / b : null;
}

/** Every result of combining two of the numbers once. */
export function oneStep(numbers: number[]) {
  const results = new Set<number>();
  for (let i = 0; i < numbers.length; i++) {
    for (let j = 0; j < numbers.length; j++) {
      if (i === j) continue;
      for (const op of ["+", "-", "*", "/"] as const) {
        const r = apply(numbers[i], op, numbers[j]);
        if (r !== null) results.add(r);
      }
    }
  }
  return results;
}

/** Six numbers and a quota that can be met with them, but not in one step. */
export function generateQuota(random: Random): QuotaPuzzle {
  for (;;) {
    const largeCount = random.pick([0, 1, 1, 2, 2, 3]);
    const smalls = random.shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    const numbers = [
      ...random.shuffle(LARGE_NUMBERS).slice(0, largeCount),
      ...smalls.slice(0, 6 - largeCount),
    ];

    // Combine some of them at random; the last result is the quota.
    let pool = random.shuffle(numbers);
    const steps = random.int(3, 5);
    for (let i = 0; i < steps && pool.length > 1; i++) {
      const [a, b, ...rest] = pool;
      const [hi, lo] = a >= b ? [a, b] : [b, a];
      const results = (["+", "-", "*", "/"] as const)
        .map((op) => apply(hi, op, lo))
        .filter((r): r is number => r !== null && r !== hi && r !== lo);
      if (results.length === 0) break;
      pool = random.shuffle([random.pick(results), ...rest]);
    }
    const target = pool[0];
    if (
      target >= QUOTA_MIN &&
      target <= QUOTA_MAX &&
      !numbers.includes(target) &&
      !oneStep(numbers).has(target)
    ) {
      return { numbers: random.shuffle(numbers), target };
    }
  }
}

export const quota: Game<QuotaPuzzle, QuotaMove, QuotaView> = {
  slug: "quota",
  maxMoves: QUOTA_MAX_MOVES,

  puzzle(source, _locale, seedFor) {
    return generateQuota(seededRandom(seedFor(sourceKey(source))));
  },

  parseMove(raw) {
    const move = raw as Partial<Record<string, unknown>> | null;
    if (!move) throw new MoveError("invalid");
    if (move.kind === "undo" || move.kind === "reset" || move.kind === "submit") {
      return { kind: move.kind };
    }
    const { a, op, b } = move;
    if (
      move.kind !== "combine" ||
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      (op !== "+" && op !== "-" && op !== "*" && op !== "/")
    ) {
      throw new MoveError("invalid");
    }
    return { kind: "combine", a: a as number, op, b: b as number };
  },

  play({ numbers, target }, moves) {
    if (moves.length > QUOTA_MAX_MOVES) throw new MoveError("too_many_moves");
    const start = numbers.map((value, id) => ({ id, value }));
    let tiles: Tile[] = start;
    // Each step's board before it, for undo.
    const history: { tiles: Tile[]; step: QuotaView["steps"][number] }[] = [];
    let nextId = numbers.length;
    let status: "playing" | "won" | "lost" = "playing";
    let best: number | null = null;

    for (const move of moves) {
      if (status !== "playing") throw new MoveError("finished");
      if (move.kind === "undo") {
        const last = history.pop();
        if (!last) throw new MoveError("nothing_to_undo");
        tiles = last.tiles;
      } else if (move.kind === "reset") {
        history.length = 0;
        tiles = start;
      } else if (move.kind === "submit") {
        best = tiles.reduce(
          (closest, t) => (Math.abs(t.value - target) < Math.abs(closest - target) ? t.value : closest),
          tiles[0].value,
        );
        status = "lost";
      } else {
        const a = tiles.find((t) => t.id === move.a);
        const b = tiles.find((t) => t.id === move.b);
        if (!a || !b || a.id === b.id) throw new MoveError("invalid");
        const result = apply(a.value, move.op, b.value);
        if (result === null) {
          throw new MoveError(move.op === "-" ? "not_positive" : "not_whole");
        }
        history.push({ tiles, step: { a: a.value, op: move.op, b: b.value, result } });
        tiles = [
          ...tiles.filter((t) => t.id !== a.id && t.id !== b.id),
          { id: nextId++, value: result },
        ];
        if (result === target) {
          status = "won";
          best = target;
        }
      }
    }

    return {
      status,
      score: best === null ? null : Math.abs(best - target),
      view: { numbers, target, tiles, steps: history.map((h) => h.step), best },
    };
  },
};
