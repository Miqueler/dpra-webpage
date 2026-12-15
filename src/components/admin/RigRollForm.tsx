"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

/** The highest ATZAR roll (MAX_ROLL), and the longest message. */
const MAX_NUMBER = 999_999;
const MAX_MESSAGE = 280;

const ERRORS = ["invalid_number", "invalid_message", "unknown_citizen"];

/**
 * Sets what a citizen's next online ATZAR roll shows, with a message from the
 * Commissariat. That roll counts for nothing: no roll spent, no ranking, no
 * prize, no coins.
 */
export function RigRollForm({
  userId,
  waiting,
  lastUsed,
}: {
  userId: string;
  /** The rigged roll still waiting, if any. */
  waiting: { roll_number: number; message: string } | null;
  /** When the last rigged roll was rolled, if ever. */
  lastUsed: string | null;
}) {
  const t = useTranslations("admin.rig");
  const router = useRouter();
  const [number, setNumber] = useState("");
  const [message, setMessage] = useState("");
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const parsed = Number(number);
  const valid =
    number.trim() !== "" &&
    Number.isInteger(parsed) &&
    parsed >= 0 &&
    parsed <= MAX_NUMBER &&
    message.trim().length > 0 &&
    message.trim().length <= MAX_MESSAGE;

  function run(action: "rig" | "cancel") {
    setFeedback(null);
    startTransition(async () => {
      const supabase = createClient();
      const { error } =
        action === "rig"
          ? await supabase.rpc("admin_rig_roll", { target_user: userId, roll_number: parsed, note: message.trim() })
          : await supabase.rpc("admin_cancel_rigged_roll", { target_user: userId });
      if (error) {
        const code = ERRORS.find((known) => error.message.includes(known));
        setFeedback({ ok: false, text: code ? t(`errors.${code}`) : error.message });
        return;
      }
      setFeedback({ ok: true, text: t(action === "rig" ? "set" : "cancelled") });
      if (action === "rig") {
        setNumber("");
        setMessage("");
      }
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-xs text-party-cream/50">{t("hint")}</p>

      {waiting ? (
        <div className="flex flex-wrap items-start justify-between gap-3 border border-atzar-red/40 p-3">
          <div className="min-w-0">
            <p className="text-xs uppercase tracking-widest text-party-cream/50">{t("waiting")}</p>
            <p className="font-display text-2xl tabular-nums text-atzar-gold-bright">{waiting.roll_number}</p>
            <p className="break-words text-sm text-party-cream/80">“{waiting.message}”</p>
          </div>
          <button
            type="button"
            onClick={() => run("cancel")}
            disabled={pending}
            className="border border-party-cream/30 px-3 py-1.5 text-xs uppercase tracking-widest text-party-cream/70 hover:border-party-red hover:text-party-red disabled:opacity-50"
          >
            {t("cancel")}
          </button>
        </div>
      ) : (
        <p className="text-xs text-party-cream/50">
          {lastUsed ? t("lastUsed", { date: new Date(lastUsed).toLocaleString() }) : t("none")}
        </p>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (valid) run("rig");
        }}
        className="flex flex-col gap-2"
      >
        <div className="flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor={`rig-number-${userId}`}>
            {t("number")}
          </label>
          <input
            id={`rig-number-${userId}`}
            type="number"
            inputMode="numeric"
            min={0}
            max={MAX_NUMBER}
            step={1}
            value={number}
            onChange={(e) => setNumber(e.target.value)}
            placeholder={t("number")}
            className="w-32 border border-party-cream/30 bg-party-black px-2 py-1.5 text-sm text-party-cream placeholder:text-party-cream/40 focus:border-party-red focus:outline-none"
          />
          <label className="sr-only" htmlFor={`rig-message-${userId}`}>
            {t("message")}
          </label>
          <input
            id={`rig-message-${userId}`}
            type="text"
            maxLength={MAX_MESSAGE}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={t("message")}
            className="min-w-0 flex-1 border border-party-cream/30 bg-party-black px-2 py-1.5 text-sm text-party-cream placeholder:text-party-cream/40 focus:border-party-red focus:outline-none"
          />
          <button
            type="submit"
            disabled={!valid || pending}
            className="font-display whitespace-nowrap border border-atzar-gold px-3 py-1.5 text-xs uppercase tracking-widest text-atzar-gold hover:bg-atzar-gold hover:text-party-black disabled:opacity-50"
          >
            {waiting ? t("replace") : t("submit")}
          </button>
        </div>
        <p className="text-[10px] text-party-cream/40">{t("range", { max: MAX_NUMBER, chars: MAX_MESSAGE })}</p>
      </form>

      {feedback && (
        <p role={feedback.ok ? "status" : "alert"} className={feedback.ok ? "text-xs text-atzar-gold" : "text-xs text-party-red"}>
          {feedback.text}
        </p>
      )}
    </div>
  );
}
