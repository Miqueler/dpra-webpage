"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { STICKER_BUCKET } from "@/lib/stickers";

/** Lets an admin delete a sticker spot and its photo. */
export function DeleteSpotButton({ spotId }: { spotId: string }) {
  const t = useTranslations("stickers.delete");
  const router = useRouter();
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    setError(null);
    startTransition(async () => {
      const supabase = createClient();
      const { data: path, error } = await supabase.rpc("delete_sticker_spot", {
        spot_id: spotId,
      });
      if (error) {
        setError(error.message);
        return;
      }
      // The spot is gone either way. A photo left behind shows up as unused
      // in the storage report on the admin page.
      if (path) {
        await supabase.storage.from(STICKER_BUCKET).remove([path]);
      }
      router.refresh();
    });
  }

  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="font-display border border-party-red px-2 py-1 text-[10px] uppercase tracking-widest text-party-red hover:bg-party-red hover:text-party-cream"
      >
        {t("button")}
      </button>
    );
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-xs text-party-cream">{t("confirm")}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={remove}
          disabled={pending}
          className="font-display border border-party-red bg-party-red px-2 py-1 text-[10px] uppercase tracking-widest text-party-cream hover:bg-party-black hover:text-party-red disabled:opacity-50"
        >
          {pending ? t("pending") : t("confirmButton")}
        </button>
        <button
          type="button"
          onClick={() => {
            setConfirming(false);
            setError(null);
          }}
          disabled={pending}
          className="font-display border border-party-cream/40 px-2 py-1 text-[10px] uppercase tracking-widest text-party-cream/80 hover:bg-party-cream hover:text-party-black disabled:opacity-50"
        >
          {t("cancel")}
        </button>
      </div>
      {error && <p className="text-xs text-party-red">{error}</p>}
    </div>
  );
}
