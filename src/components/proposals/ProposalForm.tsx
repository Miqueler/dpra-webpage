"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { DESCRIPTION_MAX, PROPOSAL_CATEGORIES, TITLE_MAX } from "@/lib/proposals";
import type { ProposalCategory } from "@/types/database";

/** A citizen proposes anything for the site, for the admins to review. */
export function ProposalForm({ meId }: { meId: string }) {
  const t = useTranslations("proposals");
  const router = useRouter();
  const [category, setCategory] = useState<ProposalCategory>("game");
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
        .from("proposals")
        .insert({ user_id: meId, category, title: title.trim(), description: description.trim() });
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
    "w-full border border-party-cream/30 bg-party-black px-3 py-2 text-sm text-party-cream placeholder:text-party-cream/40 focus:border-party-red focus:outline-none";
  const edited = () => setStatus("idle");

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <label className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-widest text-party-cream/50">{t("form.category")}</span>
        <select
          value={category}
          onChange={(e) => {
            setCategory(e.target.value as ProposalCategory);
            edited();
          }}
          className={field}
        >
          {PROPOSAL_CATEGORIES.map((id) => (
            <option key={id} value={id}>
              {t(`categories.${id}`)}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-widest text-party-cream/50">{t("form.title")}</span>
        <input
          value={title}
          maxLength={TITLE_MAX}
          onChange={(e) => {
            setTitle(e.target.value);
            edited();
          }}
          placeholder={t("form.titlePlaceholder")}
          className={field}
        />
      </label>
      <label className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-widest text-party-cream/50">{t("form.description")}</span>
        <textarea
          value={description}
          maxLength={DESCRIPTION_MAX}
          rows={6}
          onChange={(e) => {
            setDescription(e.target.value);
            edited();
          }}
          placeholder={t("form.descriptionPlaceholder")}
          className={field}
        />
      </label>
      <span aria-hidden className="-mt-2 self-end text-[11px] text-party-cream/40">
        {description.length}/{DESCRIPTION_MAX}
      </span>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending || !ready}
          className="font-display border border-party-red px-4 py-2 text-xs uppercase tracking-widest text-party-cream hover:bg-party-red disabled:opacity-50"
        >
          {t("form.submit")}
        </button>
        {status === "sent" && <p className="text-xs text-atzar-gold-bright">{t("form.sent")}</p>}
        {status === "tooMany" && <p className="text-xs text-party-red">{t("form.tooMany")}</p>}
        {status === "failed" && <p className="text-xs text-party-red">{t("form.failed")}</p>}
      </div>
    </form>
  );
}
