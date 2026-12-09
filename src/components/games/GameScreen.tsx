"use client";

import { useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import type { InterrogationView } from "@/lib/games/interrogation";
import type { NewspeakView } from "@/lib/games/newspeak";
import type { QuotaView } from "@/lib/games/quota";
import type { GameSlug } from "@/lib/games/registry";
import { InterrogationBoard, interrogationShare } from "./InterrogationBoard";
import { NewspeakBoard, newspeakShare } from "./NewspeakBoard";
import { QuotaBoard, quotaShare } from "./QuotaBoard";
import { useGame, type GameHandle, type GameState, type Mode } from "./useGame";

 
const BOARDS: Record<GameSlug, (props: { game: GameHandle<any> }) => React.ReactNode> = {
  newspeak: NewspeakBoard,
  interrogation: InterrogationBoard,
  quota: QuotaBoard,
};
const SHARE: Record<GameSlug, (view: any, won: boolean) => { score: string; rows: string[] }> = {
  newspeak: (view: NewspeakView, won) => newspeakShare(view, won),
  interrogation: (view: InterrogationView, won) => interrogationShare(view, won),
  quota: (view: QuotaView, won) => quotaShare(view, won),
};
 

function ShareButton({ text }: { text: string }) {
  const t = useTranslations("games.screen");
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          setCopied(true);
        } catch {
          setCopied(false);
        }
      }}
      className="font-display border border-atzar-gold px-4 py-2 text-xs uppercase tracking-widest text-atzar-gold hover:bg-atzar-gold hover:text-party-black"
    >
      {copied ? t("copied") : t("share")}
    </button>
  );
}

export function GameScreen({
  slug,
  title,
  number,
  daily,
}: {
  slug: GameSlug;
  /** The game's name, for the shared result. */
  title: string;
  /** Today's puzzle number. */
  number: number;
  /** Today's game, or null for a visitor who has not logged in. */
  daily: GameState<unknown> | null;
}) {
  const t = useTranslations("games.screen");
  const tErrors = useTranslations("games.errors");
  const [mode, setMode] = useState<Mode>(daily ? "daily" : "practice");
  const dailyGame = useGame(slug, "daily", daily);
  const practiceGame = useGame(slug, "practice", null);
  const game = mode === "daily" ? dailyGame : practiceGame;
  const Board = BOARDS[slug];

  // Deal the first practice puzzle when practice is first opened, once.
  const dealt = useRef(false);
  const { restart } = practiceGame;
  useEffect(() => {
    if (mode === "practice" && !dealt.current) {
      dealt.current = true;
      restart();
    }
  }, [mode, restart]);

  const over = game.state && game.state.status !== "playing";
  const share =
    over && game.state
      ? SHARE[slug](game.state.view, game.state.status === "won")
      : null;
  const shareText = share
    ? [
        `${title}${mode === "daily" ? ` #${number}` : ""} ${share.score}`,
        ...share.rows,
      ].join("\n")
    : "";

  return (
    <div className="flex flex-col gap-6">
      <div className="flex border border-party-cream/20" role="tablist">
        {(["daily", "practice"] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => setMode(m)}
            className={clsx(
              "font-display flex-1 px-4 py-2 text-xs uppercase tracking-widest",
              mode === m ? "bg-party-cream text-party-black" : "text-party-cream/70 hover:text-party-cream",
            )}
          >
            {m === "daily" ? t("daily", { number }) : t("practice")}
          </button>
        ))}
      </div>

      {mode === "daily" && !daily ? (
        <div className="flex flex-col items-start gap-3">
          <p className="text-sm text-party-cream/70">{t("loginForDaily")}</p>
          <Link
            href="/login"
            className="font-display border border-party-red bg-party-red px-4 py-2 text-xs uppercase tracking-widest text-party-cream"
          >
            {t("login")}
          </Link>
        </div>
      ) : (
        <>
          {mode === "practice" && (
            <p className="text-xs text-party-cream/50">{t("practiceHint")}</p>
          )}
          {game.state ? <Board game={game} /> : <p className="text-sm text-party-cream/50">{t("loading")}</p>}
          {game.error && (
            <p role="alert" className="text-center text-sm text-party-red">
              {tErrors.has(game.error) ? tErrors(game.error) : tErrors("failed")}
            </p>
          )}
          {over && (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <ShareButton text={shareText} />
              {mode === "practice" ? (
                <button
                  type="button"
                  onClick={practiceGame.restart}
                  disabled={practiceGame.pending}
                  className="font-display border border-party-red bg-party-red px-4 py-2 text-xs uppercase tracking-widest text-party-cream disabled:opacity-50"
                >
                  {t("another")}
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setMode("practice")}
                  className="font-display border border-party-cream/40 px-4 py-2 text-xs uppercase tracking-widest text-party-cream/80 hover:bg-party-cream hover:text-party-black"
                >
                  {t("keepPlaying")}
                </button>
              )}
            </div>
          )}
          {mode === "practice" && !over && game.state && (
            <button
              type="button"
              onClick={practiceGame.restart}
              disabled={practiceGame.pending}
              className="self-center text-xs uppercase tracking-widest text-party-cream/50 underline underline-offset-4 hover:text-party-cream"
            >
              {t("newPuzzle")}
            </button>
          )}
        </>
      )}
    </div>
  );
}
