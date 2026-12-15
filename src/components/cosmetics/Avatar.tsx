import Image from "next/image";
import { clsx } from "clsx";
import { hatById, type WornHat } from "@/lib/cosmetics/hats";
import { HatImage } from "./HatImage";

/**
 * How a helmet sits, in fractions of `size`: it is this wide, centred, and its
 * bottom this far down. The picture shows through its visor, which in the
 * drawing's own units (see its viewBox) is the box below.
 */
const HELMET = { width: 1.3, bottom: 1.06 };
const HELMET_VIEWBOX = { x: 4, y: 9, w: 504, h: 499 };
const VISOR = { x: 96, y: 92, w: 320, h: 290 };

/** Where the helmet and the picture inside its visor go, as CSS boxes. */
function helmetLayout(size: number) {
  const width = HELMET.width * size;
  const scale = width / HELMET_VIEWBOX.w;
  const height = HELMET_VIEWBOX.h * scale;
  const left = (size - width) / 2;
  const top = HELMET.bottom * size - height;
  return {
    helmet: { left, top, width, height },
    visor: {
      left: left + (VISOR.x - HELMET_VIEWBOX.x) * scale,
      top: top + (VISOR.y - HELMET_VIEWBOX.y) * scale,
      width: VISOR.w * scale,
      height: VISOR.h * scale,
    },
  };
}

/**
 * A citizen's profile picture, with the hat they wear on top. A citizen
 * without a picture gets their initial, so a hat still has a head to sit on.
 *
 * The hat sticks out above the picture: leave room above it (about 60% of
 * `size`) wherever a hat may be worn. A helmet is worn around the picture
 * instead, which then shows through its visor: it sticks out a little on
 * every side.
 */
export function Avatar({
  src,
  username,
  hat,
  size,
  className,
}: {
  src: string | null | undefined;
  username: string;
  /** The hat worn, if any: its id, or the hat with its finish. */
  hat?: string | WornHat | null;
  /** Width and height in pixels. */
  size: number;
  className?: string;
}) {
  const worn = hatById(typeof hat === "string" ? hat : hat?.hat);
  const finish = typeof hat === "object" ? (hat?.finish ?? null) : null;
  if (worn?.helmet) {
    const { helmet, visor } = helmetLayout(size);
    return (
      <span
        className={clsx("relative inline-block shrink-0", className)}
        style={{ width: size, height: size }}
        data-hat={worn.id}
        data-finish={finish ?? undefined}
      >
        <span
          className="absolute overflow-hidden"
          // Rounder below, like the visor.
          style={{ ...visor, borderRadius: "30% 30% 50% 50% / 25% 25% 75% 75%" }}
        >
          {src ? (
            <Image src={src} alt={username} width={size} height={size} className="h-full w-full object-cover" />
          ) : (
            <span
              role="img"
              aria-label={username}
              className="font-display flex h-full w-full items-center justify-center bg-party-red-dark uppercase text-party-cream"
              style={{ fontSize: size * 0.45 }}
            >
              {username.slice(0, 1)}
            </span>
          )}
        </span>
        <HatImage
          hat={worn.id}
          finish={finish}
          pixels={helmet.width}
          className="pointer-events-none absolute"
          style={helmet}
        />
      </span>
    );
  }
  return (
    <span
      className={clsx("relative inline-block shrink-0", className)}
      style={{ width: size, height: size }}
      data-hat={worn?.id}
      data-finish={worn ? (finish ?? undefined) : undefined}
    >
      {src ? (
        <Image
          src={src}
          alt={username}
          width={size}
          height={size}
          className="h-full w-full border border-party-cream/30 object-cover"
        />
      ) : (
        <span
          role="img"
          aria-label={username}
          className="font-display flex h-full w-full items-center justify-center border border-party-cream/30 bg-party-red-dark uppercase text-party-cream"
          style={{ fontSize: size * 0.5 }}
        >
          {username.slice(0, 1)}
        </span>
      )}
      {worn && (
        <HatImage
          hat={worn.id}
          finish={finish}
          pixels={size}
          align="bottom"
          className="pointer-events-none absolute left-1/2"
          style={{
            width: "85%",
            height: "75%",
            // The hat's brim a fifth of the way down the picture.
            bottom: "78%",
            transform: "translateX(-50%) rotate(-8deg)",
            transformOrigin: "bottom center",
          }}
        />
      )}
    </span>
  );
}
