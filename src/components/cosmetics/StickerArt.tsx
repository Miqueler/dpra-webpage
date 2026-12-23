import { clsx } from "clsx";
import type { StickerArt as Art, StickerShape } from "@/lib/cosmetics/catalog";

/** The die-cut outline every sticker has, in a 100 × 100 box. */
function Shape({ shape, fill, accent }: { shape: StickerShape; fill: string; accent: string }) {
  const props = { fill, stroke: "#fbf7ee", strokeWidth: 5, strokeLinejoin: "round" as const };
  switch (shape) {
    case "hat":
      // A top hat: a brim, a crown, and a band in the rarity's own colour.
      return (
        <g>
          <ellipse cx={50} cy={77} rx={43} ry={12} {...props} />
          <rect x={28} y={9} width={44} height={60} rx={8} {...props} />
          <rect x={28} y={48} width={44} height={9} fill={accent} />
        </g>
      );
    case "circle":
      return <circle cx={50} cy={50} r={44} {...props} />;
    case "square":
      return <rect x={7} y={7} width={86} height={86} rx={14} {...props} />;
    case "hex":
      return <polygon points="50,5 89,27.5 89,72.5 50,95 11,72.5 11,27.5" {...props} />;
    case "banner":
      return <rect x={4} y={22} width={92} height={56} rx={9} {...props} />;
    case "shield":
      return <path d="M50 5 L89 17 V49 C89 72 71 88 50 95 C29 88 11 72 11 49 V17 Z" {...props} />;
    case "star": {
      // A twelve-point burst.
      const points = Array.from({ length: 24 }, (_, i) => {
        const r = i % 2 === 0 ? 46 : 37;
        const a = (Math.PI * i) / 12 - Math.PI / 2;
        return `${(50 + r * Math.cos(a)).toFixed(2)},${(50 + r * Math.sin(a)).toFixed(2)}`;
      });
      return <polygon points={points.join(" ")} {...props} />;
    }
  }
}

/** Splits a line on `^{…}` into normal and superscript runs. */
export function segments(line: string) {
  const parts: { text: string; sup: boolean }[] = [];
  const pattern = /\^\{([^}]*)\}/g;
  let last = 0;
  for (const match of line.matchAll(pattern)) {
    if (match.index > last) parts.push({ text: line.slice(last, match.index), sup: false });
    parts.push({ text: match[1], sup: true });
    last = match.index + match[0].length;
  }
  if (last < line.length) parts.push({ text: line.slice(last), sup: false });
  return parts;
}

/** Room for text inside each shape, and the biggest a line may be set. */
const ROOM: Record<StickerShape, { width: number; height: number }> = {
  circle: { width: 66, height: 62 },
  square: { width: 72, height: 68 },
  hex: { width: 64, height: 60 },
  banner: { width: 82, height: 46 },
  shield: { width: 64, height: 58 },
  star: { width: 58, height: 54 },
  // The crown, above its band.
  hat: { width: 34, height: 30 },
};

function lineSizes(art: Art) {
  const room = ROOM[art.shape];
  const cap = Math.min(52, room.height / (art.lines.length * 1.08));
  return art.lines.map((line) => {
    // Spaces and punctuation are narrow in a condensed face.
    const width = (text: string) =>
      [...text].reduce((n, c) => n + (/[\s.,·:]/.test(c) ? 0.35 : 1), 0);
    const chars = segments(line).reduce((n, s) => n + width(s.text) * (s.sup ? 0.6 : 1), 0);
    return Math.min(cap, room.width / Math.max(1, chars * 0.52));
  });
}

/**
 * A sticker as an SVG. `locked` shows it greyed out: one the citizen does
 * not have yet.
 */
export function StickerArt({
  art,
  label,
  locked = false,
  className,
}: {
  art: Art;
  /** What a screen reader says; none when the name is written next to it. */
  label?: string;
  locked?: boolean;
  className?: string;
}) {
  const sizes = lineSizes(art);
  const gap = 0.12;
  const total = sizes.reduce((sum, size) => sum + size, 0) + gap * sizes[0] * (sizes.length - 1);
  const centre = art.shape === "shield" ? 48 : art.shape === "hat" ? 28 : 50;
  // Each line's baseline: lines stack from the top of the centred block, and
  // text sits on its baseline, so it is nudged up by its descent.
  const baselines = sizes.map((size, i) => {
    const above = sizes.slice(0, i).reduce((sum, s) => sum + s + gap * sizes[0], 0);
    return centre - total / 2 + above + size - size * 0.18;
  });

  return (
    <svg
      viewBox="0 0 100 100"
      role={label ? "img" : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      className={clsx(
        "drop-shadow-[0_3px_4px_rgba(0,0,0,0.45)]",
        locked && "opacity-30 grayscale",
        className,
      )}
    >
      <Shape shape={art.shape} fill={art.bg} accent={art.fg} />
      <g
        fill={art.fg}
        textAnchor="middle"
        style={{ fontFamily: "var(--font-display)", fontWeight: 700 }}
        aria-hidden
      >
        {art.lines.map((line, i) => {
          const size = sizes[i];
          return (
            <text key={i} x={50} y={baselines[i]} fontSize={size}>
              {segments(line).map((part, j) =>
                part.sup ? (
                  <tspan key={j} fontSize={size * 0.6} dy={-size * 0.38}>
                    {part.text}
                  </tspan>
                ) : (
                  // Back down to the baseline after a superscript.
                  <tspan key={j} dy={j > 0 && segments(line)[j - 1].sup ? size * 0.38 : undefined}>
                    {part.text}
                  </tspan>
                ),
              )}
            </text>
          );
        })}
      </g>
    </svg>
  );
}
