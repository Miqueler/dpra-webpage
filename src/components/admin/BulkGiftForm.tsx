"use client";

import { useState, useTransition } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import type { BulkGiftAudience } from "@/types/database";

const AUDIENCES: BulkGiftAudience[] = ["everyone", "active", "list"];
const ERRORS = [
  "empty_gift",
  "invalid_coins",
  "invalid_crates",
  "invalid_rolls",
  "invalid_days",
  "invalid_audience",
] as const;

const input =
  "border border-party-cream/30 bg-party-black px-2 py-1.5 text-sm text-party-cream placeholder:text-party-cream/40 focus:border-party-red focus:outline-none";
const label = "flex flex-col gap-1 text-xs uppercase tracking-widest text-party-cream/50";

/** Names typed one per line, or separated by commas or spaces. */
export function parseUsernames(text: string) {
  return [...new Set(text.split(/[\s,;]+/).map((name) => name.replace(/^@/, "").trim()).filter(Boolean))];
}

/**
 * Coins and crates for many citizens at once. The first press only counts who
 * would get them; nothing is given until the admin confirms that count.
 */
export function BulkGiftForm({ usernames }: { usernames: string[] }) {
  const t = useTranslations("admin.bulk");
  const router = useRouter();
  const [audience, setAudience] = useState<BulkGiftAudience>("everyone");
  const [days, setDays] = useState("7");
  const [names, setNames] = useState("");
  const [coins, setCoins] = useState("");
  const [crates, setCrates] = useState("");
  const [rolls, setRolls] = useState("");
  const [note, setNote] = useState("");
  // How many citizens the gift reached on the dry run, waiting for confirmation.
  const [preview, setPreview] = useState<number | null>(null);
  const [message, setMessage] = useState<{ kind: "done" | "error"; text: string } | null>(null);
  const [pending, startTransition] = useTransition();

  const listed = parseUsernames(names);
  const known = new Set(usernames.map((name) => name.toLowerCase()));
  const unknown = listed.filter((name) => !known.has(name.toLowerCase()));

  function args(dryRun: boolean) {
    return {
      audience,
      coins: Number(coins) || 0,
      crates: Number(crates) || 0,
      rolls: Number(rolls) || 0,
      active_days: Number(days) || 0,
      usernames: audience === "list" ? listed : null,
      gift_note: note.trim() || null,
      dry_run: dryRun,
    };
  }

  /** Any change to the gift cancels a count that was waiting for confirmation. */
  function change<T>(set: (value: T) => void) {
    return (value: T) => {
      set(value);
      setPreview(null);
      setMessage(null);
    };
  }

  function fail(error: { message: string }) {
    const code = ERRORS.find((known) => error.message.includes(known));
    setMessage({ kind: "error", text: code ? t(`errors.${code}`) : error.message });
  }

  function review(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (!(Number(coins) > 0) && !(Number(crates) > 0) && !(Number(rolls) > 0)) {
      setMessage({ kind: "error", text: t("errors.empty_gift") });
      return;
    }
    startTransition(async () => {
      const { data, error } = await createClient().rpc("admin_bulk_gift", args(true));
      if (error) return fail(error);
      if (!data) {
        setMessage({ kind: "error", text: t("nobody") });
        return;
      }
      setPreview(data);
    });
  }

  function confirm() {
    startTransition(async () => {
      const { data, error } = await createClient().rpc("admin_bulk_gift", args(false));
      setPreview(null);
      if (error) return fail(error);
      setMessage({ kind: "done", text: t("done", { count: data ?? 0 }) });
      setCoins("");
      setCrates("");
      setRolls("");
      setNote("");
      router.refresh();
    });
  }

  return (
    <form onSubmit={review} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-xs uppercase tracking-widest text-party-cream/50">{t("audience")}</legend>
        <div className="flex flex-wrap gap-2">
          {AUDIENCES.map((option) => (
            <label
              key={option}
              className={clsx(
                "font-display cursor-pointer border px-3 py-2 text-xs uppercase tracking-widest",
                audience === option
                  ? "border-party-red bg-party-red text-party-cream"
                  : "border-party-cream/25 text-party-cream/60 hover:text-party-cream",
              )}
            >
              <input
                type="radio"
                name="audience"
                value={option}
                checked={audience === option}
                onChange={() => change(setAudience)(option)}
                className="sr-only"
              />
              {t(`audiences.${option}`)}
            </label>
          ))}
        </div>
        <p className="text-xs text-party-cream/50">{t(`audienceHints.${audience}`)}</p>
        {audience === "active" && (
          <label className={label}>
            {t("activeDays")}
            <input
              type="number"
              min={1}
              max={365}
              value={days}
              onChange={(e) => change(setDays)(e.target.value)}
              className={clsx(input, "w-24")}
            />
          </label>
        )}
        {audience === "list" && (
          <div className="flex flex-col gap-1">
            <label className={label}>
              {t("usernames")}
              <textarea
                value={names}
                onChange={(e) => change(setNames)(e.target.value)}
                rows={4}
                placeholder={t("usernamesPlaceholder")}
                className={clsx(input, "normal-case tracking-normal")}
              />
            </label>
            <p className="text-xs text-party-cream/40">
              {t("listed", { count: listed.length })}
              {unknown.length > 0 && (
                <span className="text-party-red"> {t("unknown", { names: unknown.join(", ") })}</span>
              )}
            </p>
          </div>
        )}
      </fieldset>

      <div className="flex flex-wrap gap-4">
        <label className={label}>
          {t("coins")}
          <input
            type="number"
            min={0}
            max={10000}
            inputMode="numeric"
            value={coins}
            onChange={(e) => change(setCoins)(e.target.value)}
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
            onChange={(e) => change(setCrates)(e.target.value)}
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
            onChange={(e) => change(setRolls)(e.target.value)}
            placeholder="0"
            className={clsx(input, "w-28")}
          />
        </label>
        <label className={clsx(label, "min-w-0 flex-1 basis-48")}>
          {t("note")}
          <input
            type="text"
            value={note}
            onChange={(e) => change(setNote)(e.target.value)}
            placeholder={t("notePlaceholder")}
            className={input}
          />
        </label>
      </div>

      {preview === null ? (
        <div>
          <button
            type="submit"
            disabled={pending}
            className="font-display border border-atzar-gold px-4 py-2 text-xs uppercase tracking-widest text-atzar-gold hover:bg-atzar-gold hover:text-party-black disabled:opacity-50"
          >
            {pending ? t("pending") : t("review")}
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 border border-atzar-gold/50 p-4" role="alertdialog" aria-label={t("review")}>
          <p className="text-sm text-party-cream">
            {t("summary", {
              count: preview,
              coins: Number(coins) || 0,
              crates: Number(crates) || 0,
              rolls: Number(rolls) || 0,
            })}
          </p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={confirm}
              disabled={pending}
              className="font-display border border-party-red bg-party-red px-4 py-2 text-xs uppercase tracking-widest text-party-cream hover:bg-party-red-dark disabled:opacity-50"
            >
              {pending ? t("pending") : t("confirm")}
            </button>
            <button
              type="button"
              onClick={() => setPreview(null)}
              disabled={pending}
              className="font-display border border-party-cream/30 px-4 py-2 text-xs uppercase tracking-widest text-party-cream/70 hover:text-party-cream"
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      )}

      {message && (
        <p role="status" className={clsx("text-sm", message.kind === "done" ? "text-atzar-gold" : "text-party-red")}>
          {message.text}
        </p>
      )}
    </form>
  );
}
