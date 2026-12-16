"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { REWARD_MAX } from "@/lib/proposals";
import type { ProposalStatus } from "@/types/database";

const ERRORS = ["already_rewarded", "own_proposal", "invalid_reward", "unknown_proposal"];

/**
 * An admin approves, rejects, reopens, marks implemented or deletes a
 * proposal, and can reward its citizen with coins once it is implemented.
 */
export function ProposalReview({
  id,
  title,
  status,
  rewarded,
  own,
}: {
  id: string;
  title: string;
  status: ProposalStatus;
  /** Its coins have been paid: it stays implemented. */
  rewarded: boolean;
  /** The admin's own proposal, which they cannot reward. */
  own: boolean;
}) {
  const t = useTranslations("admin.proposals");
  const router = useRouter();
  const [coins, setCoins] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function explain(message: string) {
    const code = ERRORS.find((known) => message.includes(known));
    setError(code ? t(`errors.${code}`) : message);
  }

  function review(verdict: ProposalStatus) {
    setError(null);
    startTransition(async () => {
      const { error } = await createClient().rpc("review_proposal", { proposal_id: id, verdict });
      if (error) explain(error.message);
      else router.refresh();
    });
  }

  const amount = Number(coins);
  const validAmount = coins.trim() !== "" && Number.isInteger(amount) && amount >= 1 && amount <= REWARD_MAX;

  function reward(e: React.FormEvent) {
    e.preventDefault();
    if (!validAmount) return;
    if (!window.confirm(t("confirmReward", { title, coins: amount }))) return;
    setError(null);
    startTransition(async () => {
      const { error } = await createClient().rpc("reward_proposal", { proposal_id: id, coins: amount });
      if (error) explain(error.message);
      else {
        setCoins("");
        router.refresh();
      }
    });
  }

  function remove() {
    if (!window.confirm(t("confirmDelete", { title }))) return;
    setError(null);
    startTransition(async () => {
      const { error } = await createClient().from("proposals").delete().eq("id", id);
      if (error) explain(error.message);
      else router.refresh();
    });
  }

  const button = "font-display border px-3 py-1 text-[11px] uppercase tracking-widest disabled:opacity-50";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {!rewarded && status !== "accepted" && (
          <button
            type="button"
            onClick={() => review("accepted")}
            disabled={pending}
            className={`${button} border-atzar-gold/60 text-atzar-gold hover:bg-atzar-gold hover:text-atzar-black`}
          >
            {t("accept")}
          </button>
        )}
        {!rewarded && status !== "implemented" && (
          <button
            type="button"
            onClick={() => review("implemented")}
            disabled={pending}
            className={`${button} border-atzar-gold-bright text-atzar-gold-bright hover:bg-atzar-gold-bright hover:text-atzar-black`}
          >
            {t("implemented")}
          </button>
        )}
        {!rewarded && status !== "rejected" && (
          <button
            type="button"
            onClick={() => review("rejected")}
            disabled={pending}
            className={`${button} border-party-red/60 text-party-red hover:bg-party-red hover:text-party-cream`}
          >
            {t("reject")}
          </button>
        )}
        {!rewarded && status !== "pending" && (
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
      </div>

      {!rewarded && !own && (
        <form onSubmit={reward} className="flex flex-wrap items-center gap-2">
          <label htmlFor={`reward-${id}`} className="text-xs text-party-cream/60">
            {t("rewardLabel")}
          </label>
          <input
            id={`reward-${id}`}
            type="number"
            inputMode="numeric"
            min={1}
            max={REWARD_MAX}
            step={1}
            value={coins}
            onChange={(e) => setCoins(e.target.value)}
            placeholder="¤"
            className="w-24 border border-party-cream/30 bg-party-black px-2 py-1 text-sm text-party-cream placeholder:text-party-cream/40 focus:border-atzar-gold focus:outline-none"
          />
          <button
            type="submit"
            disabled={pending || !validAmount}
            className={`${button} border-atzar-gold text-atzar-gold hover:bg-atzar-gold hover:text-atzar-black`}
          >
            {t("reward")}
          </button>
          <span className="text-[11px] text-party-cream/40">{t("rewardHint", { max: REWARD_MAX })}</span>
        </form>
      )}

      {error && <p className="text-xs text-party-red">{error}</p>}
    </div>
  );
}
