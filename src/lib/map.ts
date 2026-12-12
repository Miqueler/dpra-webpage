/** Around the UPC Mathematics faculty: where a map starts with nothing on it. */
export const MAP_HOME: [number, number] = [41.3846, 2.1163];

export const TILE_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
export const TILE_OPTIONS = {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
};

export const MARKER_STYLE = {
  color: "#f1e9d8",
  weight: 1.5,
  fillColor: "#a3201e",
  fillOpacity: 0.9,
};

/**
 * How each shade of liberation is drawn: one hue, the Party's red, deeper
 * the more liberated a region is. A liberated region also gets a cream edge.
 * Indexed by level (see LIBERATION_LEVELS in territory.ts).
 */
export const REGION_FILL = "#a3201e";
export const REGION_OPACITY = [0, 0.14, 0.26, 0.38, 0.5, 0.72] as const;

export function regionStyle(level: number, liberated: boolean) {
  return {
    color: liberated ? "#f1e9d8" : REGION_FILL,
    weight: liberated ? 2 : 1,
    opacity: liberated ? 0.9 : 0.6,
    fillColor: REGION_FILL,
    fillOpacity: REGION_OPACITY[Math.max(0, Math.min(REGION_OPACITY.length - 1, level))],
  };
}
