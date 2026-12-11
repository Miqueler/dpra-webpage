"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { stickerById } from "@/lib/cosmetics/catalog";
import { createClient } from "@/lib/supabase/client";
import { StickerArt } from "@/components/cosmetics/StickerArt";

/** A citizen's sticker album, for an admin to take stickers out of. */
export function CitizenStickers({ userId, stickers }: { userId: string; stickers: string[] }) {
  const t = useTranslations("admin.stickers");
  const tItems = useTranslations("games.stickers.items");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove(sticker: string, name: string) {
    if (!window.confirm(t("confirm", { name }))) return;
    setError(null);
    startTransition(async () => {
      const { error } = await createClient().rpc("remove_sticker", {
        target_user: userId,
        sticker_id: sticker,
      });
      if (error) setError(error.message);
      else router.refresh();
    });
  }

  const known = stickers.map(stickerById).filter((s) => s !== undefined);
  if (known.length === 0) return <p className="text-sm text-party-cream/50">{t("empty")}</p>;

  return (
    <div>
      <p className="mb-3 text-xs text-party-cream/50">{t("hint")}</p>
      <ul className="flex flex-wrap gap-2">
        {known.map((sticker) => {
          const name = tItems(`${sticker.id}.name`);
          return (
            <li
              key={sticker.id}
              className="flex items-center gap-2 border border-party-cream/15 py-1 pl-1 pr-2"
            >
              <StickerArt art={sticker.art} className="h-8 w-8" />
              <span className="text-xs text-party-cream/80">{name}</span>
              <button
                type="button"
                onClick={() => remove(sticker.id, name)}
                disabled={pending}
                aria-label={t("remove", { name })}
                className="ml-1 px-1 text-party-red hover:text-party-cream disabled:opacity-50"
              >
                ✕
              </button>
            </li>
          );
        })}
      </ul>
      {error && <p className="mt-2 text-xs text-party-red">{error}</p>}
    </div>
  );
}
