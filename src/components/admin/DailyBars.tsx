import { clsx } from "clsx";

export type DailyPoint = { day: string; value: number };

/**
 * One measure, one bar per day: the shape of the last weeks at a glance.
 * Each bar names its day and value on hover (and to screen readers), and
 * the figures are also there as a table.
 */
export function DailyBars({
  title,
  points,
  locale,
  summary,
  tableLabels,
  tone = "red",
}: {
  title: string;
  points: DailyPoint[];
  locale: string;
  /** Under the title, given the total and the busiest day's value. */
  summary: (values: { total: string; peak: string }) => string;
  tableLabels: { show: string; day: string; value: string };
  tone?: "red" | "gold";
}) {
  const number = new Intl.NumberFormat(locale);
  const date = (day: string, style: "short" | "long") =>
    new Date(`${day}T12:00:00Z`).toLocaleDateString(locale, {
      day: "numeric",
      month: style === "short" ? "short" : "long",
      ...(style === "long" ? { weekday: "short" } : {}),
      timeZone: "UTC",
    });
  const total = points.reduce((sum, p) => sum + p.value, 0);
  const peak = Math.max(0, ...points.map((p) => p.value));

  return (
    <figure className="min-w-0">
      <figcaption className="mb-3">
        <p className="text-xs uppercase tracking-widest text-party-cream/60">{title}</p>
        <p className="text-xs text-party-cream/40">{summary({ total: number.format(total), peak: number.format(peak) })}</p>
      </figcaption>
      <div className="relative">
        <ul className="flex h-28 items-end gap-[2px] border-b border-party-cream/25" aria-label={title}>
          {points.map((point) => {
            const label = `${date(point.day, "long")}: ${number.format(point.value)}`;
            return (
              <li key={point.day} className="group relative flex h-full flex-1 items-end">
                <span className="sr-only">{label}</span>
                <span
                  aria-hidden
                  className={clsx(
                    "block w-full rounded-t-[4px] transition-opacity group-hover:opacity-80",
                    tone === "gold" ? "bg-atzar-gold" : "bg-party-red",
                  )}
                  style={{ height: peak ? `${(point.value / peak) * 100}%` : 0, minHeight: point.value ? 2 : 0 }}
                />
                <span
                  aria-hidden
                  className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap border border-party-cream/20 bg-party-black px-2 py-1 text-[11px] text-party-cream group-hover:block"
                >
                  {label}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
      {points.length > 0 && (
        <div aria-hidden className="mt-1 flex justify-between text-[10px] uppercase tracking-widest text-party-cream/40">
          <span>{date(points[0].day, "short")}</span>
          <span>{date(points[points.length - 1].day, "short")}</span>
        </div>
      )}
      <details className="mt-2 text-xs text-party-cream/60">
        <summary className="cursor-pointer text-party-cream/40 hover:text-party-cream">{tableLabels.show}</summary>
        <table className="mt-2 w-full text-left">
          <thead>
            <tr className="text-party-cream/40">
              <th className="font-normal">{tableLabels.day}</th>
              <th className="text-right font-normal">{tableLabels.value}</th>
            </tr>
          </thead>
          <tbody>
            {points.map((point) => (
              <tr key={point.day}>
                <td>{date(point.day, "long")}</td>
                <td className="text-right tabular-nums">{number.format(point.value)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
