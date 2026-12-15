import type { WornHat } from "@/lib/cosmetics/hats";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { Avatar } from "@/components/cosmetics/Avatar";
import { formatCoins } from "@/lib/market/format";
import { sellQuote } from "@/lib/market/quote";
import type { MarketLeaderboardRow } from "@/types/database";

export type PortfolioLine = { symbol: string; shares: number; cost: number; price: number; liquidity: number };

/**
 * What the citizen owns, what it cost, and what selling it now would bring
 * in: selling pushes the price down, so that is less than shares × price.
 */
export function Portfolio({ lines }: { lines: PortfolioLine[] }) {
  const t = useTranslations("market");
  const locale = useLocale();
  if (lines.length === 0) return <p className="text-sm text-party-cream/60">{t("portfolio.empty")}</p>;

  const value = (line: PortfolioLine) => sellQuote(line.price, line.liquidity, line.shares)?.coins ?? 0;
  const worth = lines.reduce((sum, line) => sum + value(line), 0);
  const paid = lines.reduce((sum, line) => sum + line.cost, 0);
  const result = (value: number) => (
    <span className={value >= 0 ? "text-atzar-gold-bright" : "text-party-red"}>
      {value > 0 ? "+" : value < 0 ? "−" : ""}
      {formatCoins(Math.abs(value), locale)}¤
    </span>
  );

  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-[10px] uppercase tracking-widest text-party-cream/50">
          <th scope="col" className="py-1 font-normal">{t("portfolio.company")}</th>
          <th scope="col" className="py-1 text-right font-normal">{t("portfolio.shares")}</th>
          <th scope="col" className="py-1 text-right font-normal">{t("portfolio.value")}</th>
          <th scope="col" className="py-1 text-right font-normal">{t("portfolio.result")}</th>
        </tr>
      </thead>
      <tbody>
        {lines.map((line) => (
          <tr key={line.symbol} className="border-t border-party-cream/10">
            <td className="py-2">
              <Link href={`/games/market/${line.symbol}`} className="font-display tracking-widest text-party-cream hover:text-party-red">
                {line.symbol}
              </Link>
            </td>
            <td className="py-2 text-right tabular-nums">{line.shares}</td>
            <td className="py-2 text-right tabular-nums">{formatCoins(value(line), locale)}¤</td>
            <td className="py-2 text-right tabular-nums">{result(value(line) - line.cost)}</td>
          </tr>
        ))}
      </tbody>
      <tfoot>
        <tr className="border-t border-party-cream/30 font-display">
          <th scope="row" className="py-2 text-left font-normal uppercase tracking-widest">{t("portfolio.total")}</th>
          <td />
          <td className="py-2 text-right tabular-nums">{formatCoins(worth, locale)}¤</td>
          <td className="py-2 text-right tabular-nums">{result(worth - paid)}</td>
        </tr>
      </tfoot>
    </table>
  );
}

/** The best traders, each with their picture and the hat they wear. */
export function MarketLeaderboard({
  rows,
  hats,
}: {
  rows: MarketLeaderboardRow[];
  /** The hat each trader wears, by their id. */
  hats?: Map<string, string | WornHat>;
}) {
  const t = useTranslations("market.leaderboard");
  const locale = useLocale();
  if (rows.length === 0) return <p className="text-sm text-party-cream/60">{t("empty")}</p>;
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-[10px] uppercase tracking-widest text-party-cream/50">
          <th scope="col" className="py-1 font-normal">#</th>
          <th scope="col" className="py-1 font-normal">{t("citizen")}</th>
          <th scope="col" className="py-1 text-right font-normal">{t("profit")}</th>
          <th scope="col" className="py-1 text-right font-normal">{t("trades")}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          // Usernames are unique, and every version of market_leaderboard() returns them.
          <tr key={row.username} className="border-t border-party-cream/10">
            <td className="py-2 text-party-cream/50">{index + 1}</td>
            <td className="py-2">
              <span className="flex items-center gap-3">
                {/* Room above the picture for a hat. */}
                <Avatar
                  src={row.avatar_url}
                  username={row.username}
                  hat={hats?.get(row.user_id)}
                  size={28}
                  className="mt-3"
                />
                <span className="text-party-cream">{row.username}</span>
              </span>
            </td>
            <td className={`py-2 text-right tabular-nums ${row.profit >= 0 ? "text-atzar-gold-bright" : "text-party-red"}`}>
              {row.profit > 0 ? "+" : row.profit < 0 ? "−" : ""}
              {formatCoins(Math.abs(row.profit), locale)}¤
            </td>
            <td className="py-2 text-right tabular-nums text-party-cream/70">{row.trades}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
