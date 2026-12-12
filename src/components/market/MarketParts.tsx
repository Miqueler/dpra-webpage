import { clsx } from "clsx";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { formatMarketTime, formatPercent } from "@/lib/market/format";
import type { MarketNews } from "@/types/database";

/** A change with an arrow and words, so it never relies on colour alone. */
export function Change({ value, className }: { value: number | null; className?: string }) {
  const t = useTranslations("market.change");
  const locale = useLocale();
  if (value === null) return <span className={clsx("text-party-cream/40", className)}>—</span>;
  const rounded = Math.round(value * 1000) / 1000;
  const percent = formatPercent(Math.abs(rounded), locale, false);
  const label = rounded > 0 ? t("up", { percent }) : rounded < 0 ? t("down", { percent }) : t("flat");
  return (
    <span
      className={clsx(
        "whitespace-nowrap tabular-nums",
        rounded > 0 ? "text-atzar-gold-bright" : rounded < 0 ? "text-party-red" : "text-party-cream/60",
        className,
      )}
      title={label}
    >
      <span aria-hidden>{rounded > 0 ? "▲ " : rounded < 0 ? "▼ " : "■ "}</span>
      <span aria-hidden>{formatPercent(rounded, locale)}</span>
      <span className="sr-only">{label}</span>
    </span>
  );
}

/** The last day's prices as a tiny line; the change beside it says the same in words. */
export function Sparkline({ points, className }: { points: number[]; className?: string }) {
  if (points.length < 2) return <span className={className} />;
  const low = Math.min(...points);
  const high = Math.max(...points);
  const span = high - low || 1;
  const path = points
    .map((p, i) => `${((i / (points.length - 1)) * 100).toFixed(2)},${(28 - ((p - low) / span) * 26).toFixed(2)}`)
    .join(" ");
  const up = points[points.length - 1] >= points[0];
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" aria-hidden className={clsx("h-8 w-24", className)}>
      <polyline
        points={path}
        fill="none"
        strokeWidth={2}
        vectorEffect="non-scaling-stroke"
        strokeLinejoin="round"
        strokeLinecap="round"
        className={up ? "stroke-atzar-gold" : "stroke-party-red"}
      />
    </svg>
  );
}

export type NewsItem = Pick<MarketNews, "id" | "kind" | "symbol" | "shock" | "published_at">;

/** The market's news, newest first, each with the real case it is based on. */
export function MarketNewsList({
  items,
  references,
  emptyText,
}: {
  items: NewsItem[];
  /** Event kind → the address of the real case. */
  references: Record<string, string>;
  emptyText: string;
}) {
  const t = useTranslations("market");
  const locale = useLocale();
  const known = items.filter((item) => t.has(`events.${item.kind}.headline`));
  if (known.length === 0) return <p className="text-sm text-party-cream/60">{emptyText}</p>;

  return (
    <ol className="divide-y divide-party-cream/10">
      {known.map((item) => {
        const company = item.symbol && t.has(`companies.${item.symbol}.name`) ? t(`companies.${item.symbol}.name`) : null;
        const reference = references[item.kind];
        return (
          <li key={item.id} className="py-4">
            <p className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs uppercase tracking-widest text-party-cream/50">
              <time dateTime={item.published_at}>{formatMarketTime(item.published_at, locale)}</time>
              {item.symbol ? (
                <Link href={`/games/market/${item.symbol}`} className="text-party-cream/80 hover:text-party-red">
                  {item.symbol}
                </Link>
              ) : (
                <span className="text-party-red">{t("news.whole")}</span>
              )}
              <Change value={Number(item.shock) / 100} />
            </p>
            <p className="text-party-cream">
              {t(`events.${item.kind}.headline`, { company: company ?? t("news.whole") })}
            </p>
            <p className="mt-1 text-xs text-party-cream/50">
              {t("news.real")}: {t(`events.${item.kind}.real`)}
              {reference && (
                <>
                  {" "}
                  <a
                    href={reference}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline underline-offset-2 hover:text-party-cream"
                  >
                    ({t("news.source")})
                  </a>
                </>
              )}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
