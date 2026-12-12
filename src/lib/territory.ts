/**
 * Liberated territory: the world split into hexagonal regions, each liberated
 * by the stickers put up inside it.
 *
 * The hexagons are laid out on the Web Mercator plane (the one the map is drawn
 * on), so they tile the map with no gaps and look regular at any zoom. They
 * are computed, never stored: a region is its pair of axial coordinates, and
 * the same spot always falls in the same region.
 */

/** Centre-to-corner size of a hexagon, in Web Mercator metres. */
export const HEX_RADIUS = 190;

/** Stickers that liberate a region completely. */
export const LIBERATION_STICKERS = 10;

/** Shades of liberation: 0 is untouched, 5 is liberated. */
export const LIBERATION_LEVELS = 5;

const EARTH_RADIUS = 6378137;
const SQRT3 = Math.sqrt(3);

export type Hex = { q: number; r: number };
export type LatLng = [number, number];

function project(lat: number, lng: number) {
  const x = (EARTH_RADIUS * lng * Math.PI) / 180;
  const y = EARTH_RADIUS * Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
  return { x, y };
}

function unproject(x: number, y: number): LatLng {
  const lng = (x / EARTH_RADIUS) * (180 / Math.PI);
  const lat = (2 * Math.atan(Math.exp(y / EARTH_RADIUS)) - Math.PI / 2) * (180 / Math.PI);
  return [lat, lng];
}

/** The region a point is in (pointy-top hexagons, axial coordinates). */
export function hexOf(lat: number, lng: number): Hex {
  const { x, y } = project(lat, lng);
  const q = ((SQRT3 / 3) * x - y / 3) / HEX_RADIUS;
  const r = ((2 / 3) * y) / HEX_RADIUS;
  // Round in cube coordinates, fixing the one that rounded furthest.
  const s = -q - r;
  let rq = Math.round(q);
  let rr = Math.round(r);
  const rs = Math.round(s);
  const dq = Math.abs(rq - q);
  const dr = Math.abs(rr - r);
  const ds = Math.abs(rs - s);
  if (dq > dr && dq > ds) rq = -rr - rs;
  else if (dr > ds) rr = -rq - rs;
  // Avoid -0, so ids are stable.
  return { q: rq + 0, r: rr + 0 };
}

export function hexId({ q, r }: Hex) {
  return `${q},${r}`;
}

function centre({ q, r }: Hex) {
  return { x: HEX_RADIUS * (SQRT3 * q + (SQRT3 / 2) * r), y: HEX_RADIUS * 1.5 * r };
}

/** The region's centre on the map. */
export function hexCentre(hex: Hex): LatLng {
  const { x, y } = centre(hex);
  return unproject(x, y);
}

/** The region's six corners on the map, clockwise from the top. */
export function hexCorners(hex: Hex): LatLng[] {
  const { x, y } = centre(hex);
  return Array.from({ length: 6 }, (_, i) => {
    const angle = (Math.PI / 180) * (90 - 60 * i);
    return unproject(x + HEX_RADIUS * Math.cos(angle), y + HEX_RADIUS * Math.sin(angle));
  });
}

export type Region = {
  id: string;
  hex: Hex;
  corners: LatLng[];
  stickers: number;
  spots: number;
  /** Share liberated, from 0 to 1. */
  progress: number;
  liberated: boolean;
  /** Shade on the map: 1 to 4 while being liberated, 5 once liberated. */
  level: number;
};

/** How far a region with `stickers` stickers is liberated. */
export function liberation(stickers: number) {
  const progress = Math.min(1, Math.max(0, stickers) / LIBERATION_STICKERS);
  const liberated = progress >= 1;
  const level = liberated
    ? LIBERATION_LEVELS
    : stickers > 0
      ? Math.min(LIBERATION_LEVELS - 1, Math.max(1, Math.ceil(progress * (LIBERATION_LEVELS - 1))))
      : 0;
  return { progress, liberated, level };
}

/** Every region with at least one sticker in it, most stickers first. */
export function regionsFrom(spots: { latitude: number; longitude: number; sticker_count: number }[]): Region[] {
  const byId = new Map<string, { hex: Hex; stickers: number; spots: number }>();
  for (const spot of spots) {
    const hex = hexOf(spot.latitude, spot.longitude);
    const id = hexId(hex);
    const region = byId.get(id) ?? { hex, stickers: 0, spots: 0 };
    region.stickers += spot.sticker_count;
    region.spots += 1;
    byId.set(id, region);
  }
  return [...byId.entries()]
    .map(([id, { hex, stickers, spots }]) => ({
      id,
      hex,
      corners: hexCorners(hex),
      stickers,
      spots,
      ...liberation(stickers),
    }))
    .sort((a, b) => b.stickers - a.stickers || a.id.localeCompare(b.id));
}

/** The stickers a level stands for, for the map's legend: [from, to], `to` Infinity once liberated. */
export function levelRange(level: number): [number, number] {
  if (level >= LIBERATION_LEVELS) return [LIBERATION_STICKERS, Infinity];
  const counts = Array.from({ length: LIBERATION_STICKERS - 1 }, (_, i) => i + 1).filter(
    (stickers) => liberation(stickers).level === level,
  );
  return [counts[0], counts[counts.length - 1]];
}
