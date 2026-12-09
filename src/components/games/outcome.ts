import type { GameSlug } from "@/lib/games/registry";
import type { GameStatus } from "@/lib/games/types";
import { INTERROGATION_TURNS } from "@/lib/games/interrogation";
import { NEWSPEAK_GUESSES } from "@/lib/games/newspeak";

/** A finished game's result in a few characters: "4/8", "X/20", "±3". */
export function outcomeLabel(slug: GameSlug, status: GameStatus, score: number | null) {
  if (slug === "quota") return status === "won" ? "✓" : `±${score ?? "?"}`;
  const max = slug === "newspeak" ? NEWSPEAK_GUESSES : INTERROGATION_TURNS;
  return status === "won" ? `${score}/${max}` : `X/${max}`;
}
