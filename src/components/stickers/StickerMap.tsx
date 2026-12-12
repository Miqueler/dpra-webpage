"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import "leaflet/dist/leaflet.css";
import { MAP_HOME, MARKER_STYLE, TILE_OPTIONS, TILE_URL, regionStyle } from "@/lib/map";
import type { LatLng } from "@/lib/territory";

export type MapSpot = {
  id: string;
  latitude: number;
  longitude: number;
  stickers: number;
  photoUrl: string;
  /** "3 stickers", already translated. */
  title: string;
  /** "By comrade_x · 9/12/2026", already translated. */
  caption: string;
};

export type MapRegion = {
  id: string;
  corners: LatLng[];
  level: number;
  liberated: boolean;
  /** "6 of 10 stickers · 60% liberated", already translated. */
  label: string;
};

/**
 * The liberated territory and every reported spot on an OpenStreetMap map.
 * Each region is a hexagon, a deeper red the more stickers went up in it. Each spot is a red dot, bigger
 * the more stickers went up there; clicking it shows the photo.
 */
export function StickerMap({ spots, regions = [] }: { spots: MapSpot[]; regions?: MapRegion[] }) {
  const t = useTranslations("stickers.map");
  const container = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let map: import("leaflet").Map | null = null;
    let cancelled = false;

    // Leaflet touches `window` when it loads, so it is only loaded here.
    import("leaflet").then((L) => {
      if (cancelled) return;
      map = L.map(element, { scrollWheelZoom: false }).setView(MAP_HOME, 15);
      L.tileLayer(TILE_URL, TILE_OPTIONS).addTo(map);

      // Regions first, so the spots stay on top and clickable.
      for (const region of regions) {
        L.polygon(region.corners, regionStyle(region.level, region.liberated))
          .bindTooltip(region.label, { sticky: true })
          .addTo(map);
      }

      for (const spot of spots) {
        L.circleMarker([spot.latitude, spot.longitude], {
          ...MARKER_STYLE,
          radius: Math.min(6 + Math.sqrt(spot.stickers) * 2, 18),
        })
          .bindPopup(() => popup(spot), { minWidth: 180, maxWidth: 220 })
          .addTo(map);
      }

      if (spots.length > 0) {
        const bounds = L.latLngBounds(spots.map((s) => [s.latitude, s.longitude]));
        map.fitBounds(bounds, { padding: [32, 32], maxZoom: 17 });
      }
    });

    // Built from DOM nodes, not HTML strings: usernames are citizens' input.
    function popup(spot: MapSpot) {
      const root = document.createElement("div");
      const image = document.createElement("img");
      image.src = spot.photoUrl;
      image.alt = "";
      image.loading = "lazy";
      image.style.cssText = "display:block;width:100%;height:auto;margin-bottom:6px";
      const title = document.createElement("strong");
      title.textContent = spot.title;
      const meta = document.createElement("div");
      meta.textContent = spot.caption;
      root.append(image, title, meta);
      return root;
    }

    return () => {
      cancelled = true;
      map?.remove();
    };
  }, [spots, regions]);

  return (
    <div
      ref={container}
      role="region"
      aria-label={t("label")}
      className="relative z-0 h-[420px] w-full border border-party-cream/20 bg-party-black-soft sm:h-[520px]"
    />
  );
}
