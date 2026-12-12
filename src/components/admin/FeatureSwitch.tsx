"use client";

import { useState, useTransition } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Feature } from "@/types/database";

/** One part of the site, open or closed, with the button that flips it. */
export function FeatureSwitch({
  feature,
  name,
  enabled,
  changed,
}: {
  feature: Feature;
  name: string;
  enabled: boolean;
  /** Who last flipped it and when, already worded. */
  changed?: string;
}) {
  const t = useTranslations("admin.switches");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function toggle() {
    setError(null);
    startTransition(async () => {
      const { error } = await createClient().rpc("set_feature", { feature_name: feature, enabled: !enabled });
      if (error) setError(error.message);
      else router.refresh();
    });
  }

  return (
    <li className="flex flex-col gap-3 border-t border-party-cream/10 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div className="min-w-0">
        <p className="font-display text-party-cream">
          <span
            className={clsx(
              "mr-3 inline-block w-16 text-xs uppercase tracking-widest",
              enabled ? "text-atzar-gold" : "text-party-red",
            )}
          >
            {enabled ? t("open") : t("closed")}
          </span>
          {name}
        </p>
        <p className="text-xs text-party-cream/50">{t(`hints.${feature}`)}</p>
        {changed && <p className="text-[11px] text-party-cream/30">{changed}</p>}
      </div>
      <div className="flex flex-col items-start gap-1 sm:items-end">
        <button
          type="button"
          onClick={toggle}
          disabled={pending}
          aria-label={`${enabled ? t("close") : t("reopen")}: ${name}`}
          className={clsx(
            "font-display whitespace-nowrap border px-4 py-2 text-xs uppercase tracking-widest disabled:opacity-50",
            enabled
              ? "border-party-red text-party-red hover:bg-party-red hover:text-party-cream"
              : "border-atzar-gold text-atzar-gold hover:bg-atzar-gold hover:text-party-black",
          )}
        >
          {pending ? t("pending") : enabled ? t("close") : t("reopen")}
        </button>
        {error && <p className="text-xs text-party-red">{error}</p>}
      </div>
    </li>
  );
}
