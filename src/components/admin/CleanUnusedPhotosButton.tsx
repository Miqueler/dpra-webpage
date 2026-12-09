"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { STICKER_BUCKET } from "@/lib/stickers";

/** Deletes sticker photos that no spot uses. */
export function CleanUnusedPhotosButton() {
  const t = useTranslations("admin.stickerStorage");
  const router = useRouter();
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function clean() {
    setMessage(null);
    startTransition(async () => {
      const supabase = createClient();
      const { data: paths, error } = await supabase.rpc("unused_sticker_photos");
      if (error) {
        setMessage({ ok: false, text: error.message });
        return;
      }
      const unused = paths ?? [];
      if (unused.length > 0) {
        const { error: removeError } = await supabase.storage
          .from(STICKER_BUCKET)
          .remove(unused);
        if (removeError) {
          setMessage({ ok: false, text: removeError.message });
          return;
        }
      }
      setMessage({
        ok: true,
        text: unused.length > 0 ? t("cleaned", { count: unused.length }) : t("nothingToClean"),
      });
      router.refresh();
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={clean}
        disabled={pending}
        className="font-display whitespace-nowrap border border-party-red px-3 py-1.5 text-xs uppercase tracking-widest text-party-red hover:bg-party-red hover:text-party-cream disabled:opacity-50"
      >
        {pending ? t("pending") : t("clean")}
      </button>
      {message && (
        <p className={message.ok ? "text-xs text-atzar-gold" : "text-xs text-party-red"}>
          {message.text}
        </p>
      )}
    </div>
  );
}
