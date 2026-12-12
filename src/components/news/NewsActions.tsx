"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import type { NewsKind } from "@/types/database";
import { NewsForm } from "./NewsForm";

/** Edit and delete buttons for a post, shown to its author and to admins. */
export function NewsActions({
  bulletin,
  afterDelete,
}: {
  bulletin: { id: string; title: string; body: string; kind: NewsKind };
  /** Where to go once the post is deleted, when its own page is open. */
  afterDelete?: string;
}) {
  const t = useTranslations("news.actions");
  const router = useRouter();
  const [mode, setMode] = useState<"idle" | "editing" | "confirming">("idle");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function remove() {
    setError(null);
    startTransition(async () => {
      const supabase = createClient();
      const { error } = await supabase.rpc("delete_bulletin", {
        bulletin_id: bulletin.id,
      });
      if (error) {
        setError(error.message);
      } else {
        if (afterDelete) router.replace(afterDelete);
        router.refresh();
      }
    });
  }

  if (mode === "editing") {
    return (
      <div className="mt-6 border-t border-party-cream/10 pt-6">
        <NewsForm bulletin={bulletin} onDone={() => setMode("idle")} />
      </div>
    );
  }

  const secondary =
    "font-display whitespace-nowrap border border-party-cream/40 px-3 py-1.5 text-xs uppercase tracking-widest text-party-cream/80 hover:bg-party-cream hover:text-party-black disabled:opacity-50";

  return (
    <div className="mt-6 flex flex-col items-start gap-2 border-t border-party-cream/10 pt-4">
      {mode === "confirming" ? (
        <>
          <p className="text-sm text-party-cream">{t("confirm")}</p>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={remove}
              disabled={pending}
              className="font-display whitespace-nowrap border border-party-red bg-party-red px-3 py-1.5 text-xs uppercase tracking-widest text-party-cream hover:bg-party-black hover:text-party-red disabled:opacity-50"
            >
              {pending ? t("pending") : t("confirmButton")}
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("idle");
                setError(null);
              }}
              disabled={pending}
              className={secondary}
            >
              {t("cancel")}
            </button>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setMode("editing")} className={secondary}>
            {t("edit")}
          </button>
          <button
            type="button"
            onClick={() => setMode("confirming")}
            className="font-display whitespace-nowrap border border-party-red px-3 py-1.5 text-xs uppercase tracking-widest text-party-red hover:bg-party-red hover:text-party-cream"
          >
            {t("delete")}
          </button>
        </div>
      )}
      {error && <p className="text-xs text-party-red">{error}</p>}
    </div>
  );
}
