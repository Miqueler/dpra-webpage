"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

/** The lowest and highest prices a hat may be listed for; negative means the seller pays. */
export const MIN_PRICE = -1000;
export const MAX_PRICE = 10000;

const ERRORS = ["insufficient_coins", "not_owned", "invalid_price", "too_many_listings", "feature_disabled"];

/** Puts a copy of one of the citizen's hats on the market. */
export function SellHatForm({ owned }: { owned: { hat: string; copies: number }[] }) {
  const t = useTranslations("games.exchange.sell");
  const tHats = useTranslations("games.hats");
  const router = useRouter();
  const [hat, setHat] = useState(owned[0]?.hat ?? "");
  const [price, setPrice] = useState("50");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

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
      <div className="flex flex-wrap items-end gap-4">
        <label className="flex flex-col gap-1 text-xs uppercase tracking-widest text-party-cream/60">
          {t("hat")}
          <select
            value={hat}
            onChange={(e) => setHat(e.target.value)}
            className="border border-party-cream/30 bg-party-black px-3 py-2 text-sm normal-case tracking-normal text-party-cream"
          >
            {owned.map((o) => (
              <option key={o.hat} value={o.hat}>
                {tHats(`names.${o.hat}`)} (×{o.copies})
              </option>
            ))}
          </select>
        </label>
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
          disabled={!valid || pending}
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
