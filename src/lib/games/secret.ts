import "server-only";
import { createHmac } from "node:crypto";

/**
 * The seed a puzzle is built from. It is derived from a server-side secret,
 * so nobody can work out a daily answer from the site's code, and nobody can
 * build a practice puzzle's answer from the id their browser holds.
 *
 * GAMES_SECRET if set; otherwise the service role key, which the server
 * already holds and never shares. Changing it changes every puzzle.
 */
export function puzzleSeed(game: string, key: string) {
  const secret = process.env.GAMES_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("Set GAMES_SECRET or SUPABASE_SERVICE_ROLE_KEY.");
  return createHmac("sha256", secret).update(`${game}:${key}`).digest("hex");
}
