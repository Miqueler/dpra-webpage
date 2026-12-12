"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { LOOTBOX_PRICE } from "@/lib/cosmetics/hats";
import { createClient } from "@/lib/supabase/client";
import { NewAchievements } from "./NewAchievements";

const ERRORS = ["unknown_citizen", "gift_to_self", "insufficient_coins", "feature_disabled"] as const;

/** Buys a supply crate for another citizen, suggesting the citizen's friends. */
export function GiftLootboxForm({
  affordable,
  friends,
  sent,
}: {
  affordable: boolean;
  /** Friends' usernames, offered as suggestions. */
  friends: string[];
  /** Crates this citizen has gifted so far. */
  sent: number;
}) {
  const t = useTranslations("games.lootbox");
  const router = useRouter();
  const [name, setName] = useState("");
  const [done, setDone] = useState<string | null>(null);
  const [earned, setEarned] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const to = name.trim();
    if (!to) return;
    setError(null);
    setDone(null);
    setEarned([]);
    startTransition(async () => {
      const { data, error } = await createClient().rpc("gift_lootbox", { recipient_username: to });
      if (error) {
        const known = ERRORS.find((code) => error.message.includes(code));
        setError(t(known ? `errors.${known}` : "errors.failed"));
        return;
      }
      setDone(t("giftSent", { name: to }));
      setEarned(data ?? []);
      setName("");
      router.refresh();
    });
  }

  return (
    <div className="flex w-full max-w-md flex-col items-center gap-3 text-center">
      <h3 className="font-display text-xl uppercase tracking-wide text-party-cream">{t("giftTitle")}</h3>
      <p className="text-sm text-party-cream/70">{t("giftIntro", { price: LOOTBOX_PRICE })}</p>
      <form onSubmit={submit} className="flex w-full flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          list="gift-friends"
          aria-label={t("giftTo")}
          placeholder={t("giftTo")}
          autoComplete="off"
          className="min-w-0 flex-1 border border-party-cream/30 bg-party-black px-3 py-2 text-sm text-party-cream placeholder:text-party-cream/40 focus:border-party-red focus:outline-none"
        />
        <datalist id="gift-friends">
          {friends.map((friend) => (
            <option key={friend} value={friend} />
          ))}
        </datalist>
        <button
          type="submit"
          disabled={pending || !affordable || !name.trim()}
          className="font-display whitespace-nowrap border border-atzar-gold px-4 py-2 text-xs uppercase tracking-widest text-atzar-gold hover:bg-atzar-gold hover:text-party-black disabled:cursor-not-allowed disabled:opacity-40"
        >
          {pending ? t("giftSending") : t("giftSubmit", { price: LOOTBOX_PRICE })}
        </button>
      </form>
      {!affordable && <p className="text-xs uppercase tracking-widest text-party-cream/40">{t("cannotAfford")}</p>}
      {done && (
        <p role="status" className="text-sm text-atzar-gold">
          {done}
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-party-red">
          {error}
        </p>
      )}
      <NewAchievements ids={earned} />
      {sent > 0 && <p className="text-xs uppercase tracking-widest text-party-cream/40">{t("giftsSent", { count: sent })}</p>}
    </div>
  );
}
