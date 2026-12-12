"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import type { BadgeProposalStatus } from "@/types/database";

/** An admin accepts, rejects, reopens or deletes a badge proposal. */
export function BadgeProposalReview({
  id,
  title,
  status,
}: {
  id: string;
  title: string;
  status: BadgeProposalStatus;
}) {
  const t = useTranslations("admin.badgeProposals");
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function review(verdict: BadgeProposalStatus) {
    setError(null);
    startTransition(async () => {
      const { error } = await createClient().rpc("review_badge_proposal", {
        proposal_id: id,
        verdict,
      });
      if (error) setError(error.message);
      else router.refresh();
    });
  }

  function remove() {
    if (!window.confirm(t("confirmDelete", { title }))) return;
    setError(null);
    startTransition(async () => {
      const { error } = await createClient().from("badge_proposals").delete().eq("id", id);
      if (error) setError(error.message);
      else router.refresh();
    });
  }

  const button =
    "font-display border px-3 py-1 text-[11px] uppercase tracking-widest disabled:opacity-50";

  return (
    <div className="flex flex-wrap items-center gap-2">
      {status !== "accepted" && (
        <button
          type="button"
          onClick={() => review("accepted")}
          disabled={pending}
          className={`${button} border-atzar-gold/60 text-atzar-gold hover:bg-atzar-gold hover:text-atzar-black`}
        >
          {t("accept")}
        </button>
      )}
      {status !== "rejected" && (
        <button
          type="button"
          onClick={() => review("rejected")}
          disabled={pending}
          className={`${button} border-party-red/60 text-party-red hover:bg-party-red hover:text-party-cream`}
        >
          {t("reject")}
        </button>
      )}
      {status !== "pending" && (
        <button
          type="button"
          onClick={() => review("pending")}
          disabled={pending}
          className={`${button} border-party-cream/30 text-party-cream/70 hover:border-party-cream`}
        >
          {t("reopen")}
        </button>
      )}
      <button
        type="button"
        onClick={remove}
        disabled={pending}
        className={`${button} border-party-cream/20 text-party-cream/50 hover:text-party-cream`}
      >
        {t("delete")}
      </button>
      {error && <p className="w-full text-xs text-party-red">{error}</p>}
    </div>
  );
}
