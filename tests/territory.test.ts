import { describe, expect, it } from "vitest";
import {
  LIBERATION_LEVELS,
  LIBERATION_STICKERS,
  hexCentre,
  hexCorners,
  hexId,
  hexOf,
  levelRange,
  liberation,
  regionsFrom,
} from "@/lib/territory";

/** Distance between two points, in metres. */
function metres([lat1, lng1]: [number, number], [lat2, lng2]: [number, number]) {
  const rad = Math.PI / 180;
  const a =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(a));
}

const FME: [number, number] = [41.3846, 2.1163];

describe("hexagonal regions", () => {
  it("put a point in the region whose centre is nearest", () => {
    const hex = hexOf(...FME);
    const centre = hexCentre(hex);
    expect(metres(centre, FME)).toBeLessThan(150);
    expect(hexOf(...centre)).toEqual(hex);
  });

  it("are about 250 m across in Barcelona", () => {
    const corners = hexCorners(hexOf(...FME));
    expect(corners).toHaveLength(6);
    // Corner to opposite corner.
    const across = metres(corners[0], corners[3]);
    expect(across).toBeGreaterThan(250);
    expect(across).toBeLessThan(330);
  });

  it("tile the map: neighbours share corners, and nearby points split between them", () => {
    const here = hexOf(...FME);
    const there = hexOf(FME[0], FME[1] + 0.004);
    expect(hexId(there)).not.toBe(hexId(here));
    const shared = hexCorners(here).filter(([lat, lng]) =>
      hexCorners(there).some(([a, b]) => Math.abs(a - lat) < 1e-9 && Math.abs(b - lng) < 1e-9),
    );
    expect(shared.length === 0 || shared.length === 2).toBe(true);
    // Every point is in exactly one region: a point's region contains its centre's region.
    for (let i = 0; i < 50; i++) {
      const point: [number, number] = [FME[0] + (i % 7) * 0.0007, FME[1] + Math.floor(i / 7) * 0.0009];
      expect(hexOf(...hexCentre(hexOf(...point)))).toEqual(hexOf(...point));
    }
  });

  it("have stable ids, without negative zeros", () => {
    expect(hexId(hexOf(0, 0))).toBe("0,0");
    expect(hexId(hexOf(...FME))).toMatch(/^-?\d+,-?\d+$/);
  });
});

describe("liberation", () => {
  it("grows with each sticker until the region is liberated", () => {
    expect(liberation(0)).toEqual({ progress: 0, liberated: false, level: 0 });
    expect(liberation(1)).toMatchObject({ progress: 0.1, liberated: false, level: 1 });
    expect(liberation(LIBERATION_STICKERS - 1).level).toBe(LIBERATION_LEVELS - 1);
    expect(liberation(LIBERATION_STICKERS)).toEqual({ progress: 1, liberated: true, level: LIBERATION_LEVELS });
    expect(liberation(500).progress).toBe(1);
  });

  it("describes each level by the stickers it stands for, with no gaps", () => {
    let next = 1;
    for (let level = 1; level < LIBERATION_LEVELS; level++) {
      const [from, to] = levelRange(level);
      expect(from).toBe(next);
      expect(to).toBeGreaterThanOrEqual(from);
      next = to + 1;
    }
    expect(next).toBe(LIBERATION_STICKERS);
    expect(levelRange(LIBERATION_LEVELS)).toEqual([LIBERATION_STICKERS, Infinity]);
  });

  it("adds up the stickers of every spot in a region", () => {
    const spot = (latitude: number, longitude: number, sticker_count: number) => ({ latitude, longitude, sticker_count });
    const regions = regionsFrom([
      spot(FME[0], FME[1], 4),
      spot(FME[0] + 0.0001, FME[1] + 0.0001, 7),
      spot(41.4036, 2.1744, 2), // the Sagrada Família, far away
    ]);
    expect(regions).toHaveLength(2);
    expect(regions[0]).toMatchObject({ stickers: 11, spots: 2, liberated: true, level: LIBERATION_LEVELS });
    expect(regions[1]).toMatchObject({ stickers: 2, spots: 1, liberated: false, progress: 0.2 });
  });
});
