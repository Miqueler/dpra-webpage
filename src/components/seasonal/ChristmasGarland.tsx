const BULB_COUNT = 28;
// Party-red, ATZAR gold, party-cream — the poster palette, not generic Christmas lights.
const BULB_COLORS = ["#a3201e", "#d9a441", "#f1e9d8"];

/** A string of twinkling lights draped along the top of the viewport. */
export function ChristmasGarland() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-x-0 top-0 z-40 flex h-3 justify-between px-2">
      {Array.from({ length: BULB_COUNT }).map((_, i) => (
        <span
          key={i}
          className="mt-1 h-1.5 w-1.5 rounded-full motion-safe:animate-pulse"
          style={{
            backgroundColor: BULB_COLORS[i % BULB_COLORS.length],
            boxShadow: `0 0 6px ${BULB_COLORS[i % BULB_COLORS.length]}`,
            animationDelay: `${(i % 7) * 0.3}s`,
            animationDuration: "2.4s",
          }}
        />
      ))}
    </div>
  );
}
