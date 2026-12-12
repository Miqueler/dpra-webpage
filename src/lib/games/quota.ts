import { seededRandom, type Random } from "./random";
import { MoveError, sourceKey, type Game } from "./types";

/**
 * The Five-Year Plan: meet the production quota by combining six numbers with
 * + − × ÷. Combining two numbers replaces them with the result; only whole,
 * positive results are allowed. Steps can be undone. Meeting the quota
 * exactly wins; otherwise the citizen reports their closest figure, and the
 * score is how far off it was.
 *
 * A practice game can switch on extra operators: powers, roots, logarithms
 * and factorials, on one number or two, and any real result, decimals and
 * negatives included.
 */
export const LARGE_NUMBERS = [25, 50, 75, 100] as const;
export const QUOTA_MIN = 101;
export const QUOTA_MAX = 999;
/** Steps, undos included, a game may hold. */
export const QUOTA_MAX_MOVES = 300;

/** The four operations every game has. */
export type Operator = "+" | "-" | "*" | "/";
/** Extra operations on two numbers: a to the b, the b-th root of a, log of a in base b. */
export type ExtraOperator = "^" | "root" | "log";
/** Extra operations on one number. */
export type QuotaFunction = "sqrt" | "cbrt" | "square" | "ln" | "log10" | "factorial";

export const OPERATORS: readonly Operator[] = ["+", "-", "*", "/"];
export const EXTRA_OPERATORS: readonly ExtraOperator[] = ["^", "root", "log"];
export const FUNCTIONS: readonly QuotaFunction[] = ["sqrt", "cbrt", "square", "ln", "log10", "factorial"];

export type QuotaMove =
  | { kind: "combine"; a: number; op: Operator | ExtraOperator; b: number }
  | { kind: "apply"; a: number; fn: QuotaFunction }
  | { kind: "undo" }
  | { kind: "reset" }
  | { kind: "submit" };
export type QuotaPuzzle = {
  numbers: number[];
  target: number;
  /** Whether the extra operators are allowed (practice only). */
  extra?: boolean;
};
export type Tile = { id: number; value: number };
export type QuotaStep =
  | { a: number; op: Operator | ExtraOperator; b: number; result: number }
  | { a: number; fn: QuotaFunction; result: number };
export type QuotaView = {
  numbers: number[];
  target: number;
  /** Whether the extra operators are allowed. */
  extra: boolean;
  /** The numbers still on the table. Ids 0–5 are the starting numbers. */
  tiles: Tile[];
  steps: QuotaStep[];
  /** The figure reported: the target when met, else the closest one. */
  best: number | null;
};

/** The largest number the extra operators may reach, so results stay exact enough. */
export const EXTRA_LIMIT = 1e12;
/** The largest number a factorial is taken of. */
export const FACTORIAL_LIMIT = 20;

export function apply(a: number, op: Operator, b: number): number | null {
  if (op === "+") return a + b;
  if (op === "*") return a * b;
  if (op === "-") return a > b ? a - b : null;
  return b !== 0 && a % b === 0 ? a / b : null;
}

/**
 * A result a hair away from a whole number is that number: √2 squared is 2,
 * not 2.0000000000000004.
 */
export function snap(x: number) {
  const whole = Math.round(x);
  return Math.abs(x - whole) <= 1e-9 * Math.max(1, Math.abs(x)) ? whole : x;
}

/** Why an extra operation has no result, as an error code. */
export type NoResult = "not_real" | "too_large" | "factorial";

function checked(x: number): number | NoResult {
  if (!Number.isFinite(x) || Number.isNaN(x)) return Number.isNaN(x) ? "not_real" : "too_large";
  const value = snap(x);
  return Math.abs(value) > EXTRA_LIMIT ? "too_large" : value === 0 ? 0 : value;
}

/** Two numbers combined with any operation, as real numbers. */
export function applyReal(a: number, op: Operator | ExtraOperator, b: number): number | NoResult {
  switch (op) {
    case "+":
      return checked(a + b);
    case "-":
      return checked(a - b);
    case "*":
      return checked(a * b);
    case "/":
      return b === 0 ? "not_real" : checked(a / b);
    case "^":
      if (a === 0 && b < 0) return "not_real";
      if (a < 0 && !Number.isInteger(b)) return "not_real";
      return checked(a ** b);
    case "root": {
      if (b === 0) return "not_real";
      if (a >= 0) return checked(a ** (1 / b));
      // An odd root of a negative number is real.
      if (Number.isInteger(b) && Math.abs(b) % 2 === 1) return checked(-((-a) ** (1 / b)));
      return "not_real";
    }
    case "log":
      if (a <= 0 || b <= 0 || b === 1) return "not_real";
      return checked(Math.log(a) / Math.log(b));
  }
}

/** One number through an extra function. */
export function applyFunction(a: number, fn: QuotaFunction): number | NoResult {
  switch (fn) {
    case "sqrt":
      return a < 0 ? "not_real" : checked(Math.sqrt(a));
    case "cbrt":
      return checked(Math.cbrt(a));
    case "square":
      return checked(a * a);
    case "ln":
      return a <= 0 ? "not_real" : checked(Math.log(a));
    case "log10":
      return a <= 0 ? "not_real" : checked(Math.log10(a));
    case "factorial": {
      if (!Number.isInteger(a) || a < 0 || a > FACTORIAL_LIMIT) return "factorial";
      let product = 1;
      for (let i = 2; i <= a; i++) product *= i;
      return checked(product);
    }
  }
}

/** A number as the board shows it: whole, or with up to 4 decimals. */
export function formatQuota(x: number) {
  if (Number.isInteger(x)) return String(x);
  const rounded = Number(x.toFixed(4));
  return rounded === x ? String(rounded) : `${rounded}…`;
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
    const puzzle = generateQuota(seededRandom(seedFor(sourceKey(source))));
    return source.kind === "practice" && source.extraOps ? { ...puzzle, extra: true } : puzzle;
  },

  parseMove(raw) {
    const move = raw as Partial<Record<string, unknown>> | null;
    if (!move) throw new MoveError("invalid");
    if (move.kind === "undo" || move.kind === "reset" || move.kind === "submit") {
      return { kind: move.kind };
    }
    if (move.kind === "apply") {
      const { a, fn } = move;
      if (!Number.isInteger(a) || !FUNCTIONS.includes(fn as QuotaFunction)) throw new MoveError("invalid");
      return { kind: "apply", a: a as number, fn: fn as QuotaFunction };
    }
    const { a, op, b } = move;
    if (
      move.kind !== "combine" ||
      !Number.isInteger(a) ||
      !Number.isInteger(b) ||
      !([...OPERATORS, ...EXTRA_OPERATORS] as unknown[]).includes(op)
    ) {
      throw new MoveError("invalid");
    }
    return { kind: "combine", a: a as number, op: op as Operator | ExtraOperator, b: b as number };
  },

  play({ numbers, target, extra = false }, moves) {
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
      } else if (move.kind === "apply") {
        if (!extra) throw new MoveError("invalid");
        const a = tiles.find((t) => t.id === move.a);
        if (!a) throw new MoveError("invalid");
        const result = applyFunction(a.value, move.fn);
        if (typeof result === "string") throw new MoveError(result);
        history.push({ tiles, step: { a: a.value, fn: move.fn, result } });
        tiles = tiles.map((t) => (t.id === a.id ? { id: nextId++, value: result } : t));
        if (result === target) {
          status = "won";
          best = target;
        }
      } else {
        const a = tiles.find((t) => t.id === move.a);
        const b = tiles.find((t) => t.id === move.b);
        if (!a || !b || a.id === b.id) throw new MoveError("invalid");
        const basic = (OPERATORS as readonly string[]).includes(move.op);
        if (!basic && !extra) throw new MoveError("invalid");
        let result: number;
        if (extra) {
          const real = applyReal(a.value, move.op, b.value);
          if (typeof real === "string") throw new MoveError(real);
          result = real;
        } else {
          const whole = apply(a.value, move.op as Operator, b.value);
          if (whole === null) throw new MoveError(move.op === "-" ? "not_positive" : "not_whole");
          result = whole;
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
      view: { numbers, target, extra, tiles, steps: history.map((h) => h.step), best },
    };
  },
};
