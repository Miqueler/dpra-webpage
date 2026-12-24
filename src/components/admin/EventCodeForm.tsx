"use client";

import { useState, useTransition } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

const ERRORS = [
  "invalid_code",
  "code_taken",
  "invalid_coins",
  "invalid_crates",
  "invalid_rolls",
  "empty_gift",
  "invalid_expiry",
] as const;

const input =
  "border border-party-cream/30 bg-party-black px-2 py-1.5 text-sm text-party-cream placeholder:text-party-cream/40 focus:border-party-red focus:outline-none";
const label = "flex flex-col gap-1 text-xs uppercase tracking-widest text-party-cream/50";

/** Tomorrow, as a value a date input accepts, so the default expiry is always valid. */
function tomorrow() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  return date.toISOString().slice(0, 10);
}

/** A code citizens redeem once each for a reward, before it expires. */
export function EventCodeForm() {
  const t = useTranslations("admin.eventCodes");
  const router = useRouter();
  const [code, setCode] = useState("");
  const [coins, setCoins] = useState("");
  const [crates, setCrates] = useState("");
  const [rolls, setRolls] = useState("");
  const [expires, setExpires] = useState(tomorrow());
  const [message, setMessage] = useState<{ kind: "done" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    const normalized = code.trim().toUpperCase();
    startTransition(async () => {
      const { error } = await createClient().rpc("admin_create_event_code", {
        code: normalized,
        reward_coins: Number(coins) || 0,
        reward_crates: Number(crates) || 0,
        reward_rolls: Number(rolls) || 0,
        expires_at: new Date(expires).toISOString(),
      });
      if (error) {
        const known = ERRORS.find((e) => error.message.includes(e));
        setMessage({ kind: "error", text: known ? t(`errors.${known}`) : error.message });
        return;
      }
      setMessage({ kind: "done", text: t("created", { code: normalized }) });
      setCode("");
      setCoins("");
      setCrates("");
      setRolls("");
      setExpires(tomorrow());
      router.refresh();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4">
      <label className={label}>
        {t("code")}
        <input
          value={code}
          onChange={(e) => setCode(e.target.value)}
          placeholder={t("codePlaceholder")}
          maxLength={40}
          className={clsx(input, "w-48 uppercase")}
        />
      </label>
      <div className="flex flex-wrap gap-4">
        <label className={label}>
          {t("coins")}
          <input
            type="number"
            min={0}
            max={10000}
            inputMode="numeric"
            value={coins}
            onChange={(e) => setCoins(e.target.value)}
            placeholder="0"
            className={clsx(input, "w-28")}
          />
        </label>
        <label className={label}>
          {t("crates")}
          <input
            type="number"
            min={0}
            max={10}
            inputMode="numeric"
            value={crates}
            onChange={(e) => setCrates(e.target.value)}
            placeholder="0"
            className={clsx(input, "w-28")}
          />
        </label>
        <label className={label}>
          {t("rolls")}
          <input
            type="number"
            min={0}
            max={100}
            inputMode="numeric"
            value={rolls}
            onChange={(e) => setRolls(e.target.value)}
            placeholder="0"
            className={clsx(input, "w-28")}
          />
        </label>
        <label className={label}>
          {t("expires")}
          <input
            type="date"
            value={expires}
            onChange={(e) => setExpires(e.target.value)}
            className={clsx(input, "w-40")}
          />
        </label>
      </div>
      <div>
        <button
          type="submit"
          disabled={pending || !code.trim()}
          className="font-display border border-atzar-gold px-4 py-2 text-xs uppercase tracking-widest text-atzar-gold hover:bg-atzar-gold hover:text-party-black disabled:opacity-50"
        >
          {pending ? t("pending") : t("create")}
        </button>
      </div>
      {message && (
        <p role="status" className={clsx("text-sm", message.kind === "done" ? "text-atzar-gold" : "text-party-red")}>
          {message.text}
        </p>
      )}
    </form>
  );
}
