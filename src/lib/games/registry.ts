import { interrogation } from "./interrogation";
import { newspeak } from "./newspeak";
import { quota } from "./quota";
import type { Game } from "./types";

/** The daily games played on this site; ATZAR has its own pages. */
export const GAME_SLUGS = ["newspeak", "interrogation", "quota"] as const;
export type GameSlug = (typeof GAME_SLUGS)[number];

// The registry only needs the shape every game shares.
 
export const GAMES: Record<GameSlug, Game<any, any, any>> = { newspeak, interrogation, quota };

export function isGameSlug(slug: string): slug is GameSlug {
  return (GAME_SLUGS as readonly string[]).includes(slug);
}
