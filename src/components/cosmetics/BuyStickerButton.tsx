"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

const ERRORS = ["insufficient_coins", "already_owned", "not_for_sale", "feature_disabled"];

export function BuyStickerButton({
  sticker,
  name,
  price,
  owned,
  affordable,
}: {
  sticker: string;
  name: string;
  price: number;
  owned: boolean;
  affordable: boolean;
}) {
  const t = useTranslations("games.stickers.shop");
  const router = useRouter();
  const [bought, setBought] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (owned || bought) {
    return (
      <p role={bought ? "status" : undefined} className="text-xs uppercase tracking-widest text-atzar-gold">
        {bought ? t("bought", { name }) : t("owned")}
      </p>
    );
  }

  function buy() {
    if (!window.confirm(t("confirm", { name, price }))) return;
    setError(null);
    startTransition(async () => {
      const { error } = await createClient().rpc("buy_sticker", { sticker_id: sticker });
      if (error) {
        const code = ERRORS.find((known) => error.message.includes(known)) ?? "failed";
        setError(t(`errors.${code}`));
        return;
      }
      setBought(true);
      // The balance in the header and on this page.
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        onClick={buy}
        disabled={pending || !affordable}
        className="font-display border border-atzar-gold px-4 py-2 text-xs uppercase tracking-widest text-atzar-gold hover:bg-atzar-gold hover:text-party-black disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-atzar-gold"
      >
        {t("buy", { price })}
      </button>
      {!affordable && <span className="text-[10px] uppercase tracking-widest text-party-cream/40">{t("cannotAfford")}</span>}
      {error && (
        <p role="alert" className="text-xs text-party-red">
          {error}
        </p>
      )}
    </div>
  );
}
