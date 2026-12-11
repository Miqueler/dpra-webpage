import { formatBytes } from "@/lib/stickers";

/** A bar of how much of a quota is used, with the figure above it and the share below. */
export function UsageMeter({
  label,
  bytes,
  quota,
  detail,
  share,
  locale,
}: {
  label: string;
  bytes: number;
  quota: number;
  /** Beside the figure, e.g. how many photos it is. */
  detail?: string;
  /** The line under the bar, given the percentage and the quota. */
  share: (values: { percent: string; quota: string }) => string;
  locale: string;
}) {
  const percent = (bytes / quota) * 100;
  return (
    <div className="min-w-0">
      <p className="text-xs uppercase tracking-widest text-party-cream/50">{label}</p>
      <p className="mt-1 text-sm text-party-cream">
        <span className="font-display mr-2 text-2xl text-atzar-gold">{formatBytes(bytes, locale)}</span>
        {detail}
      </p>
      <div
        className="mt-3 h-2 w-full max-w-md bg-party-cream/10"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={quota}
        aria-valuenow={bytes}
      >
        <div
          className={percent >= 80 ? "h-full bg-party-red" : "h-full bg-atzar-gold"}
          style={{ width: `${Math.min(100, percent)}%` }}
        />
      </div>
      <p className="mt-2 text-xs text-party-cream/50">
        {share({
          percent: percent.toLocaleString(locale, { maximumFractionDigits: 1 }),
          quota: formatBytes(quota, locale),
        })}
      </p>
    </div>
  );
}
