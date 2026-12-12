"use client";

import { useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { useLocale, useTranslations } from "next-intl";
import { Link, useRouter } from "@/i18n/navigation";
import { routing, type Locale } from "@/i18n/routing";
import type { InterrogationView } from "@/lib/games/interrogation";
import type { NewspeakView } from "@/lib/games/newspeak";
import type { QuotaView } from "@/lib/games/quota";
import type { GameSlug } from "@/lib/games/registry";
import { NewAchievements } from "@/components/cosmetics/NewAchievements";
import { InterrogationBoard, interrogationShare } from "./InterrogationBoard";
import { NewspeakBoard, newspeakShare } from "./NewspeakBoard";
import { QuotaBoard, quotaShare } from "./QuotaBoard";
import { useGame, type GameHandle, type GameState, type Mode, type PracticeOptions } from "./useGame";

 
const BOARDS: Record<
  GameSlug,
  (props: { game: GameHandle<any>; language: Locale }) => React.ReactNode
> = {
  newspeak: NewspeakBoard,
  interrogation: InterrogationBoard,
  quota: QuotaBoard,
};
const SHARE: Record<GameSlug, (view: any, won: boolean) => { score: string; rows: string[] }> = {
  newspeak: (view: NewspeakView, won) => newspeakShare(view, won),
  interrogation: (view: InterrogationView, won) => interrogationShare(view, won),
  quota: (view: QuotaView, won) => quotaShare(view, won),
};
 

/** A practice option: Newspeak's words of any length, the Plan's extra operators. */
function PracticeSwitch({
  on,
  onToggle,
  disabled,
  label,
  body,
}: {
  on: boolean;
  onToggle: () => void;
  disabled: boolean;
  label: string;
  body: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      onClick={onToggle}
      disabled={disabled}
      className="flex items-center gap-3 self-start text-left disabled:opacity-60"
    >
      <span
        aria-hidden="true"
        className={clsx(
          "relative h-5 w-9 shrink-0 rounded-full border transition-colors duration-200",
          on ? "border-party-red bg-party-red" : "border-party-cream/30 bg-party-cream/10",
        )}
      >
        <span
          className={clsx(
            "absolute top-0.5 h-3.5 w-3.5 rounded-full bg-party-cream transition-[left] duration-200",
            on ? "left-[1.1rem]" : "left-0.5",
          )}
        />
      </span>
      <span className="flex flex-col">
        <span className="font-display text-xs uppercase tracking-widest text-party-cream">{label}</span>
        <span className="text-xs text-party-cream/50">{body}</span>
      </span>
    </button>
  );
}

/** Which games have a practice option, and its words. */
const PRACTICE_OPTION: Partial<Record<GameSlug, { key: keyof PracticeOptions; label: string; body: string }>> = {
  newspeak: { key: "anyLength", label: "newspeak.anyLength", body: "newspeak.anyLengthBody" },
  quota: { key: "extraOps", label: "quota.extraOps", body: "quota.extraOpsBody" },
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

/** Newspeak's languages: each has its own word of the day and its own results. */
function LanguagePicker({ value, onChange }: { value: Locale; onChange: (language: Locale) => void }) {
  const t = useTranslations("games.newspeak");
  const tLanguages = useTranslations("common.language");
  return (
    <div className="flex flex-wrap items-center gap-3">
      <span id="newspeak-language" className="text-xs uppercase tracking-widest text-party-cream/50">
        {t("language")}
      </span>
      <div className="flex border border-party-cream/20" role="radiogroup" aria-labelledby="newspeak-language">
        {routing.locales.map((language) => (
          <button
            key={language}
            type="button"
            role="radio"
            aria-checked={value === language}
            onClick={() => value !== language && onChange(language)}
            className={clsx(
              "font-display px-3 py-1.5 text-xs uppercase tracking-widest",
              value === language
                ? "bg-atzar-gold text-party-black"
                : "text-party-cream/70 hover:text-party-cream",
            )}
          >
            {tLanguages(language)}
          </button>
        ))}
      </div>
    </div>
  );
}

export function GameScreen({
  slug,
  title,
  number,
  daily,
  language,
  initialMode,
}: {
  slug: GameSlug;
  /** The game's name, for the shared result. */
  title: string;
  /** Today's puzzle number. */
  number: number;
  /** Today's game, or null for a visitor who has not logged in. */
  daily: GameState<unknown> | null;
  /** Newspeak: the language played in, which the player can change. */
  language?: Locale;
  /** The tab to open on, when it was open before the language changed. */
  initialMode?: Mode;
}) {
  const t = useTranslations("games.screen");
  const tErrors = useTranslations("games.errors");
  const locale = useLocale() as Locale;
  const router = useRouter();
  const [mode, setMode] = useState<Mode>(initialMode ?? (daily ? "daily" : "practice"));
  const dailyGame = useGame(slug, "daily", daily, language);
  const practiceGame = useGame(slug, "practice", null, language);
  const game = mode === "daily" ? dailyGame : practiceGame;
  const Board = BOARDS[slug];
  // Newspeak's practice can ask for a word of any length, the Plan's for extra operators.
  const option = PRACTICE_OPTION[slug];
  const [optionOn, setOptionOn] = useState(false);
  const tGames = useTranslations("games");

  // Deal the first practice puzzle when practice is first opened, once.
  const dealt = useRef(false);
  const { restart } = practiceGame;
  useEffect(() => {
    if (mode === "practice" && !dealt.current) {
      dealt.current = true;
      restart();
    }
  }, [mode, restart]);

  const optionsFor = (on: boolean): PracticeOptions => (option && on ? { [option.key]: true } : {});
  const deal = () => restart(optionsFor(optionOn));

  function toggleOption() {
    const next = !optionOn;
    setOptionOn(next);
    restart(optionsFor(next));
  }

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

  // A new language reloads the page: its game and its results.
  function chooseLanguage(next: Locale) {
    const query = new URLSearchParams({ lang: next });
    if (mode === "practice") query.set("mode", "practice");
    router.replace(`/games/${slug}?${query}`, { scroll: false });
  }

  return (
    <div className="flex flex-col gap-6">
      {language && <LanguagePicker value={language} onChange={chooseLanguage} />}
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
          {mode === "practice" && option && (
            <PracticeSwitch
              on={optionOn}
              onToggle={toggleOption}
              disabled={practiceGame.pending}
              label={tGames(option.label)}
              body={tGames(option.body)}
            />
          )}
          {game.state ? (
            // A new puzzle or the other tab is a new board, with nothing left to reveal.
            <Board key={mode} game={game} language={language ?? locale} />
          ) : (
            <p className="text-sm text-party-cream/50">{t("loading")}</p>
          )}
          <NewAchievements ids={game.newStickers} />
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
                  onClick={deal}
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
              onClick={deal}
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
