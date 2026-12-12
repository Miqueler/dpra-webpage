import { REGION_FILL, REGION_OPACITY } from "@/lib/map";
import { LIBERATION_LEVELS, levelRange } from "@/lib/territory";

/** What each shade of red on the map means. */
export function TerritoryLegend({
  title,
  label,
}: {
  title: string;
  /** The words for a level, given the stickers it stands for. */
  label: (level: number, range: [number, number]) => string;
}) {
  const levels = Array.from({ length: LIBERATION_LEVELS }, (_, i) => i + 1);
  return (
    <figure className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-party-cream/70">
      <figcaption className="uppercase tracking-widest text-party-cream/50">{title}</figcaption>
      <ul className="flex flex-wrap items-center gap-x-4 gap-y-2">
        {levels.map((level) => {
          const liberated = level === LIBERATION_LEVELS;
          return (
            <li key={level} className="flex items-center gap-2">
              <span
                aria-hidden
                className="inline-block h-3.5 w-4 rounded-[2px] bg-party-cream"
                style={{
                  backgroundImage: `linear-gradient(rgba(163,32,30,${REGION_OPACITY[level]}), rgba(163,32,30,${REGION_OPACITY[level]}))`,
                  outline: liberated ? "2px solid #f1e9d8" : `1px solid ${REGION_FILL}`,
                  outlineOffset: liberated ? 0 : -1,
                }}
              />
              {label(level, levelRange(level))}
            </li>
          );
        })}
      </ul>
    </figure>
  );
}
