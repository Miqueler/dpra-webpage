"use client";

import { useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";

/** The most keys a citizen may have, as in create_api_key() (migration 0036). */
export const MAX_KEYS = 5;
const MAX_NAME = 40;

export type ApiKeyRow = {
  id: string;
  name: string;
  prefix: string;
  can_trade: boolean;
  created_at: string;
  last_used_at: string | null;
};

const ERRORS = ["too_many_keys", "invalid_name"];

/** The citizen's keys for the market API: make one, see the new key once, delete them. */
export function ApiKeys({ keys }: { keys: ApiKeyRow[] }) {
  const t = useTranslations("market.bots.keys");
  const router = useRouter();
  const [name, setName] = useState("");
  const [trading, setTrading] = useState(false);
  const [made, setMade] = useState<{ name: string; token: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const full = keys.length >= MAX_KEYS;
  const date = (iso: string) => new Date(iso).toLocaleString();

  function create(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || full) return;
    setError(null);
    startTransition(async () => {
      const { data, error } = await createClient().rpc("create_api_key", { key_name: trimmed, trading });
      const token = data?.[0]?.token;
      if (error || !token) {
        const code = ERRORS.find((known) => error?.message.includes(known));
        setError(code ? t(`errors.${code}`) : t("errors.failed"));
        return;
      }
      setMade({ name: trimmed, token });
      setCopied(false);
      setName("");
      setTrading(false);
      router.refresh();
    });
  }

  function remove(key: ApiKeyRow) {
    if (!window.confirm(t("confirmDelete", { name: key.name }))) return;
    setError(null);
    startTransition(async () => {
      const { error } = await createClient().rpc("delete_api_key", { key_id: key.id });
      if (error) {
        setError(t("errors.failed"));
        return;
      }
      router.refresh();
    });
  }

  async function copy(token: string) {
    try {
      await navigator.clipboard.writeText(token);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      {made && (
        <div role="status" className="border border-atzar-gold/70 p-4">
          <p className="text-sm text-atzar-gold">{t("made", { name: made.name })}</p>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all bg-party-black px-2 py-1.5 text-xs text-party-cream">{made.token}</code>
            <button
              type="button"
              onClick={() => copy(made.token)}
              className="border border-party-cream/30 px-3 py-1.5 text-xs uppercase tracking-widest text-party-cream hover:border-atzar-gold hover:text-atzar-gold"
            >
              {copied ? t("copied") : t("copy")}
            </button>
          </div>
          <p className="mt-2 text-xs text-party-cream/60">{t("onlyOnce")}</p>
        </div>
      )}

      {keys.length === 0 ? (
        <p className="text-sm text-party-cream/60">{t("none")}</p>
      ) : (
        <ul className="divide-y divide-party-cream/10 border border-party-cream/15">
          {keys.map((key) => (
            <li key={key.id} className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm text-party-cream">
                  {key.name}{" "}
                  <span className={key.can_trade ? "text-xs text-atzar-gold" : "text-xs text-party-cream/50"}>
                    · {key.can_trade ? t("trades") : t("readOnly")}
                  </span>
                </p>
                <p className="text-xs text-party-cream/50">
                  <code>{key.prefix}…</code> · {t("created", { date: date(key.created_at) })} ·{" "}
                  {key.last_used_at ? t("used", { date: date(key.last_used_at) }) : t("neverUsed")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => remove(key)}
                disabled={pending}
                className="border border-party-cream/30 px-3 py-1 text-xs uppercase tracking-widest text-party-cream/70 hover:border-party-red hover:text-party-red disabled:opacity-50"
              >
                {t("delete")}
              </button>
            </li>
          ))}
        </ul>
      )}

      <form onSubmit={create} className="flex flex-col gap-3 border border-party-cream/15 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="api-key-name" className="sr-only">
            {t("name")}
          </label>
          <input
            id="api-key-name"
            type="text"
            value={name}
            maxLength={MAX_NAME}
            onChange={(e) => setName(e.target.value)}
            placeholder={t("name")}
            disabled={full}
            className="min-w-0 flex-1 border border-party-cream/30 bg-party-black px-2 py-1.5 text-sm text-party-cream placeholder:text-party-cream/40 focus:border-party-red focus:outline-none"
          />
          <button
            type="submit"
            disabled={pending || full || !name.trim()}
            className="font-display whitespace-nowrap border border-atzar-gold px-3 py-1.5 text-xs uppercase tracking-widest text-atzar-gold hover:bg-atzar-gold hover:text-party-black disabled:opacity-50"
          >
            {t("create")}
          </button>
        </div>
        <label className="flex items-start gap-2 text-sm text-party-cream/80">
          <input
            type="checkbox"
            checked={trading}
            onChange={(e) => setTrading(e.target.checked)}
            disabled={full}
            className="mt-1 accent-party-red"
          />
          <span>
            {t("canTrade")}
            <span className="block text-xs text-party-cream/50">{t("canTradeHint")}</span>
          </span>
        </label>
        {full && <p className="text-xs text-party-cream/50">{t("full", { max: MAX_KEYS })}</p>}
      </form>

      {error && (
        <p role="alert" className="text-sm text-party-red">
          {error}
        </p>
      )}
    </div>
  );
}
