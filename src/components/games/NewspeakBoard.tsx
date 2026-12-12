"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import { ALPHABETS, KEYBOARDS } from "@/lib/games/letters";
import { ANY_LENGTH_LIMIT, MIN_LETTERS, type Mark, type NewspeakView } from "@/lib/games/newspeak";
import type { GameHandle } from "./useGame";

const MARK_STYLE: Record<Mark, string> = {
  correct: "border-party-red bg-party-red text-party-cream",
  present: "border-atzar-gold bg-atzar-gold text-party-black",
  absent: "border-party-cream/10 bg-party-cream/10 text-party-cream/40",
};

const RANK: Record<Mark, number> = { absent: 0, present: 1, correct: 2 };

/** How long one tile takes to flip, and how far apart the tiles of a row start. */
export const FLIP_MS = 500;
export const FLIP_STAGGER_MS = 250;

/** How long a guessed row takes to turn over, tile after tile. */
function revealTime(letters: number) {
  return (letters - 1) * FLIP_STAGGER_MS + FLIP_MS;
}

function reducedMotion() {
  return typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Tiles shrink as words grow, so a long word still fits a phone. */
function tileSize(letters: number) {
  if (letters <= 8) return "h-10 w-10 text-lg sm:h-12 sm:w-12 sm:text-xl";
  if (letters <= 11) return "h-8 w-8 text-base sm:h-11 sm:w-11 sm:text-lg";
  if (letters <= 15) return "h-6 w-6 text-xs sm:h-9 sm:w-9 sm:text-base";
  if (letters <= 22) return "h-5 w-5 text-[10px] sm:h-7 sm:w-7 sm:text-sm";
  // The truly long words of practice: the board scrolls sideways if it must.
  return "h-5 w-4 text-[9px] sm:h-6 sm:w-5 sm:text-xs";
}

/** Tiles close up as words grow. */
function tileGap(letters: number) {
  return letters <= 11 ? "gap-1.5" : letters <= 22 ? "gap-1" : "gap-0.5";
}

type CellKind = "typed" | "empty" | "maybe" | "more";

function Cell({
  letter,
  mark,
  kind = "typed",
  size,
  flipAt,
  bounceAt,
}: {
  letter?: string;
  mark?: Mark;
  kind?: CellKind;
  size: string;
  /** Milliseconds before the tile turns over to show its mark, if it is being revealed. */
  flipAt?: number;
  /** Milliseconds before the tile jumps, on the winning row. */
  bounceAt?: number;
}) {
  return (
    <span
      className={clsx("inline-flex", bounceAt !== undefined && "newspeak-bounce")}
      style={bounceAt !== undefined ? { animationDelay: `${bounceAt}ms` } : undefined}
    >
      <span
        className={clsx(
          "font-display flex items-center justify-center border uppercase",
          size,
          mark
            ? MARK_STYLE[mark]
            : kind === "empty"
              ? "border-dashed border-party-cream/20"
              : kind === "maybe"
                ? "border-dashed border-party-cream/10"
                : kind === "more"
                  ? "border-transparent text-party-cream/25"
                  : "newspeak-pop border-party-cream/60 text-party-cream",
          flipAt !== undefined && "newspeak-flip",
        )}
        style={flipAt !== undefined ? { animationDelay: `${flipAt}ms` } : undefined}
      >
        {kind === "more" ? "…" : letter}
      </span>
    </span>
  );
}

export function NewspeakBoard({
  game,
  language,
}: {
  game: GameHandle<NewspeakView>;
  /** The language the word is in, which sets the keyboard. */
  language: Locale;
}) {
  const t = useTranslations("games.newspeak");
  const [typed, setTyped] = useState("");
  // The row being typed, shaken when a guess is refused.
  const typingRow = useRef<HTMLDivElement>(null);
  const { state, pending, send, clearError } = game;
  const view = state?.view;
  const playing = state?.status === "playing";
  const maxLetters = view?.maxLetters ?? null;
  const limit = maxLetters ?? ANY_LENGTH_LIMIT;
  const guessCount = view?.guesses.length ?? 0;

  // Rows already on the board when it appears are not revealed again: only
  // the ones guessed from then on turn over. The keyboard takes their colours
  // once they have.
  const [settled, setSettled] = useState(guessCount);
  // A new puzzle starts with fewer rows: nothing of the old one is left to reveal.
  if (guessCount < settled) setSettled(guessCount);
  useEffect(() => {
    if (guessCount <= settled) return;
    const letters = view?.guesses[guessCount - 1]?.word.length ?? 0;
    const timer = setTimeout(() => setSettled(guessCount), reducedMotion() ? 0 : revealTime(letters));
    return () => clearTimeout(timer);
  }, [guessCount, settled, view]);

  const press = useCallback(
    async (key: string) => {
      if (!playing || pending) return;
      clearError();
      if (key === "enter") {
        if (typed.length < MIN_LETTERS) return;
        if (await send(typed)) setTyped("");
        else if (!reducedMotion()) {
          typingRow.current?.animate?.(
            [0, -8, 8, -6, 6, -3, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
            { duration: 400, easing: "ease-in-out" },
          );
        }
      } else if (key === "back") {
        setTyped((word) => word.slice(0, -1));
      } else if (ALPHABETS[language].includes(key)) {
        setTyped((word) => (word.length < limit ? word + key : word));
      }
    },
    [playing, pending, typed, send, clearError, language, limit],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select")) return;
      const key =
        event.key === "Enter" ? "enter" : event.key === "Backspace" ? "back" : event.key.toLowerCase();
      if (key === "enter" || key === "back" || ALPHABETS[language].includes(key)) {
        event.preventDefault();
        press(key);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, language]);

  if (!view) return null;

  const keyMarks = new Map<string, Mark>();
  for (const guess of view.guesses.slice(0, settled)) {
    [...guess.word].forEach((letter, i) => {
      const mark = guess.marks[i];
      const known = keyMarks.get(letter);
      if (!known || RANK[mark] > RANK[known]) keyMarks.set(letter, mark);
    });
  }
  const remaining = view.maxGuesses - view.guesses.length;

  // The row being typed hints at the length: four tiles to fill, then fainter
  // ones up to the longest the word can be, or an ellipsis when there is none.
  const slots =
    maxLetters === null ? Math.max(MIN_LETTERS, typed.length + 1) : Math.max(maxLetters, typed.length);
  const longest = Math.max(slots + (maxLetters === null ? 1 : 0), ...view.guesses.map((g) => g.word.length));
  const size = tileSize(longest);
  const gap = tileGap(longest);
  const won = state?.status === "won";

  return (
    <div className="flex flex-col items-center gap-6">
      <div className={clsx("flex max-w-full flex-col overflow-x-auto pb-1", gap)} aria-label={t("board")} role="grid">
        {view.guesses.map((guess, row) => {
          const revealing = row >= settled;
          const winning = won && row === view.guesses.length - 1;
          return (
            <div key={row} role="row" className={clsx("flex", gap)} aria-label={guess.word}>
              {[...guess.word].map((letter, i) => (
                <Cell
                  key={i}
                  letter={letter}
                  mark={guess.marks[i]}
                  size={size}
                  flipAt={revealing ? i * FLIP_STAGGER_MS : undefined}
                  bounceAt={
                    revealing && winning ? revealTime(guess.word.length) + i * 100 : undefined
                  }
                />
              ))}
            </div>
          );
        })}
        {playing && (
          <div ref={typingRow} role="row" className={clsx("flex", gap)} aria-label={t("current")}>
            {Array.from({ length: slots }, (_, i) => (
              <Cell
                key={i < typed.length ? `${i}-${typed[i]}` : `slot-${i}`}
                letter={typed[i]}
                kind={i < typed.length ? "typed" : i < MIN_LETTERS ? "empty" : "maybe"}
                size={size}
              />
            ))}
            {maxLetters === null && <Cell kind="more" size={size} />}
          </div>
        )}
      </div>

      {playing && (
        <div className="flex flex-col items-center gap-1 text-center">
          <p className="text-xs text-party-cream/60">
            {maxLetters === null ? t("anyLengthHint") : t("lengthHint", { max: maxLetters })}
          </p>
          <p className="text-xs uppercase tracking-widest text-party-cream/50">
            {t("remaining", { count: remaining })}
          </p>
        </div>
      )}

      {playing && (
        <div className="flex w-full max-w-lg flex-col gap-1.5">
          {KEYBOARDS[language].map((row, r) => (
            <div key={r} className="flex justify-center gap-1">
              {r === 2 && (
                <button
                  type="button"
                  onClick={() => press("enter")}
                  disabled={pending || typed.length < MIN_LETTERS}
                  className="font-display flex-[1.6] border border-party-red bg-party-red px-1 py-3 text-[10px] uppercase tracking-widest text-party-cream disabled:opacity-40 sm:text-xs"
                >
                  {t("enter")}
                </button>
              )}
              {[...row].map((letter) => {
                const mark = keyMarks.get(letter);
                return (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => press(letter)}
                    aria-label={letter.toUpperCase()}
                    className={clsx(
                      "font-display flex-1 border py-3 text-sm uppercase transition-colors duration-300 active:scale-95",
                      mark ? MARK_STYLE[mark] : "border-party-cream/25 text-party-cream hover:border-party-cream/60",
                    )}
                  >
                    {letter}
                  </button>
                );
              })}
              {r === 2 && (
                <button
                  type="button"
                  onClick={() => press("back")}
                  aria-label={t("backspace")}
                  className="font-display flex-[1.3] border border-party-cream/25 py-3 text-sm text-party-cream active:scale-95"
                >
                  ⌫
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {view.answer && settled >= view.guesses.length && (
        <p className="newspeak-answer text-center text-sm text-party-cream/80">
          {won ? t("won", { count: view.guesses.length }) : t("lost")}{" "}
          <span className="font-display text-xl uppercase tracking-widest text-party-red">
            {view.answer}
          </span>
        </p>
      )}
    </div>
  );
}

/** The result as squares, without the letters, to paste anywhere. */
export function newspeakShare(view: NewspeakView, won: boolean) {
  const squares: Record<Mark, string> = { correct: "🟥", present: "🟨", absent: "⬛" };
  const rows = view.guesses.map((g) => g.marks.map((m) => squares[m]).join(""));
  return { score: won ? `${view.guesses.length}/${view.maxGuesses}` : `X/${view.maxGuesses}`, rows };
}
