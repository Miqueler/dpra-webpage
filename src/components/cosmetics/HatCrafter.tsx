"use client";

import Image from "next/image";
import { useState, useTransition } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { RARITIES, hatImage, type Rarity } from "@/lib/cosmetics/hats";

/** A hat the citizen has more than one copy of; `spare` is how many can be burned. */
export type SpareHat = { hat: string; rarity: Rarity; spare: number };

type Crafted = { crafted_hat: string; crafted_rarity: Rarity; upgraded: boolean };

/** Hats burned in each craft. */
export const CRAFT_COST = 3;

const ERRORS = ["craft_no_spares", "craft_same_rarity", "craft_top_rarity", "feature_disabled"];

/**
 * The crafting bench: pick three spare copies of one rarity and burn them for
 * a new hat, maybe of the next rarity up. A citizen's last copy of a hat is
 * never offered.
 */
export function HatCrafter({ spares }: { spares: SpareHat[] }) {
  const t = useTranslations("games.exchange.craft");
  const tHats = useTranslations("games.hats");
  const router = useRouter();
  const [chosen, setChosen] = useState<string[]>([]);
  const [result, setResult] = useState<Crafted | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const rarityOf = new Map(spares.map((s) => [s.hat, s.rarity]));
  const chosenRarity = chosen.length ? rarityOf.get(chosen[0]) : undefined;
  const left = (hat: string) =>
    (spares.find((s) => s.hat === hat)?.spare ?? 0) - chosen.filter((c) => c === hat).length;

  function pick(hat: string) {
    setResult(null);
    setError(null);
    // A hat of another rarity starts the selection over.
    if (rarityOf.get(hat) !== chosenRarity) setChosen([hat]);
    else if (chosen.length < CRAFT_COST && left(hat) > 0) setChosen([...chosen, hat]);
  }

  function craft() {
    setError(null);
    startTransition(async () => {
      const { data, error } = await createClient().rpc("craft_hats", { hat_ids: chosen });
      const row = data?.[0] as Crafted | undefined;
      if (error || !row) {
        const code = ERRORS.find((known) => error?.message.includes(known)) ?? "failed";
        setError(t(`errors.${code}`));
        return;
      }
      setResult(row);
      setChosen([]);
      router.refresh();
    });
  }

  if (spares.length === 0 && !result) {
    return <p className="text-sm text-party-cream/60">{t("noSpares")}</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center gap-3" aria-label={t("slots")}>
        {Array.from({ length: CRAFT_COST }, (_, i) => {
          const hat = chosen[i];
          return (
            <button
              key={i}
              type="button"
              disabled={!hat || pending}
              onClick={() => setChosen(chosen.filter((_, j) => j !== i))}
              aria-label={hat ? t("remove", { name: tHats(`names.${hat}`) }) : t("empty")}
              className={clsx(
                "flex h-20 w-20 items-center justify-center border-2 border-dashed",
                hat ? RARITIES[rarityOf.get(hat)!].border : "border-party-cream/20",
              )}
            >
              {hat && <Image src={hatImage(hat)} alt="" width={56} height={56} unoptimized className="h-14 w-14" />}
            </button>
          );
        })}
        <span aria-hidden className="font-display px-2 text-2xl text-party-cream/50">
          →
        </span>
        <button
          type="button"
          onClick={craft}
          disabled={chosen.length < CRAFT_COST || pending}
          className="font-display border border-atzar-gold px-5 py-3 text-sm uppercase tracking-widest text-atzar-gold hover:bg-atzar-gold hover:text-party-black disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:bg-transparent disabled:hover:text-atzar-gold"
        >
          {pending ? t("crafting") : t("button")}
        </button>
      </div>
      {chosenRarity && chosenRarity !== "legendary" && (
        <p className="-mt-3 text-xs text-party-cream/60">
          {t("chance", {
            rarity: tHats(`rarities.${chosenRarity}`),
            next: tHats(`rarities.${({ common: "rare", rare: "epic", epic: "legendary" } as const)[chosenRarity]}`),
          })}
        </p>
      )}

      {result && (
        <div
          role="status"
          className={clsx(
            "flex items-center gap-4 border p-4",
            RARITIES[result.crafted_rarity].border,
            result.upgraded && "craft-upgrade",
          )}
        >
          <Image src={hatImage(result.crafted_hat)} alt="" width={64} height={64} unoptimized className="h-16 w-16" />
          <div>
            <p className={clsx("font-display text-lg uppercase tracking-wide", RARITIES[result.crafted_rarity].text)}>
              {tHats(`names.${result.crafted_hat}`)}
            </p>
            <p className="text-sm text-party-cream/70">
              {result.upgraded
                ? t("upgraded", { rarity: tHats(`rarities.${result.crafted_rarity}`) })
                : t("same", { rarity: tHats(`rarities.${result.crafted_rarity}`) })}
            </p>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-party-red">
          {error}
        </p>
      )}

      <ul className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        {spares.map(({ hat, rarity }) => {
          const remaining = left(hat);
          return (
            <li key={hat}>
              <button
                type="button"
                onClick={() => pick(hat)}
                disabled={pending || remaining <= 0}
                className={clsx(
                  "flex w-full flex-col items-center gap-1 border p-2 text-center hover:bg-party-cream/5 disabled:cursor-not-allowed disabled:opacity-40",
                  RARITIES[rarity].border,
                )}
              >
                <Image src={hatImage(hat)} alt="" width={48} height={48} unoptimized className="h-12 w-12" />
                <span className="text-[10px] uppercase tracking-widest text-party-cream/80">{tHats(`names.${hat}`)}</span>
                <span className={clsx("text-[10px]", RARITIES[rarity].text)}>{t("spare", { count: remaining })}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
