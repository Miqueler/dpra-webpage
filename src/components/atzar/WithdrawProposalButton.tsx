"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

/** A citizen takes back a proposal the admins have not reviewed yet. */
export function WithdrawProposalButton({ id, title }: { id: string; title: string }) {
  const t = useTranslations("atzar.proposals.mine");
  const router = useRouter();
  const [failed, setFailed] = useState(false);
  const [pending, startTransition] = useTransition();

  function withdraw() {
    if (!window.confirm(t("confirmWithdraw", { title }))) return;
    setFailed(false);
    startTransition(async () => {
      const { error } = await createClient().from("badge_proposals").delete().eq("id", id);
      if (error) setFailed(true);
      else router.refresh();
    });
  }

  return (
    <span className="flex items-center gap-2">
      <button
        type="button"
        onClick={withdraw}
        disabled={pending}
        className="text-xs uppercase tracking-widest text-party-cream/50 underline underline-offset-4 hover:text-party-cream disabled:opacity-50"
      >
        {t("withdraw")}
      </button>
      {failed && <span className="text-xs text-atzar-red">{t("withdrawFailed")}</span>}
    </span>
  );
}
