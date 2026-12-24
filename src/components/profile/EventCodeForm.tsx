"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

const ERRORS = ["unknown_code", "expired_code", "already_redeemed"] as const;

/** A code redeemed once for whatever reward an admin set behind it. */
export function EventCodeForm() {
  const t = useTranslations("auth.profile");
  const router = useRouter();
  const [code, setCode] = useState("");
  const [status, setStatus] = useState<"idle" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const { data, error } = await createClient().rpc("redeem_event_code", { code: code.trim() });
      if (error) {
        setStatus("error");
        const known = ERRORS.find((e) => error.message.includes(e));
        setMessage(known ? t(`eventCodeErrors.${known}`) : error.message);
        return;
      }
      const won = data?.[0];
      const reward = [
        won && won.reward_coins > 0 ? t("eventCodeRewardCoins", { count: won.reward_coins }) : null,
        won && won.reward_crates > 0 ? t("eventCodeRewardCrates", { count: won.reward_crates }) : null,
        won && won.reward_rolls > 0 ? t("eventCodeRewardRolls", { count: won.reward_rolls }) : null,
      ]
        .filter(Boolean)
        .join(", ");
      setStatus("done");
      setMessage(t("eventCodeDone", { reward }));
      setCode("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
      <input
        value={code}
        onChange={(e) => setCode(e.target.value)}
        placeholder={t("eventCodePlaceholder")}
        className="flex-1 border border-party-cream/30 bg-party-black px-3 py-2 text-sm uppercase text-party-cream placeholder:text-party-cream/40 placeholder:normal-case focus:border-party-red focus:outline-none"
      />
      <button
        type="submit"
        disabled={pending || !code.trim()}
        className="font-display border border-party-cream/40 px-4 py-2 text-xs uppercase tracking-widest hover:border-party-red disabled:opacity-50"
      >
        {pending ? t("eventCodePending") : t("eventCodeSubmit")}
      </button>
      {message && (
        <p
          role="status"
          className={`text-xs sm:ml-2 sm:self-center ${status === "error" ? "text-party-red" : "text-atzar-gold"}`}
        >
          {message}
        </p>
      )}
    </form>
  );
}
