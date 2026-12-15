"use client";

import { useState, useTransition } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { FINISHES, FINISH_ORDER, HATS, RARITIES, type Finish, type WornHat } from "@/lib/cosmetics/hats";
import { HatImage } from "./HatImage";
import { createClient } from "@/lib/supabase/client";

/**
 * The citizen's hats, to choose the one worn on their picture: each plain,
 * and with every finish the citizen has found for it.
 */
export function HatWardrobe({
  owned,
  finishes = [],
  worn,
}: {
  owned: string[];
  /** The finishes found, for each hat. */
  finishes?: { hat: string; finish: Finish }[];
  worn: WornHat | null;
}) {
  const t = useTranslations("auth.profile.hat");
  const tHats = useTranslations("games.hats");
  const router = useRouter();
  const [current, setCurrent] = useState<WornHat | null>(worn);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function wear(choice: WornHat | null) {
    setError(null);
    startTransition(async () => {
      const { error } = await createClient().rpc("wear_hat", {
        hat_id: choice?.hat ?? null,
        finish_id: choice?.finish ?? null,
      });
      if (error) {
        setError(t("failed"));
        return;
      }
      setCurrent(choice);
      // The picture at the top of the file.
      router.refresh();
    });
  }

  // Each hat plain, then with each finish found for it, the rarest last.
  const choices = HATS.filter((hat) => owned.includes(hat.id)).flatMap((hat) => [
    { hat, finish: null as Finish | null },
    ...FINISH_ORDER.filter((finish) => finishes.some((f) => f.hat === hat.id && f.finish === finish)).map(
      (finish) => ({ hat, finish: finish as Finish | null }),
    ),
  ]);
  const isWorn = (hat: string, finish: Finish | null) =>
    current?.hat === hat && (current.finish ?? null) === finish;
  const option = (selected: boolean) =>
    clsx(
      "flex flex-col items-center gap-1 border p-2 text-center disabled:opacity-50",
      selected ? "border-atzar-gold bg-atzar-gold/10" : "border-party-cream/15 hover:border-party-cream/50",
    );

  return (
    <div>
      <p className="mb-1 text-xs uppercase tracking-widest text-party-cream/50">{t("title")}</p>
      <p className="mb-4 text-sm text-party-cream/60">{t("hint")}</p>
      {choices.length === 0 ? (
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
          {choices.map(({ hat, finish }) => (
            <button
              key={`${hat.id}/${finish ?? "plain"}`}
              type="button"
              role="radio"
              aria-checked={isWorn(hat.id, finish)}
              onClick={() => wear({ hat: hat.id, finish })}
              disabled={pending}
              className={option(isWorn(hat.id, finish))}
            >
              <HatImage hat={hat.id} finish={finish} pixels={48} className="h-12 w-12" />
              <span className="text-[10px] uppercase tracking-widest text-party-cream/80">
                {finish
                  ? tHats(`finishes.${finish}.name`, { name: tHats(`names.${hat.id}`) })
                  : tHats(`names.${hat.id}`)}
              </span>
              <span
                className={clsx(
                  "text-[9px] uppercase tracking-widest",
                  finish ? FINISHES[finish].text : RARITIES[hat.rarity].text,
                )}
              >
                {finish ? tHats(`finishes.${finish}.label`) : tHats(`rarities.${hat.rarity}`)}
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
