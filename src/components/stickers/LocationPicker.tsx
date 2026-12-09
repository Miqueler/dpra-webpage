"use client";

import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import "leaflet/dist/leaflet.css";
import { MAP_HOME, MARKER_STYLE, TILE_OPTIONS, TILE_URL } from "@/lib/map";

export type PickedPlace = { latitude: number; longitude: number };

/**
 * A map to tap the place where the stickers went up, for when the phone
 * cannot say where it is. Tapping again moves the dot.
 */
export function LocationPicker({
  value,
  onPick,
}: {
  value: PickedPlace | null;
  onPick: (place: PickedPlace) => void;
}) {
  const t = useTranslations("stickers.report");
  const container = useRef<HTMLDivElement>(null);
  const marker = useRef<import("leaflet").CircleMarker | null>(null);
  const map = useRef<import("leaflet").Map | null>(null);
  const leaflet = useRef<typeof import("leaflet") | null>(null);
  // The latest callback and value, read by the map's own event handlers.
  const latest = useRef({ onPick, value });
  useEffect(() => {
    latest.current = { onPick, value };
  });

  useEffect(() => {
    const element = container.current;
    if (!element) return;
    let cancelled = false;

    // Leaflet touches `window` when it loads, so it is only loaded here.
    import("leaflet").then((L) => {
      if (cancelled) return;
      leaflet.current = L;
      const start = latest.current.value;
      map.current = L.map(element, { scrollWheelZoom: false }).setView(
        start ? [start.latitude, start.longitude] : MAP_HOME,
        start ? 18 : 16,
      );
      L.tileLayer(TILE_URL, TILE_OPTIONS).addTo(map.current);
      if (start) place(start);

      map.current.on("click", (event) => {
        const { lat, lng } = event.latlng.wrap();
        latest.current.onPick({ latitude: lat, longitude: lng });
      });
    });

    return () => {
      cancelled = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
  }, []);

  function place({ latitude, longitude }: PickedPlace) {
    const L = leaflet.current;
    if (!L || !map.current) return;
    if (marker.current) {
      marker.current.setLatLng([latitude, longitude]);
    } else {
      marker.current = L.circleMarker([latitude, longitude], { ...MARKER_STYLE, radius: 9 }).addTo(
        map.current,
      );
    }
  }

  useEffect(() => {
    if (value) place(value);
  }, [value]);

  return (
    <div
      ref={container}
      role="region"
      aria-label={t("pickLabel")}
      className="relative z-0 h-72 w-full cursor-crosshair border border-party-cream/20 bg-party-black-soft"
    />
  );
}
