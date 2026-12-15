import Image from "next/image";
import { clsx } from "clsx";
import type { CSSProperties } from "react";
import { hatImage, type Finish } from "@/lib/cosmetics/hats";

/**
 * A hat's drawing, with its finish if it has one:
 * - shiny: brighter colours, a sheen sweeping across, and a few sparkles
 * - golden: turned to gold, with the same sheen
 * - official: the DPRA's emblem pinned to the front, like a cap badge
 *
 * It fills the box it is given: set the size with `className` or `style`.
 * `align` says where the drawing sits in that box when the shapes differ.
 */
export function HatImage({
  hat,
  finish = null,
  pixels,
  align = "center",
  className,
  style,
}: {
  hat: string;
  finish?: Finish | null;
  /** About how many pixels wide it is drawn, for the image's size. */
  pixels: number;
  align?: "center" | "bottom";
  className?: string;
  style?: CSSProperties;
}) {
  const src = hatImage(hat);
  const position = align === "bottom" ? "bottom center" : "center";
  // The finish's layers sit inside this box, so it must be positioned; but a
  // caller that places it (absolute, as on a picture) decides how, and
  // "relative" next to "absolute" would win and drop it into the page's flow.
  const placed = /(^|\s)(absolute|fixed|sticky)(\s|$)/.test(className ?? "");
  return (
    <span
      className={clsx(!placed && "relative", "inline-block", className)}
      style={style}
      data-finish={finish ?? undefined}
    >
      <Image
        src={src}
        alt=""
        width={Math.round(pixels)}
        height={Math.round(pixels)}
        unoptimized
        className={clsx(
          "h-full w-full max-w-none object-contain",
          align === "bottom" && "object-bottom",
          finish === "shiny" && "hat-shiny",
          finish === "golden" && "hat-golden",
        )}
      />
      {(finish === "shiny" || finish === "golden") && (
        // A light sweeping across the hat's own shape.
        <span
          aria-hidden
          className="hat-sheen pointer-events-none absolute inset-0"
          style={{
            maskImage: `url(${src})`,
            WebkitMaskImage: `url(${src})`,
            maskSize: "contain",
            WebkitMaskSize: "contain",
            maskRepeat: "no-repeat",
            WebkitMaskRepeat: "no-repeat",
            maskPosition: position,
            WebkitMaskPosition: position,
          }}
        />
      )}
      {finish === "shiny" &&
        [
          { left: "8%", top: "18%", delay: "0s" },
          { left: "78%", top: "8%", delay: "0.7s" },
          { left: "62%", top: "62%", delay: "1.4s" },
        ].map((spark, i) => (
          <span
            key={i}
            aria-hidden
            className="hat-sparkle pointer-events-none absolute leading-none text-white"
            style={{ left: spark.left, top: spark.top, animationDelay: spark.delay, fontSize: Math.max(6, pixels * 0.16) }}
          >
            ✦
          </span>
        ))}
      {finish === "official" && (
        <span
          aria-hidden
          className="pointer-events-none absolute left-1/2 flex -translate-x-1/2 items-center justify-center rounded-full border border-party-red bg-party-cream shadow"
          style={{
            width: "30%",
            aspectRatio: "1",
            bottom: align === "bottom" ? "10%" : "22%",
            padding: "3%",
          }}
        >
          <Image src="/dpra-logo.svg" alt="" width={64} height={64} unoptimized className="h-full w-full object-contain" />
        </span>
      )}
    </span>
  );
}
