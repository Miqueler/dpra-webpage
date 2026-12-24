import { describe, expect, it } from "vitest";
import { activeSeason } from "@/lib/season";

// All dates are given at noon UTC, well clear of the Europe/Madrid day boundary.
const madrid = (iso: string) => new Date(`${iso}T12:00:00Z`);

describe("activeSeason", () => {
  it("is null outside the Christmas window", () => {
    expect(activeSeason(madrid("2026-11-30"))).toBeNull();
    expect(activeSeason(madrid("2026-01-07"))).toBeNull();
    expect(activeSeason(madrid("2026-06-15"))).toBeNull();
  });

  it("is christmas from the start of December to Epiphany, wrapping New Year's", () => {
    expect(activeSeason(madrid("2026-12-01"))).toBe("christmas");
    expect(activeSeason(madrid("2026-12-25"))).toBe("christmas");
    expect(activeSeason(madrid("2026-12-31"))).toBe("christmas");
    expect(activeSeason(madrid("2027-01-01"))).toBe("christmas");
    expect(activeSeason(madrid("2027-01-06"))).toBe("christmas");
  });
});
