"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { ReportSpotForm } from "./ReportSpotForm";

/** A button that opens the form to report a new sticker conquest. */
export function AddConquest({ userId }: { userId: string }) {
  const t = useTranslations("stickers.add");
  const [open, setOpen] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="add-conquest"
        className="font-display self-start border border-party-red bg-party-red px-5 py-3 text-sm uppercase tracking-widest text-party-cream hover:bg-party-red-dark"
      >
        {open ? t("close") : t("button")}
      </button>
      {open && (
        <div id="add-conquest" className="border border-party-cream/20 bg-party-black-soft p-6 sm:p-8">
          <ReportSpotForm userId={userId} />
        </div>
      )}
    </div>
  );
}
