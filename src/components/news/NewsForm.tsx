"use client";

import { useId, useState, useTransition } from "react";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { createClient } from "@/lib/supabase/client";
import { NEWS_KINDS } from "@/lib/news";
import type { NewsKind } from "@/types/database";

export const TITLE_MAX = 120;
export const BODY_MAX = 20000;

/**
 * Posts something new in News, or edits a post when `bulletin` is given.
 */
export function NewsForm({
  bulletin,
  onDone,
}: {
  bulletin?: { id: string; title: string; body: string; kind: NewsKind };
  onDone?: () => void;
}) {
  const t = useTranslations("news.form");
  const tKinds = useTranslations("news.kinds");
  const router = useRouter();
  const [title, setTitle] = useState(bulletin?.title ?? "");
  const [body, setBody] = useState(bulletin?.body ?? "");
  const [kind, setKind] = useState<NewsKind>(bulletin?.kind ?? "bulletin");
  const [status, setStatus] = useState<"idle" | "done" | "error">("idle");
  const [message, setMessage] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const hintId = useId();
  const editing = Boolean(bulletin);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setStatus("idle");
    setMessage(null);

    if (!title.trim() || !body.trim()) {
      setStatus("error");
      setMessage(t("empty"));
      return;
    }

    startTransition(async () => {
      const supabase = createClient();
      const { error } = bulletin
        ? await supabase.rpc("update_bulletin", {
            bulletin_id: bulletin.id,
            bulletin_title: title,
            bulletin_body: body,
            bulletin_kind: kind,
          })
        : await supabase.rpc("post_bulletin", {
            bulletin_title: title,
            bulletin_body: body,
            bulletin_kind: kind,
          });

      if (error) {
        setStatus("error");
        setMessage(error.message);
        return;
      }

      if (!bulletin) {
        setTitle("");
        setBody("");
        setStatus("done");
        setMessage(t("posted"));
      }
      router.refresh();
      onDone?.();
    });
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-1">
        <legend className="mb-1 text-xs uppercase tracking-widest text-party-cream/50">{t("kind")}</legend>
        <div className="flex flex-wrap gap-2">
          {NEWS_KINDS.map((option) => (
            <label
              key={option}
              className={
                kind === option
                  ? "font-display cursor-pointer border border-party-red bg-party-red px-3 py-1.5 text-xs uppercase tracking-widest text-party-cream"
                  : "font-display cursor-pointer border border-party-cream/25 px-3 py-1.5 text-xs uppercase tracking-widest text-party-cream/60 hover:text-party-cream"
              }
            >
              <input
                type="radio"
                name={`kind-${bulletin?.id ?? "new"}`}
                value={option}
                checked={kind === option}
                onChange={() => {
                  setKind(option);
                  setStatus("idle");
                }}
                className="sr-only"
              />
              {tKinds(option)}
            </label>
          ))}
        </div>
        <span className="text-xs text-party-cream/40">{t(`kindHints.${kind}`)}</span>
      </fieldset>
      <label className="flex flex-col gap-1">
        <span className="text-xs uppercase tracking-widest text-party-cream/50">
          {t("title")}
        </span>
        <input
          type="text"
          value={title}
          maxLength={TITLE_MAX}
          onChange={(e) => {
            setTitle(e.target.value);
            setStatus("idle");
          }}
          className="border border-party-cream/30 bg-party-black px-3 py-2 text-party-cream focus:border-party-red focus:outline-none"
        />
      </label>
      <div className="flex flex-col gap-1">
        <label className="flex flex-col gap-1">
          <span className="text-xs uppercase tracking-widest text-party-cream/50">
            {t("body")}
          </span>
          <textarea
            value={body}
            maxLength={BODY_MAX}
            rows={editing ? 10 : 8}
            onChange={(e) => {
              setBody(e.target.value);
              setStatus("idle");
            }}
            aria-describedby={hintId}
            className="border border-party-cream/30 bg-party-black px-3 py-2 text-sm text-party-cream focus:border-party-red focus:outline-none"
          />
        </label>
        <span id={hintId} className="text-xs text-party-cream/40">
          {t("bodyHint")}
        </span>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={pending}
          className="font-display whitespace-nowrap border border-party-red bg-party-red px-4 py-2 text-xs uppercase tracking-widest text-party-cream hover:bg-party-black hover:text-party-red disabled:opacity-50"
        >
          {pending ? t("pending") : editing ? t("save") : t("publish")}
        </button>
        {editing && onDone && (
          <button
            type="button"
            onClick={onDone}
            disabled={pending}
            className="font-display whitespace-nowrap border border-party-cream/40 px-4 py-2 text-xs uppercase tracking-widest text-party-cream/80 hover:bg-party-cream hover:text-party-black disabled:opacity-50"
          >
            {t("cancel")}
          </button>
        )}
        {status === "done" && message && (
          <p className="text-xs text-atzar-gold">{message}</p>
        )}
        {status === "error" && message && (
          <p className="text-xs text-party-red">{message}</p>
        )}
      </div>
    </form>
  );
}
