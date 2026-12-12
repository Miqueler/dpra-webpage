"use client";

import { useState, useTransition } from "react";
import { clsx } from "clsx";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { affordableShares, buyQuote, sellQuote, tradeLimit } from "@/lib/market/quote";
import { TRADE_ERRORS } from "@/lib/market/companies";
import { formatPrice } from "@/lib/market/format";

type Side = "buy" | "sell";

/** Buying or selling shares of one company, with a quote before confirming. */
export function TradeForm({
  symbol,
  company,
  price,
  liquidity,
  coins,
  held,
  onTraded,
}: {
  symbol: string;
  company: string;
  price: number;
  /** The company's liquidity, in shares. */
  liquidity: number;
  /** The citizen's balance. */
  coins: number;
  /** Shares of this company the citizen owns. */
  held: number;
  /** After a trade, to read the market again. */
  onTraded?: () => void;
}) {
  const t = useTranslations("market.trade");
  const locale = useLocale();
  const router = useRouter();
  const [side, setSide] = useState<Side>("buy");
  const [input, setInput] = useState("1");
  const [message, setMessage] = useState<{ kind: "status" | "alert"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const shares = /^\d+$/.test(input.trim()) ? Number(input.trim()) : NaN;
  const limit = tradeLimit(liquidity);
  const most = side === "buy" ? affordableShares(price, liquidity, coins) : held;
  const quote = side === "buy" ? buyQuote(price, liquidity, shares) : sellQuote(price, liquidity, shares);
  const tooMany = Number.isInteger(shares) && (side === "buy" ? shares > limit : shares > held);
  const unaffordable = side === "buy" && quote !== null && quote.coins > coins;
  const canSend = quote !== null && !tooMany && !unaffordable && !pending;

  function send(event: React.FormEvent) {
    event.preventDefault();
    if (!quote || !canSend) return;
    const ask = side === "buy" ? "confirmBuy" : "confirmSell";
    if (!window.confirm(t(ask, { shares, company, coins: quote.coins }))) return;
    setMessage(null);
    startTransition(async () => {
      const supabase = createClient();
      const result =
        side === "buy"
          ? await supabase.rpc("market_buy", { company: symbol, shares })
          : await supabase.rpc("market_sell", { company: symbol, shares });
      if (result.error) {
        const code = TRADE_ERRORS.find((known) => result.error.message.includes(known)) ?? "failed";
        setMessage({ kind: "alert", text: t(`errors.${code}`) });
        return;
      }
      const row = result.data?.[0] as { paid?: number; received?: number } | undefined;
      const moved = side === "buy" ? row?.paid : row?.received;
      setMessage({
        kind: "status",
        text: t(side === "buy" ? "bought" : "sold", { shares, coins: moved ?? quote.coins }),
      });
      onTraded?.();
      // The balance in the header, the holding and the portfolio.
      router.refresh();
    });
  }

  return (
    <form onSubmit={send} className="border border-party-cream/15 bg-party-black-soft p-4">
      <h2 className="font-display mb-3 text-lg uppercase tracking-wide text-party-cream">{t("title")}</h2>
      <div className="mb-4 grid grid-cols-2" role="group">
        {(["buy", "sell"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={side === option}
            onClick={() => {
              setSide(option);
              setMessage(null);
            }}
            className={clsx(
              "font-display border py-2 text-sm uppercase tracking-widest",
              side === option
                ? option === "buy"
                  ? "border-atzar-gold bg-atzar-gold text-party-black"
                  : "border-party-red bg-party-red text-party-cream"
                : "border-party-cream/20 text-party-cream/60 hover:text-party-cream",
            )}
          >
            {t(option)}
          </button>
        ))}
      </div>

      <label className="mb-1 block text-xs uppercase tracking-widest text-party-cream/50" htmlFor={`shares-${symbol}`}>
        {t("shares")}
      </label>
      <div className="mb-3 flex gap-2">
        <input
          id={`shares-${symbol}`}
          inputMode="numeric"
          value={input}
          onChange={(event) => setInput(event.target.value)}
          className="w-full border border-party-cream/20 bg-party-black px-3 py-2 tabular-nums text-party-cream focus:border-atzar-gold focus:outline-none"
        />
        <button
          type="button"
          onClick={() => setInput(String(Math.max(0, most)))}
          disabled={most < 1}
          className="whitespace-nowrap border border-party-cream/20 px-3 text-xs uppercase tracking-widest text-party-cream/70 hover:text-party-cream disabled:opacity-40"
        >
          {t("max", { count: most })}
        </button>
      </div>

      <p className="mb-4 min-h-10 text-sm text-party-cream/70" aria-live="polite">
        {!Number.isInteger(shares) || shares < 1
          ? t("errors.invalid_shares")
          : side === "buy" && shares > limit
            ? t("limit", { count: limit })
            : side === "sell" && shares > held
              ? t("errors.not_enough_shares")
              : quote &&
                t(side === "buy" ? "buyQuote" : "sellQuote", {
                  shares,
                  coins: quote.coins,
                  after: formatPrice(quote.after, locale),
                })}
        {unaffordable && <span className="mt-1 block text-party-red">{t("errors.insufficient_coins")}</span>}
      </p>

      <button
        type="submit"
        disabled={!canSend}
        className={clsx(
          "font-display w-full border py-2 text-sm uppercase tracking-widest disabled:cursor-not-allowed disabled:opacity-40",
          side === "buy"
            ? "border-atzar-gold text-atzar-gold hover:bg-atzar-gold hover:text-party-black"
            : "border-party-red text-party-red hover:bg-party-red hover:text-party-cream",
        )}
      >
        {pending ? t("pending") : t(side)}
      </button>

      {message && (
        <p
          role={message.kind}
          className={clsx("mt-3 text-sm", message.kind === "alert" ? "text-party-red" : "text-atzar-gold")}
        >
          {message.text}
        </p>
      )}
    </form>
  );
}
