"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

/** Lets an admin allow or stop a citizen posting the weekly bulletin. */
export function BulletinEditorToggle({
  userId,
  enabled,
}: {
  userId: string;
  enabled: boolean;
}) {
  const t = useTranslations("admin.bulletinEditor");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle() {
    setError(null);
    startTransition(async () => {
      const supabase = createClient();
      const { error } = await supabase.rpc("set_bulletin_editor", {
        target_user: userId,
        allowed: !enabled,
      });
      if (error) {
        setError(error.message);
      } else {
        router.refresh();
      }
    });
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <p className="text-sm text-party-cream/70">
        {enabled ? t("onHint") : t("offHint")}
      </p>
      <button
        type="button"
        onClick={toggle}
        disabled={pending}
        className="font-display whitespace-nowrap border border-atzar-gold px-3 py-1.5 text-xs uppercase tracking-widest text-atzar-gold hover:bg-atzar-gold hover:text-party-black disabled:opacity-50"
      >
        {pending ? t("pending") : enabled ? t("revoke") : t("grant")}
      </button>
      {error && <p className="text-xs text-party-red">{error}</p>}
    </div>
  );
}
