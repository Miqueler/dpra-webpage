import type { InterrogationMove, InterrogationView } from "@/lib/games/interrogation";
import type { NewspeakView } from "@/lib/games/newspeak";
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
