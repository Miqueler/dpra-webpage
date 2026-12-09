/** The games' day turns over at midnight in Barcelona. */
export const GAMES_TIME_ZONE = "Europe/Madrid";

/** The first daily puzzle: puzzle #1. */
export const FIRST_DAY = "2026-12-10";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Today's date in Barcelona, as YYYY-MM-DD. */
export function gameDay(now = new Date()) {
  // en-CA writes dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: GAMES_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

function toUtc(day: string) {
  const [y, m, d] = day.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
}

/** The puzzle's number, counting from FIRST_DAY as #1. */
export function puzzleNumber(day: string) {
  return Math.round((toUtc(day) - toUtc(FIRST_DAY)) / DAY_MS) + 1;
}
