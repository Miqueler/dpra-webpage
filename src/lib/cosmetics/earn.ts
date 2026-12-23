import { suspicion, type InterrogationMove, type InterrogationView } from "@/lib/games/interrogation";
import { MAX_LETTERS, type NewspeakView } from "@/lib/games/newspeak";
import { EXTRA_OPERATORS, FUNCTIONS, OPERATORS, type Operator, type QuotaMove, type QuotaStep, type QuotaView } from "@/lib/games/quota";
import type { GameSlug } from "@/lib/games/registry";
import type { GameStatus } from "@/lib/games/types";

const OPERATOR_STICKERS: Record<Operator, string> = {
  "+": "op-add",
  "-": "op-sub",
  "*": "op-mul",
  "/": "op-div",
};

/** Turns or fewer to win the Interrogation fast: ⌈log₂ 1000⌉ + 2. */
export const FAST_INTERROGATION = 12;

/** Guesses or fewer to solve Newspeak quickly. */
export const QUICK_NEWSPEAK = 2;

/** Suspects still open, at least this many, to win the Interrogation on a longshot. */
export const LONGSHOT_SUSPECTS = 20;

/** An operator or function's identifier, from one step of a Five-Year Plan. */
const stepId = (step: QuotaStep) => ("op" in step ? step.op : step.fn);

/**
 * The stickers a game, as it stands after its moves, has earned. Stickers
 * for streaks, ATZAR and Newspeak in every language are awarded by the
 * database (migration 0018), which knows about more than one game.
 */
export function stickersEarned(
  slug: GameSlug,
  state: { status: GameStatus; view: unknown },
  moves: unknown[],
): string[] {
  const won = state.status === "won";
  const earned: string[] = [];

  if (slug === "quota") {
    const view = state.view as QuotaView;
    for (const move of moves as QuotaMove[]) {
      if (move.kind === "combine" && move.op in OPERATOR_STICKERS) {
        earned.push(OPERATOR_STICKERS[move.op as Operator]);
      }
    }
    if (won) {
      earned.push("quota-met");
      const ops = new Set(view.steps.map((step) => ("op" in step ? step.op : step.fn)));
      if (ops.size === 4) earned.push("quota-all-ops");
      // Five combinations leave one number: all six were used.
      if (view.steps.length === view.numbers.length - 1) earned.push("quota-six");
    }
  } else if (slug === "interrogation" && won) {
    const turns = (state.view as InterrogationView).turns;
    earned.push("interrogation-won");
    if (turns.length <= FAST_INTERROGATION) earned.push("interrogation-fast");
    const accusations = (moves as InterrogationMove[]).filter((m) => m.kind === "accuse").length;
    if (accusations === 1) earned.push("interrogation-one-shot");
    // Suspects still open right before the winning accusation: a guess could
    // have gone the other way just as easily.
    const open = suspicion(turns.slice(0, -1)).filter((run) => run.count < 2);
    const openCount = open.reduce((sum, run) => sum + (run.to - run.from + 1), 0);
    if (openCount >= LONGSHOT_SUSPECTS) earned.push("interrogation-longshot");
  } else if (slug === "newspeak" && won) {
    earned.push("newspeak-won");
    if ((state.view as NewspeakView).guesses.length <= QUICK_NEWSPEAK) earned.push("newspeak-quick");
  }

  return [...new Set(earned)];
}

/** Different practice puzzles solved in a game for each count achievement. */
export const PRACTICE_MILESTONES = [10, 50] as const;

/**
 * The practice achievements a won practice game earns. `wins` is how many
 * different practice puzzles of that game the citizen has now solved.
 */
export function practiceAchievementsEarned(
  slug: GameSlug,
  state: { status: GameStatus; view: unknown },
  wins: number,
): string[] {
  if (state.status !== "won") return [];
  const earned = [`practice-${slug}-won`];
  for (const milestone of PRACTICE_MILESTONES) {
    if (wins >= milestone) earned.push(`practice-${slug}-${milestone}`);
  }

  if (slug === "quota") {
    const steps = (state.view as QuotaView).steps;
    const basic = new Set<string>(Object.keys(OPERATOR_STICKERS));
    const isExtra = (step: QuotaStep) => !("op" in step) || !basic.has(step.op);
    if (steps.some(isExtra)) earned.push("practice-quota-extra");
    if (steps.length > 0 && steps.every(isExtra)) earned.push("practice-quota-only-extra");

    // Every extra operator and function exactly once, and exactly two of the
    // four basic ones, each exactly once: eleven steps, nothing repeated.
    const counts = new Map<string, number>();
    for (const step of steps) {
      const id = stepId(step);
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
    const extraIds: string[] = [...EXTRA_OPERATORS, ...FUNCTIONS];
    const everyExtraOnce = extraIds.every((id) => counts.get(id) === 1);
    const basicUsed = OPERATORS.filter((id) => (counts.get(id) ?? 0) > 0);
    const basicOnceEach = basicUsed.every((id) => counts.get(id) === 1);
    if (everyExtraOnce && basicUsed.length === 2 && basicOnceEach && counts.size === extraIds.length + 2) {
      earned.push("practice-quota-exact");
    }
  } else if (slug === "newspeak") {
    const view = state.view as NewspeakView;
    if ((view.answer?.length ?? 0) > MAX_LETTERS) {
      earned.push("practice-newspeak-long");
      if (view.guesses.length <= QUICK_NEWSPEAK) earned.push("practice-newspeak-long-quick");
    }
  }
  return earned;
}
