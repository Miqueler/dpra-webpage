"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

/** The longest title and description a proposal may have (migration 0024). */
export const PROPOSAL_TITLE_MAX = 60;
export const PROPOSAL_DESCRIPTION_MAX = 500;

/** A citizen proposes a new ATZAR badge for the admins to review. */
export function ProposeBadgeForm({ meId }: { meId: string }) {
  const t = useTranslations("atzar.proposals.form");
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"idle" | "sent" | "tooMany" | "failed">("idle");
  const [pending, startTransition] = useTransition();

  const ready = title.trim().length > 0 && description.trim().length > 0;

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready) return;
    startTransition(async () => {
      const { error } = await createClient()
        .from("badge_proposals")
        .insert({ user_id: meId, title: title.trim(), description: description.trim() });
      if (error) {
        setStatus(error.message.includes("too_many_pending") ? "tooMany" : "failed");
        return;
      }
      setStatus("sent");
      setTitle("");
      setDescription("");
      router.refresh();
    });
  }

  const field =
    "w-full border border-party-cream/30 bg-atzar-black px-3 py-2 text-sm text-party-cream placeholder:text-party-cream/40 focus:border-atzar-gold focus:outline-none";

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-widest text-party-cream/50">{t("title")}</span>
        <input
          value={title}
          maxLength={PROPOSAL_TITLE_MAX}
          onChange={(e) => {
            setTitle(e.target.value);
            setStatus("idle");
          }}
          placeholder={t("titlePlaceholder")}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-widest text-party-cream/50">{t("description")}</span>
        <textarea
          value={description}
          maxLength={PROPOSAL_DESCRIPTION_MAX}
          rows={4}
          onChange={(e) => {
            setDescription(e.target.value);
            setStatus("idle");
          }}
          placeholder={t("descriptionPlaceholder")}
          className={field}
        />
      </label>
      <span aria-hidden className="-mt-2 self-end text-[11px] text-party-cream/40">
        {description.length}/{PROPOSAL_DESCRIPTION_MAX}
      </span>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending || !ready}
          className="font-display border border-atzar-gold/50 px-4 py-2 text-xs uppercase tracking-widest text-atzar-gold hover:border-atzar-gold hover:bg-atzar-gold hover:text-atzar-black disabled:opacity-50"
        >
          {t("submit")}
        </button>
        {status === "sent" && <p className="text-xs text-atzar-gold-bright">{t("sent")}</p>}
        {status === "tooMany" && <p className="text-xs text-atzar-red">{t("tooMany")}</p>}
        {status === "failed" && <p className="text-xs text-atzar-red">{t("failed")}</p>}
      </div>
    </form>
  );
}
