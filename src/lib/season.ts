import { GAMES_TIME_ZONE } from "@/lib/games/day";

export type SeasonId = "christmas";

type SeasonWindow = { id: SeasonId; start: [number, number]; end: [number, number] };

/**
 * Month/day windows a season is active in, independent of year. A window may
 * wrap New Year's (start > end). Longer than just the day itself, on purpose.
 */
const SEASONS: SeasonWindow[] = [
  // Advent through Epiphany ("Reyes") — snow from the start of December to the 6th of January.
  { id: "christmas", start: [12, 1], end: [1, 6] },
];

function monthDay(now: Date): number {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: GAMES_TIME_ZONE,
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const month = Number(parts.find((p) => p.type === "month")!.value);
  const day = Number(parts.find((p) => p.type === "day")!.value);
  return month * 100 + day;
}

function inWindow(value: number, [sm, sd]: [number, number], [em, ed]: [number, number]): boolean {
  const start = sm * 100 + sd;
  const end = em * 100 + ed;
  return start <= end ? value >= start && value <= end : value >= start || value <= end;
}

/** The seasonal theme active right now, reckoned in the games' own timezone. */
export function activeSeason(now = new Date()): SeasonId | null {
  const value = monthDay(now);
  return SEASONS.find((season) => inWindow(value, season.start, season.end))?.id ?? null;
}
