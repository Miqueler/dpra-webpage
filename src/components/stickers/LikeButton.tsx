"use client";

import { useState, useTransition } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { createClient } from "@/lib/supabase/client";

/** Likes a sticker conquest, or takes the like back. Updates at once, then settles on the server's count. */
export function LikeButton({ spotId, liked, likes }: { spotId: string; liked: boolean; likes: number }) {
  const t = useTranslations("stickers.feed");
  const [state, setState] = useState({ liked, likes });
  const [pending, startTransition] = useTransition();

  function toggle() {
    const before = state;
    setState({ liked: !before.liked, likes: before.likes + (before.liked ? -1 : 1) });
    startTransition(async () => {
      const { data, error } = await createClient().rpc("toggle_sticker_like", { spot: spotId });
      const result = data?.[0];
      if (error || !result) setState(before);
      else setState({ liked: result.liked, likes: result.likes });
    });
  }

  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending}
      aria-pressed={state.liked}
      aria-label={t(state.liked ? "unlike" : "like")}
      className={clsx(
        "flex items-center gap-2 border px-3 py-1.5 text-sm transition-colors",
        state.liked
          ? "border-party-red bg-party-red text-party-cream"
          : "border-party-cream/25 text-party-cream/80 hover:border-party-red hover:text-party-red",
      )}
    >
      <span aria-hidden className={clsx("text-base leading-none", state.liked && "sticker-like-pop")}>
        ★
      </span>
      <span className="font-display">{t("likes", { count: state.likes })}</span>
    </button>
  );
}
