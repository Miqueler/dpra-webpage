"use client";

import { useCallback, useEffect, useState } from "react";
import { clsx } from "clsx";
import { useLocale, useTranslations } from "next-intl";
import type { Locale } from "@/i18n/routing";
import { ALPHABETS } from "@/lib/games/letters";
import { MAX_LETTERS, MIN_LETTERS, type Mark, type NewspeakView } from "@/lib/games/newspeak";
import type { GameHandle } from "./useGame";

const MARK_STYLE: Record<Mark, string> = {
  correct: "border-party-red bg-party-red text-party-cream",
  present: "border-atzar-gold bg-atzar-gold text-party-black",
  absent: "border-party-cream/10 bg-party-cream/10 text-party-cream/40",
};

const RANK: Record<Mark, number> = { absent: 0, present: 1, correct: 2 };

function Cell({ letter, mark, empty }: { letter?: string; mark?: Mark; empty?: boolean }) {
  return (
    <span
      className={clsx(
        "font-display flex h-10 w-10 items-center justify-center border text-lg uppercase sm:h-12 sm:w-12 sm:text-xl",
        mark
          ? MARK_STYLE[mark]
          : empty
            ? "border-dashed border-party-cream/15"
            : "border-party-cream/40 text-party-cream",
      )}
    >
      {letter}
    </span>
  );
}

/** Rows of keys: the alphabet in three rows, Enter and Backspace on the last. */
function keyRows(locale: Locale) {
  const letters = [...ALPHABETS[locale]];
  const size = Math.ceil(letters.length / 3);
  return [letters.slice(0, size), letters.slice(size, size * 2), letters.slice(size * 2)];
}

export function NewspeakBoard({ game }: { game: GameHandle<NewspeakView> }) {
  const t = useTranslations("games.newspeak");
  const locale = useLocale() as Locale;
  const [typed, setTyped] = useState("");
  const { state, pending, send, clearError } = game;
  const view = state?.view;
  const playing = state?.status === "playing";

  const press = useCallback(
    async (key: string) => {
      if (!playing || pending) return;
      clearError();
      if (key === "enter") {
        if (typed.length < MIN_LETTERS) return;
        if (await send(typed)) setTyped("");
      } else if (key === "back") {
        setTyped((word) => word.slice(0, -1));
      } else if (ALPHABETS[locale].includes(key)) {
        setTyped((word) => (word.length < MAX_LETTERS ? word + key : word));
      }
    },
    [playing, pending, typed, send, clearError, locale],
  );

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select")) return;
      const key =
        event.key === "Enter" ? "enter" : event.key === "Backspace" ? "back" : event.key.toLowerCase();
      if (key === "enter" || key === "back" || ALPHABETS[locale].includes(key)) {
        event.preventDefault();
        press(key);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [press, locale]);

  if (!view) return null;

  const keyMarks = new Map<string, Mark>();
  for (const guess of view.guesses) {
    [...guess.word].forEach((letter, i) => {
      const mark = guess.marks[i];
      const known = keyMarks.get(letter);
      if (!known || RANK[mark] > RANK[known]) keyMarks.set(letter, mark);
    });
  }
  const remaining = view.maxGuesses - view.guesses.length;

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="flex flex-col gap-1.5" aria-label={t("board")} role="grid">
        {view.guesses.map((guess, row) => (
          <div key={row} role="row" className="flex gap-1.5" aria-label={guess.word}>
            {[...guess.word].map((letter, i) => (
              <Cell key={i} letter={letter} mark={guess.marks[i]} />
            ))}
          </div>
        ))}
        {playing && (
          <div role="row" className="flex gap-1.5" aria-label={t("current")}>
            {Array.from({ length: Math.max(MIN_LETTERS, typed.length) }, (_, i) => (
              <Cell key={i} letter={typed[i]} empty={i >= typed.length} />
            ))}
          </div>
        )}
      </div>

      {playing && (
        <p className="text-xs uppercase tracking-widest text-party-cream/50">
          {t("remaining", { count: remaining })}
        </p>
      )}

      {playing && (
        <div className="flex w-full max-w-lg flex-col gap-1.5">
          {keyRows(locale).map((row, r) => (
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
              {row.map((letter) => {
                const mark = keyMarks.get(letter);
                return (
                  <button
                    key={letter}
                    type="button"
                    onClick={() => press(letter)}
                    aria-label={letter.toUpperCase()}
                    className={clsx(
                      "font-display flex-1 border py-3 text-sm uppercase",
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
                  className="font-display flex-[1.3] border border-party-cream/25 py-3 text-sm text-party-cream"
                >
                  ⌫
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {view.answer && (
        <p className="text-center text-sm text-party-cream/80">
          {state?.status === "won"
            ? t("won", { count: view.guesses.length })
            : t("lost")}{" "}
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
