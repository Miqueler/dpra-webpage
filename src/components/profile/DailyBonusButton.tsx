"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

export function DailyBonusButton({ alreadyClaimed }: { alreadyClaimed: boolean }) {
  const t = useTranslations("auth.profile");
  const router = useRouter();
  const [claimed, setClaimed] = useState(alreadyClaimed);
  // What was just received; the ration grows with the streak.
  const [received, setReceived] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function claim() {
    setError(null);
    startTransition(async () => {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("claim_daily_bonus");
      if (error) {
        // The Commissariat can suspend the daily ration from the admin page.
        setError(error.message.includes("feature_disabled") ? t("dailyBonusClosed") : error.message);
      } else {
        setClaimed(true);
        if (typeof data === "number") setReceived(data);
        router.refresh();
      }
    });
  }

  if (claimed) {
    return (
      <p role={received === null ? undefined : "status"} className="text-xs uppercase tracking-widest text-atzar-gold">
        {received === null ? t("dailyBonusClaimed") : t("dailyBonusReceived", { coins: received })}
      </p>
    );
  }

  return (
    <div>
      <button
        onClick={claim}
        disabled={pending}
        className="font-display border border-atzar-gold px-5 py-2 text-xs uppercase tracking-widest text-atzar-gold hover:bg-atzar-gold hover:text-party-black disabled:opacity-50"
      >
        {t("dailyBonusButton")}
      </button>
      <p className="mt-2 text-xs text-party-cream/50">{t("dailyBonusHint")}</p>
      {error && <p className="mt-2 text-xs text-party-red">{error}</p>}
    </div>
  );
}
