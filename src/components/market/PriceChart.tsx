"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { useLocale, useTranslations } from "next-intl";
import { formatMarketTime, formatPrice } from "@/lib/market/format";

export type PricePoint = { at: string; price: number };

/** The periods the chart offers, in hours. */
export const RANGES = [1, 24, 168, 720, 8760] as const;
export type Range = (typeof RANGES)[number];

const W = 600;
const H = 240;
const TOP = 12;
const BOTTOM = 12;

/**
 * One company's price over a period: a single line, a crosshair and tooltip
 * under the pointer (or the arrow keys), and the same numbers as a table.
 */
export function PriceChart({
  company,
  points,
  range,
  onRange,
  loading,
}: {
  company: string;
  points: PricePoint[];
  range: Range;
  onRange: (range: Range) => void;
  loading?: boolean;
}) {
  const t = useTranslations("market.chart");
  const locale = useLocale();
  const [hover, setHover] = useState<number | null>(null);
  const [asTable, setAsTable] = useState(false);

  const prices = points.map((p) => p.price);
  const low = prices.length ? Math.min(...prices) : 0;
  const high = prices.length ? Math.max(...prices) : 1;
  const pad = (high - low) * 0.08 || Math.max(high * 0.02, 0.01);
  const lo = low - pad;
  const hi = high + pad;
  const x = (i: number) => (points.length < 2 ? W / 2 : (i / (points.length - 1)) * W);
  const y = (price: number) => TOP + (1 - (price - lo) / (hi - lo)) * (H - TOP - BOTTOM);
  const path = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.price).toFixed(1)}`).join("");
  const withDay = range > 24;
  const time = (iso: string) => formatMarketTime(iso, locale, withDay);
  const shown = hover !== null ? points[hover] : null;
  const up = prices.length > 1 && prices[prices.length - 1] >= prices[0];

  function pointAt(clientX: number, rect: DOMRect) {
    if (points.length === 0) return null;
    const fraction = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return Math.round(fraction * (points.length - 1));
  }

  return (
    <figure className="border border-party-cream/15 bg-party-black-soft p-4">
      <figcaption className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <span className="font-display uppercase tracking-wide text-party-cream">{t("title", { company })}</span>
        <span className="flex flex-wrap items-center gap-1" role="group" aria-label={t("range")}>
          {RANGES.map((hours) => (
            <button
              key={hours}
              type="button"
              onClick={() => onRange(hours)}
              aria-pressed={range === hours}
              className={clsx(
                "border px-2 py-1 text-[10px] uppercase tracking-widest",
                range === hours
                  ? "border-atzar-gold bg-atzar-gold text-party-black"
                  : "border-party-cream/20 text-party-cream/60 hover:border-party-cream/60 hover:text-party-cream",
              )}
            >
              {t(`ranges.${hours}`)}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setAsTable((v) => !v)}
            className="ml-2 text-[10px] uppercase tracking-widest text-party-cream/60 underline underline-offset-4 hover:text-party-cream"
          >
            {asTable ? t("showChart") : t("showTable")}
          </button>
        </span>
      </figcaption>

      {points.length === 0 ? (
        <p className="py-16 text-center text-sm text-party-cream/50">{t("empty")}</p>
      ) : asTable ? (
        // contain-layout: see the comment on the equivalent div in MarketBoard.tsx.
        <div className="max-h-72 overflow-y-auto contain-layout">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs uppercase tracking-widest text-party-cream/50">
                <th scope="col" className="py-1 font-normal">{t("time")}</th>
                <th scope="col" className="py-1 text-right font-normal">{t("price")}</th>
              </tr>
            </thead>
            <tbody>
              {[...points].reverse().map((p) => (
                <tr key={p.at} className="border-t border-party-cream/5">
                  <td className="py-1 text-party-cream/70">{time(p.at)}</td>
                  <td className="py-1 text-right tabular-nums text-party-cream">{formatPrice(p.price, locale)}¤</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={clsx("relative", loading && "opacity-60")}>
          <div className="relative mr-16">
            <svg
              viewBox={`0 0 ${W} ${H}`}
              preserveAspectRatio="none"
              className="block h-60 w-full touch-none outline-none focus-visible:ring-1 focus-visible:ring-atzar-gold"
              role="img"
              aria-label={t("summary", {
                from: formatPrice(prices[0], locale),
                to: formatPrice(prices[prices.length - 1], locale),
                low: formatPrice(low, locale),
                high: formatPrice(high, locale),
              })}
              tabIndex={0}
              onPointerMove={(event) => setHover(pointAt(event.clientX, event.currentTarget.getBoundingClientRect()))}
              onPointerLeave={() => setHover(null)}
              onBlur={() => setHover(null)}
              onKeyDown={(event) => {
                if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
                event.preventDefault();
                const step = event.key === "ArrowLeft" ? -1 : 1;
                setHover((current) =>
                  Math.min(points.length - 1, Math.max(0, (current ?? points.length - 1) + step)),
                );
              }}
            >
              {[low, (low + high) / 2, high].map((value, i) => (
                <line
                  key={i}
                  x1={0}
                  x2={W}
                  y1={y(value)}
                  y2={y(value)}
                  className="stroke-party-cream/10"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              ))}
              <path
                d={path}
                fill="none"
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                vectorEffect="non-scaling-stroke"
                className={up ? "stroke-atzar-gold" : "stroke-party-red"}
              />
              {hover !== null && (
                <line
                  x1={x(hover)}
                  x2={x(hover)}
                  y1={0}
                  y2={H}
                  className="stroke-party-cream/40"
                  strokeWidth={1}
                  vectorEffect="non-scaling-stroke"
                />
              )}
            </svg>
            {shown && hover !== null && (
              <>
                <span
                  aria-hidden
                  className={clsx(
                    "pointer-events-none absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-party-black-soft",
                    up ? "bg-atzar-gold" : "bg-party-red",
                  )}
                  style={{ left: `${(x(hover) / W) * 100}%`, top: `${(y(shown.price) / H) * 100}%` }}
                />
                <div
                  role="status"
                  className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 whitespace-nowrap border border-party-cream/20 bg-party-black px-2 py-1 text-xs shadow-lg"
                  style={{ left: `${Math.min(85, Math.max(15, (x(hover) / W) * 100))}%` }}
                >
                  <span className="block text-party-cream/60">{time(shown.at)}</span>
                  <span className="block tabular-nums text-party-cream">{formatPrice(shown.price, locale)}¤</span>
                </div>
              </>
            )}
          </div>
          {/* The price axis, on the right. */}
          {[low, (low + high) / 2, high].map((value, i) => (
            <span
              key={i}
              aria-hidden
              className="absolute right-0 w-14 -translate-y-1/2 text-right text-[10px] tabular-nums text-party-cream/50"
              style={{ top: `${(y(value) / H) * 15}rem` }}
            >
              {formatPrice(value, locale)}
            </span>
          ))}
          <div aria-hidden className="mr-16 mt-1 flex justify-between text-[10px] text-party-cream/50">
            <span>{time(points[0].at)}</span>
            <span>{time(points[points.length - 1].at)}</span>
          </div>
        </div>
      )}
    </figure>
  );
}
