"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

const ERRORS = ["insufficient_coins", "unknown_listing", "own_listing", "feature_disabled"];

/** Buys a listed hat, or withdraws it for its seller or an admin. */
export function HatListingButton({
  listing,
  name,
  price,
  action,
  affordable = true,
}: {
  listing: string;
  name: string;
  price: number;
  action: "buy" | "withdraw";
  affordable?: boolean;
}) {
  const t = useTranslations("games.exchange.listing");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run() {
    const question =
      action === "withdraw"
        ? t("confirmWithdraw", { name })
        : price > 0
          ? t("confirmBuy", { name, coins: price })
          : t("confirmTake", { name, coins: -price });
    if (!window.confirm(question)) return;
    setError(null);
    startTransition(async () => {
      const { error } =
        action === "buy"
          ? await createClient().rpc("buy_hat", { listing_id: listing })
          : await createClient().rpc("withdraw_hat_listing", { listing_id: listing });
      if (error) {
        const code = ERRORS.find((known) => error.message.includes(known)) ?? "failed";
        setError(t(`errors.${code}`));
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        onClick={run}
        disabled={pending || (action === "buy" && !affordable)}
        className={
          action === "buy"
            ? "font-display border border-atzar-gold px-4 py-2 text-xs uppercase tracking-widest text-atzar-gold hover:bg-atzar-gold hover:text-party-black disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-atzar-gold"
            : "border border-party-cream/30 px-3 py-1.5 text-xs uppercase tracking-widest text-party-cream/70 hover:border-party-red hover:text-party-red disabled:opacity-40"
        }
      >
        {pending ? t("pending") : action === "buy" ? (price > 0 ? t("buy") : t("take")) : t("withdraw")}
      </button>
      {action === "buy" && !affordable && (
        <span className="text-[10px] uppercase tracking-widest text-party-cream/40">{t("cannotAfford")}</span>
      )}
      {error && (
        <p role="alert" className="text-xs text-party-red">
          {error}
        </p>
      )}
    </div>
  );
}
