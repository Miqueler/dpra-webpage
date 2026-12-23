"use client";

import { useMemo, useState, useTransition } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { FINISH_ORDER, RARITIES, RARITY_ORDER, hatById, type Finish, type Rarity } from "@/lib/cosmetics/hats";
import { HatImage } from "./HatImage";

/** The lowest and highest prices a hat may be listed for; negative means the seller pays. */
export const MIN_PRICE = -1000;
export const MAX_PRICE = 10000;

const ERRORS = ["insufficient_coins", "not_owned", "invalid_price", "too_many_listings", "feature_disabled"];

/**
 * Puts a copy of one of the citizen's hats on the market. The picker shows
 * every hat the citizen owns — plain, as that's what actually gets listed —
 * with a badge for any finish they've found for it, so "I have a golden
 * fedora" stays visible even though only the plain copy is ever for sale
 * (finishes are a permanent, account-bound find: guide/08-online-machine-
 * and-badges.md and migration 0032 explain why).
 */
export function SellHatForm({
  owned,
  finishes = [],
}: {
  owned: { hat: string; copies: number }[];
  /** The finishes found, for each hat. */
  finishes?: { hat: string; finish: Finish }[];
}) {
  const t = useTranslations("games.exchange.sell");
  const tExchange = useTranslations("games.exchange");
  const tHats = useTranslations("games.hats");
  const router = useRouter();
  const [hat, setHat] = useState(owned[0]?.hat ?? "");
  const [query, setQuery] = useState("");
  const [rarity, setRarity] = useState<Rarity | "all">("all");
  const [price, setPrice] = useState("50");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const finishesOf = useMemo(() => {
    const map = new Map<string, Finish[]>();
    for (const f of finishes) map.set(f.hat, [...(map.get(f.hat) ?? []), f.finish]);
    return map;
  }, [finishes]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return owned.filter((o) => {
      const def = hatById(o.hat);
      if (!def) return false;
      if (rarity !== "all" && def.rarity !== rarity) return false;
      return !q || tHats(`names.${o.hat}`).toLowerCase().includes(q);
    });
  }, [owned, query, rarity, tHats]);

  if (owned.length === 0) return <p className="text-sm text-party-cream/60">{t("nothing")}</p>;

  const amount = Number(price);
  const valid = price.trim() !== "" && Number.isInteger(amount) && amount >= MIN_PRICE && amount <= MAX_PRICE;
  const copies = owned.find((o) => o.hat === hat)?.copies ?? 0;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!valid || !hat) return;
    if (amount < 0 && !window.confirm(t("confirmNegative", { coins: -amount }))) return;
    setMessage(null);
    startTransition(async () => {
      const { error } = await createClient().rpc("list_hat", { hat_id: hat, asking: amount });
      if (error) {
        const code = ERRORS.find((known) => error.message.includes(known)) ?? "failed";
        setMessage({ ok: false, text: t(`errors.${code}`) });
        return;
      }
      setMessage({ ok: true, text: t("listed", { name: tHats(`names.${hat}`) }) });
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t("search")}
          aria-label={t("search")}
          className="min-w-0 flex-1 border border-party-cream/30 bg-party-black px-3 py-2 text-sm text-party-cream placeholder:text-party-cream/40 focus:border-party-red focus:outline-none"
        />
        <select
          value={rarity}
          onChange={(e) => setRarity(e.target.value as Rarity | "all")}
          className="border border-party-cream/30 bg-party-black px-2 py-2 text-xs uppercase tracking-wide text-party-cream focus:border-party-red focus:outline-none"
        >
          <option value="all">{tExchange("allRarities")}</option>
          {RARITY_ORDER.map((r) => (
            <option key={r} value={r}>
              {tHats(`rarities.${r}`)}
            </option>
          ))}
        </select>
      </div>

      {shown.length === 0 ? (
        <p className="text-sm text-party-cream/60">{t("noMatches")}</p>
      ) : (
        <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6" role="radiogroup" aria-label={t("hat")}>
          {shown.map((o) => {
            const def = hatById(o.hat)!;
            const hatFinishes = finishesOf.get(o.hat) ?? [];
            return (
              <li key={o.hat}>
                <button
                  type="button"
                  role="radio"
                  aria-checked={hat === o.hat}
                  onClick={() => setHat(o.hat)}
                  className={clsx(
                    "flex w-full flex-col items-center gap-1 border p-2 text-center hover:bg-party-cream/5",
                    hat === o.hat ? "border-atzar-gold bg-atzar-gold/10" : RARITIES[def.rarity].border,
                  )}
                >
                  <HatImage hat={o.hat} pixels={48} className="h-12 w-12" />
                  <span className="truncate text-[10px] uppercase tracking-widest text-party-cream/80">
                    {tHats(`names.${o.hat}`)}
                  </span>
                  <span className={clsx("text-[10px]", RARITIES[def.rarity].text)}>{t("copies", { count: o.copies })}</span>
                  {hatFinishes.length > 0 && (
                    <span className="flex flex-wrap items-center justify-center gap-1" aria-hidden>
                      {FINISH_ORDER.filter((f) => hatFinishes.includes(f)).map((f) => (
                        <HatImage key={f} hat={o.hat} finish={f} pixels={14} className="h-3.5 w-3.5 opacity-80" />
                      ))}
                    </span>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {finishesOf.size > 0 && <p className="text-xs text-party-cream/50">{t("finishNote")}</p>}

      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-xs uppercase tracking-widest text-party-cream/60">
          {t("price")}
          <input
            type="number"
            inputMode="numeric"
            step={1}
            min={MIN_PRICE}
            max={MAX_PRICE}
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            aria-invalid={!valid}
            className="w-32 border border-party-cream/30 bg-party-black px-3 py-2 text-sm text-party-cream"
          />
        </label>
        <button
          type="submit"
          disabled={!valid || !hat || pending}
          className="font-display border border-party-red bg-party-red px-5 py-2 text-sm uppercase tracking-widest text-party-cream hover:bg-party-red-dark disabled:cursor-not-allowed disabled:opacity-40"
        >
          {pending ? t("listing") : t("submit")}
        </button>
      </div>
      <p className="text-xs text-party-cream/60">
        {!valid
          ? t("range", { min: MIN_PRICE, max: MAX_PRICE })
          : amount < 0
            ? t("negative", { coins: -amount })
            : amount === 0
              ? t("free")
              : t("positive", { coins: amount })}
      </p>
      {copies === 1 && <p className="text-xs text-party-red">{t("lastCopy")}</p>}
      {message && (
        <p role={message.ok ? "status" : "alert"} className={message.ok ? "text-sm text-atzar-gold" : "text-sm text-party-red"}>
          {message.text}
        </p>
      )}
    </form>
  );
}
