import type { InterrogationMove, InterrogationView } from "@/lib/games/interrogation";
import { MAX_LETTERS, type NewspeakView } from "@/lib/games/newspeak";
import type { Operator, QuotaMove, QuotaView } from "@/lib/games/quota";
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
    if (steps.some((step) => !("op" in step) || !basic.has(step.op))) earned.push("practice-quota-extra");
  } else if (slug === "newspeak") {
    const view = state.view as NewspeakView;
    if ((view.answer?.length ?? 0) > MAX_LETTERS) earned.push("practice-newspeak-long");
  }
  return earned;
}
