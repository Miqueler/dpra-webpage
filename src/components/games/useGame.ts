"use client";

import { useCallback, useState, useTransition } from "react";
import { useLocale } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import type { GameSlug } from "@/lib/games/registry";
import type { GameStatus } from "@/lib/games/types";

export type GameState<View> = { status: GameStatus; score: number | null; view: View };
export type Mode = "daily" | "practice";
/** Options a practice game is dealt with: Newspeak's any length, the Plan's extra operators. */
export type PracticeOptions = { anyLength?: boolean; extraOps?: boolean };

export type GameHandle<View> = {
  state: GameState<View> | null;
  pending: boolean;
  /** An error code from the server, translated by the page. */
  error: string | null;
  send: (move: unknown) => Promise<boolean>;
  clearError: () => void;
  /** Practice only: deal a new puzzle, of any length if asked (Newspeak). */
  restart: (options?: PracticeOptions) => void;
  /** Stickers the last move earned that the citizen did not have yet. */
  newStickers: string[];
};

type Response<View> = GameState<View> & { error?: string; moves?: unknown[]; stickers?: string[] };

/**
 * Plays a game through /api/games/<slug>. The daily game is kept by the
 * server; a practice game lives in the browser as an id and its moves.
 */
export function useGame<View>(
  slug: GameSlug,
  mode: Mode,
  initial: GameState<View> | null,
  /** The language to play in, if not the page's (Newspeak lets you choose). */
  language?: string,
): GameHandle<View> {
  const pageLocale = useLocale();
  const locale = language ?? pageLocale;
  const router = useRouter();
  const [state, setState] = useState(initial);
  const [practice, setPractice] = useState<
    ({ id: string; moves: unknown[] } & PracticeOptions) | null
  >(null);
  const [error, setError] = useState<string | null>(null);
  const [newStickers, setNewStickers] = useState<string[]>([]);
  const [pending, startTransition] = useTransition();

  const post = useCallback(
    async (body: Record<string, unknown>) => {
      const response = await fetch(`/api/games/${slug}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode, locale, ...body }),
      });
      const data = (await response.json().catch(() => ({ error: "failed" }))) as Response<View>;
      return { ok: response.ok, data };
    },
    [slug, mode, locale],
  );

  const restart = useCallback((options?: PracticeOptions) => {
    setError(null);
    const id = crypto.randomUUID();
    const dealt: { id: string; moves: unknown[] } & PracticeOptions = { id, moves: [] };
    if (options?.anyLength) dealt.anyLength = true;
    if (options?.extraOps) dealt.extraOps = true;
    startTransition(async () => {
      const { ok, data } = await post({ practice: dealt });
      if (!ok) {
        setError(data.error ?? "failed");
        return;
      }
      setPractice(dealt);
      setState({ status: data.status, score: data.score, view: data.view });
    });
  }, [post]);

  const send = useCallback(
    (move: unknown) =>
      new Promise<boolean>((resolve) => {
        setError(null);
        startTransition(async () => {
          const { ok, data } = await post(
            mode === "practice" ? { move, practice } : { move },
          );
          if (data.view) setState({ status: data.status, score: data.score, view: data.view });
          if (!ok) {
            setError(data.error ?? "failed");
            // Another tab moved first: show the game as the server has it.
            if (data.error === "conflict") router.refresh();
            resolve(false);
            return;
          }
          if (data.stickers?.length) setNewStickers(data.stickers);
          if (mode === "practice" && practice && data.moves) {
            setPractice({ ...practice, moves: data.moves });
          }
          // The day's results list includes this game once it is over.
          if (mode === "daily" && data.status !== "playing") router.refresh();
          resolve(true);
        });
      }),
    [post, mode, practice, router],
  );

  return { state, pending, error, send, clearError: () => setError(null), restart, newStickers };
}
