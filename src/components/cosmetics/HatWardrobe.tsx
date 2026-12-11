"use client";

import { useState, useTransition } from "react";
import Image from "next/image";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { HATS, RARITIES, hatImage } from "@/lib/cosmetics/hats";
import { createClient } from "@/lib/supabase/client";

/** The citizen's hats, to choose the one worn on their picture. */
export function HatWardrobe({ owned, worn }: { owned: string[]; worn: string | null }) {
  const t = useTranslations("auth.profile.hat");
  const tHats = useTranslations("games.hats");
  const router = useRouter();
  const [current, setCurrent] = useState(worn);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function wear(hat: string | null) {
    setError(null);
    startTransition(async () => {
      const { error } = await createClient().rpc("equip_hat", { hat_id: hat });
      if (error) {
        setError(t("failed"));
        return;
      }
      setCurrent(hat);
      // The picture at the top of the file.
      router.refresh();
    });
  }

  const hats = HATS.filter((hat) => owned.includes(hat.id));
  const option = (selected: boolean) =>
    clsx(
      "flex flex-col items-center gap-1 border p-2 text-center disabled:opacity-50",
      selected ? "border-atzar-gold bg-atzar-gold/10" : "border-party-cream/15 hover:border-party-cream/50",
    );

  return (
    <div>
      <p className="mb-1 text-xs uppercase tracking-widest text-party-cream/50">{t("title")}</p>
      <p className="mb-4 text-sm text-party-cream/60">{t("hint")}</p>
      {hats.length === 0 ? (
        <p className="text-sm text-party-cream/60">
          {t("empty")}{" "}
          <Link href="/games/lootbox" className="text-atzar-gold underline underline-offset-4">
            {t("toCrates")}
          </Link>
        </p>
      ) : (
        <div className="grid grid-cols-3 gap-2 sm:grid-cols-5" role="radiogroup" aria-label={t("title")}>
          <button
            type="button"
            role="radio"
            aria-checked={current === null}
            onClick={() => wear(null)}
            disabled={pending}
            className={option(current === null)}
          >
            <span className="flex h-12 w-12 items-center justify-center text-2xl text-party-cream/40">∅</span>
            <span className="text-[10px] uppercase tracking-widest text-party-cream/70">{t("none")}</span>
          </button>
          {hats.map((hat) => (
            <button
              key={hat.id}
              type="button"
              role="radio"
              aria-checked={current === hat.id}
              onClick={() => wear(hat.id)}
              disabled={pending}
              className={option(current === hat.id)}
            >
              <Image src={hatImage(hat.id)} alt="" width={48} height={48} unoptimized className="h-12 w-12 object-contain" />
              <span className="text-[10px] uppercase tracking-widest text-party-cream/80">
                {tHats(`names.${hat.id}`)}
              </span>
              <span className={clsx("text-[9px] uppercase tracking-widest", RARITIES[hat.rarity].text)}>
                {tHats(`rarities.${hat.rarity}`)}
              </span>
            </button>
          ))}
        </div>
      )}
      {error && (
        <p role="alert" className="mt-2 text-xs text-party-red">
          {error}
        </p>
      )}
    </div>
  );
}
