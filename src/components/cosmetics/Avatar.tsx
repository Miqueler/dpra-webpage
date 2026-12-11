import Image from "next/image";
import { clsx } from "clsx";
import { hatById, hatImage } from "@/lib/cosmetics/hats";

/**
 * A citizen's profile picture, with the hat they wear on top. A citizen
 * without a picture gets their initial, so a hat still has a head to sit on.
 *
 * The hat sticks out above the picture: leave room above it (about 60% of
 * `size`) wherever a hat may be worn.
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
  /** The hat worn, if any. */
  hat?: string | null;
  /** Width and height in pixels. */
  size: number;
  className?: string;
}) {
  const worn = hatById(hat);
  return (
    <span
      className={clsx("relative inline-block shrink-0", className)}
      style={{ width: size, height: size }}
      data-hat={worn?.id}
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
        <Image
          src={hatImage(worn.id)}
          alt=""
          width={size}
          height={size}
          unoptimized
          className="pointer-events-none absolute left-1/2 object-contain object-bottom"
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
