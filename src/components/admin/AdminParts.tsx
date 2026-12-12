import type { ReactNode } from "react";
import { clsx } from "clsx";
import { PosterCard } from "@/components/ui/PosterCard";

/** A headline figure. */
export function Stat({ label, value, hint, accent }: { label: string; value: ReactNode; hint?: string; accent?: boolean }) {
  return (
    <PosterCard className="p-4 sm:p-5">
      <p className="text-xs uppercase tracking-widest text-party-cream/50">{label}</p>
      <p className={clsx("font-display mt-1 text-2xl", accent ? "text-atzar-gold" : "text-party-cream")}>{value}</p>
      {hint && <p className="mt-1 text-xs text-party-cream/40">{hint}</p>}
    </PosterCard>
  );
}

/** One line of a citizen's file. */
export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs uppercase tracking-widest text-party-cream/50">{label}</dt>
      <dd className="mt-1 break-words text-sm text-party-cream">{children}</dd>
    </div>
  );
}

/** A section card with a title and, optionally, a line of explanation. */
export function Panel({
  title,
  hint,
  children,
  className,
}: {
  title: string;
  hint?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <PosterCard className={clsx("mb-8", className)}>
      <h3 className={clsx("font-display text-xl uppercase tracking-wide text-party-cream", hint ? "mb-1" : "mb-4")}>
        {title}
      </h3>
      {hint && <p className="mb-4 text-xs text-party-cream/50">{hint}</p>}
      {children}
    </PosterCard>
  );
}

/** A plain table: a header row, then the rows, scrolling sideways on a phone. */
export function DataTable({
  head,
  rows,
  align,
  minWidth = 480,
}: {
  head: string[];
  rows: ReactNode[][];
  /** Which columns are numbers, aligned right. */
  align?: ("left" | "right")[];
  minWidth?: number;
}) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse text-sm" style={{ minWidth }}>
        <thead>
          <tr className="border-b border-party-cream/20 text-xs uppercase tracking-widest text-party-cream/50">
            {head.map((label, i) => (
              <th key={label} className={clsx("py-3 pr-4 font-normal", align?.[i] === "right" ? "text-right" : "text-left")}>
                {label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, r) => (
            <tr key={r} className="border-b border-party-cream/10 align-top">
              {cells.map((cell, i) => (
                <td
                  key={i}
                  className={clsx(
                    "py-2 pr-4",
                    align?.[i] === "right" ? "text-right tabular-nums text-party-cream" : "text-party-cream/80",
                  )}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
