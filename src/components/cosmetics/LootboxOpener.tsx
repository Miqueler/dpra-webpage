"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { LOOTBOX_PRICE, RARITIES, hatImage } from "@/lib/cosmetics/hats";
import { createClient } from "@/lib/supabase/client";
import type { OpenedLootbox } from "@/types/database";

/** Opens supply crates: pays, shows the hat that came out, and offers to wear it. */
export function LootboxOpener({ affordable }: { affordable: boolean }) {
  const t = useTranslations("games.lootbox");
  const tHats = useTranslations("games.hats");
  const router = useRouter();
  const [opened, setOpened] = useState<OpenedLootbox | null>(null);
  const [wearing, setWearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function open() {
    setError(null);
    setOpened(null);
    setWearing(false);
    startTransition(async () => {
      const { data, error } = await createClient().rpc("open_lootbox");
      const box = data?.[0];
      if (error || !box) {
        setError(t(error?.message.includes("insufficient_coins") ? "errors.insufficient_coins" : "errors.failed"));
        return;
      }
      setOpened(box);
      // The balance and the collection.
      router.refresh();
    });
  }

  function wear(hat: string) {
    startTransition(async () => {
      const { error } = await createClient().rpc("equip_hat", { hat_id: hat });
      if (error) {
        setError(t("errors.failed"));
        return;
      }
      setWearing(true);
      router.refresh();
    });
  }

  const rarity = opened ? RARITIES[opened.rarity] : null;

  return (
    <div className="flex flex-col items-center gap-5">
      {opened && rarity && (
        <div
          role="status"
          className={clsx(
            "lootbox-reveal flex w-full max-w-xs flex-col items-center gap-3 border-2 bg-party-black p-6 text-center",
            rarity.border,
          )}
        >
          <Image src={hatImage(opened.hat)} alt="" width={128} height={128} unoptimized className="h-32 w-32 object-contain" />
          <p className={clsx("font-display text-xs uppercase tracking-[0.3em]", rarity.text)}>
            {tHats(`rarities.${opened.rarity}`)}
          </p>
          <p className="font-display text-2xl uppercase tracking-wide text-party-cream">
            {tHats(`names.${opened.hat}`)}
          </p>
          <p className="text-sm text-party-cream/70">
            {opened.duplicate ? t("duplicate", { coins: opened.refund }) : t("new")}
          </p>
          {!opened.duplicate &&
            (wearing ? (
              <p className="text-xs uppercase tracking-widest text-atzar-gold">{t("wearing")}</p>
            ) : (
              <button
                type="button"
                onClick={() => wear(opened.hat)}
                disabled={pending}
                className="font-display border border-party-cream/40 px-4 py-2 text-xs uppercase tracking-widest text-party-cream hover:bg-party-cream hover:text-party-black disabled:opacity-50"
              >
                {t("wear")}
              </button>
            ))}
        </div>
      )}

      <button
        type="button"
        onClick={open}
        disabled={pending || !affordable}
        className={clsx(
          "font-display border border-atzar-gold bg-atzar-gold px-6 py-3 text-sm uppercase tracking-widest text-party-black hover:bg-atzar-gold-bright disabled:cursor-not-allowed disabled:opacity-40",
          pending && !opened && "lootbox-shake",
        )}
      >
        {pending && !opened
          ? t("opening")
          : t(opened ? "another" : "open", { price: LOOTBOX_PRICE })}
      </button>
      {!affordable && !pending && (
        <p className="text-xs uppercase tracking-widest text-party-cream/40">{t("cannotAfford")}</p>
      )}
      {error && (
        <p role="alert" className="text-sm text-party-red">
          {error}
        </p>
      )}
    </div>
  );
}
