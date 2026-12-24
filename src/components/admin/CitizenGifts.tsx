"use client";

import { useState, useTransition, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { STICKERS } from "@/lib/cosmetics/catalog";
import { HATS, RARITY_ORDER } from "@/lib/cosmetics/hats";
import { createClient } from "@/lib/supabase/client";

const FIELD =
  "min-w-0 border border-party-cream/30 bg-party-black px-2 py-1.5 text-sm text-party-cream focus:border-party-red focus:outline-none";
const BUTTON =
  "font-display whitespace-nowrap border border-atzar-gold px-3 py-1.5 text-xs uppercase tracking-widest text-atzar-gold hover:bg-atzar-gold hover:text-party-black disabled:opacity-50";

type Kind = "lootboxes" | "rolls" | "hat" | "sticker";

/** Gifts an admin can give a citizen for free: lootboxes, hats and achievements. */
export function CitizenGifts({
  userId,
  hats,
  stickers,
  waiting,
}: {
  userId: string;
  /** Hats the citizen has. */
  hats: string[];
  /** Achievements the citizen has. */
  stickers: string[];
  /** Gifted lootboxes the citizen has not opened yet. */
  waiting: number;
}) {
  const t = useTranslations("admin.gifts");
  const tHats = useTranslations("games.hats");
  const tItems = useTranslations("games.stickers.items");
  const router = useRouter();
  const [count, setCount] = useState("1");
  const [rollCount, setRollCount] = useState("1");
  const [hat, setHat] = useState("");
  const [sticker, setSticker] = useState("");
  const [result, setResult] = useState<{ kind: Kind; ok: boolean; message: string } | null>(null);
  const [pending, startTransition] = useTransition();
  const ownedHats = new Set(hats);
  const ownedStickers = new Set(stickers);

  function give(kind: Kind, call: () => PromiseLike<{ error: { message: string } | null }>, done: string) {
    setResult(null);
    startTransition(async () => {
      const { error } = await call();
      if (error) {
        const known = ["already_owned", "invalid_amount"].find((code) => error.message.includes(code));
        setResult({ kind, ok: false, message: known ? t(`errors.${known}`) : error.message });
        return;
      }
      setResult({ kind, ok: true, message: done });
      if (kind === "hat") setHat("");
      if (kind === "sticker") setSticker("");
      router.refresh();
    });
  }

  const feedback = (kind: Kind): ReactNode =>
    result?.kind === kind && (
      <p className={result.ok ? "text-xs text-atzar-gold" : "text-xs text-party-red"}>{result.message}</p>
    );

  const supabase = () => createClient();

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const howMany = Number(count);
          give(
            "lootboxes",
            () => supabase().rpc("admin_gift_lootboxes", { target_user: userId, how_many: howMany }),
            t("lootboxesDone", { count: howMany }),
          );
        }}
      >
        <label className="text-xs text-party-cream/60" htmlFor={`gift-lootboxes-${userId}`}>
          {t("lootboxes")}
        </label>
        <div className="flex gap-2">
          <input
            id={`gift-lootboxes-${userId}`}
            type="number"
            min={1}
            max={100}
            value={count}
            onChange={(e) => setCount(e.target.value)}
            className={`${FIELD} w-20`}
          />
          <button type="submit" disabled={pending} className={BUTTON}>
            {t("lootboxesSubmit")}
          </button>
        </div>
        <p className="text-xs text-party-cream/40">{t("waiting", { count: waiting })}</p>
        {feedback("lootboxes")}
      </form>

      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          const howMany = Number(rollCount);
          give(
            "rolls",
            () => supabase().rpc("admin_gift_rolls", { target_user: userId, how_many: howMany }),
            t("rollsDone", { count: howMany }),
          );
        }}
      >
        <label className="text-xs text-party-cream/60" htmlFor={`gift-rolls-${userId}`}>
          {t("rolls")}
        </label>
        <div className="flex gap-2">
          <input
            id={`gift-rolls-${userId}`}
            type="number"
            min={1}
            max={100}
            value={rollCount}
            onChange={(e) => setRollCount(e.target.value)}
            className={`${FIELD} w-20`}
          />
          <button type="submit" disabled={pending} className={BUTTON}>
            {t("rollsSubmit")}
          </button>
        </div>
        {feedback("rolls")}
      </form>

      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!hat) return;
          give("hat", () => supabase().rpc("admin_give_hat", { target_user: userId, hat_id: hat }), t("hatDone"));
        }}
      >
        <label className="text-xs text-party-cream/60" htmlFor={`gift-hat-${userId}`}>
          {t("hat")}
        </label>
        <select id={`gift-hat-${userId}`} value={hat} onChange={(e) => setHat(e.target.value)} className={FIELD}>
          <option value="">{t("choose")}</option>
          {RARITY_ORDER.map((rarity) => (
            <optgroup key={rarity} label={tHats(`rarities.${rarity}`)}>
              {HATS.filter((h) => h.rarity === rarity).map((h) => (
                <option key={h.id} value={h.id} disabled={ownedHats.has(h.id)}>
                  {tHats(`names.${h.id}`)}
                  {ownedHats.has(h.id) ? ` ${t("owned")}` : ""}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
        <button type="submit" disabled={pending || !hat} className={`${BUTTON} self-start`}>
          {t("hatSubmit")}
        </button>
        {feedback("hat")}
      </form>

      <form
        className="flex flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (!sticker) return;
          give(
            "sticker",
            () => supabase().rpc("admin_give_sticker", { target_user: userId, sticker_id: sticker }),
            t("stickerDone"),
          );
        }}
      >
        <label className="text-xs text-party-cream/60" htmlFor={`gift-sticker-${userId}`}>
          {t("sticker")}
        </label>
        <select
          id={`gift-sticker-${userId}`}
          value={sticker}
          onChange={(e) => setSticker(e.target.value)}
          className={FIELD}
        >
          <option value="">{t("choose")}</option>
          {STICKERS.map((s) => (
            <option key={s.id} value={s.id} disabled={ownedStickers.has(s.id)}>
              {tItems(`${s.id}.name`)}
              {ownedStickers.has(s.id) ? ` ${t("owned")}` : ""}
            </option>
          ))}
        </select>
        <button type="submit" disabled={pending || !sticker} className={`${BUTTON} self-start`}>
          {t("stickerSubmit")}
        </button>
        {feedback("sticker")}
      </form>
    </div>
  );
}
