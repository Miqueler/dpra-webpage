"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import {
  axisTicks,
  HIGHEST,
  LOWEST,
  suspicion,
  zoomWindow,
  type InterrogationView,
} from "@/lib/games/interrogation";
import type { GameHandle } from "./useGame";

const SHADE = ["bg-party-cream", "bg-party-red/70", "bg-party-cream/5"] as const;

/**
 * The numbers that could still be it, as a bar: bright if a number fits every
 * answer, red if it fits all but one (the informant may have lied there),
 * dark if it cannot be the number. The bar zooms in on the suspects as they
 * narrow down, with round numbers marked along it.
 */
function SuspicionBar({ turns }: { turns: InterrogationView["turns"] }) {
  const t = useTranslations("games.interrogation");
  const runs = suspicion(turns);
  const size = (count: number) =>
    runs.filter((r) => r.count === count).reduce((sum, r) => sum + r.to - r.from + 1, 0);

  const view = zoomWindow(runs);
  const span = view.to - view.from + 1;
  const zoomed = span < HIGHEST - LOWEST + 1;
  const ticks = axisTicks(view.from, view.to);
  // The whole strip from 1 to 1000, stretched and slid so that only the
  // window shows: moving between windows is then one smooth zoom.
  const strip = {
    width: `${(HIGHEST / span) * 100}%`,
    marginLeft: `${(-(view.from - LOWEST) / span) * 100}%`,
  };
  const at = (n: number) => `${((n - LOWEST + 0.5) / HIGHEST) * 100}%`;
  // Labels by the ends lean inwards, so that they are not cut off.
  const lean = (n: number) => {
    const share = (n - view.from + 0.5) / span;
    return share < 0.08 ? "0%" : share > 0.92 ? "-100%" : "-50%";
  };
  const motion = "motion-safe:transition-[width,margin-left] motion-safe:duration-700 motion-safe:ease-in-out";

  return (
    <div className="w-full">
      <div
        className="relative h-8 w-full overflow-hidden border border-party-cream/20"
        role="img"
        aria-label={t("barLabel", { clean: size(0), oneLie: size(1) })}
      >
        <div className={clsx("relative h-full", motion)} style={strip}>
          {runs.map((run) => (
            <span
              key={`${run.from}-${run.count}`}
              className={clsx("absolute inset-y-0", SHADE[run.count])}
              style={{
                left: `${((run.from - LOWEST) / HIGHEST) * 100}%`,
                width: `${((run.to - run.from + 1) / HIGHEST) * 100}%`,
              }}
            />
          ))}
          {ticks.map((n) => (
            <span
              key={n}
              aria-hidden="true"
              className="interrogation-tick absolute bottom-0 h-2 w-px bg-party-cream/70 mix-blend-difference"
              style={{ left: at(n) }}
            />
          ))}
        </div>
      </div>
      <div aria-hidden="true" className="relative h-4 w-full overflow-hidden">
        <div className={clsx("relative h-full", motion)} style={strip}>
          {ticks.map((n) => (
            <span
              key={n}
              className="interrogation-tick absolute top-0.5 whitespace-nowrap text-[10px] tabular-nums text-party-cream/50"
              style={{ left: at(n), transform: `translateX(${lean(n)})` }}
            >
              {n}
            </span>
          ))}
        </div>
      </div>
      <p className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-party-cream/60">
        <span>
          <span className="mr-1 inline-block h-2 w-3 bg-party-cream align-middle" />
          {t("clean", { count: size(0) })}
        </span>
        <span>
          <span className="mr-1 inline-block h-2 w-3 bg-party-red/70 align-middle" />
          {t("oneLie", { count: size(1) })}
        </span>
        {zoomed && (
          <span className="text-party-cream/40">{t("zoomed", { from: view.from, to: view.to })}</span>
        )}
      </p>
    </div>
  );
}

export function InterrogationBoard({ game }: { game: GameHandle<InterrogationView> }) {
  const t = useTranslations("games.interrogation");
  const [value, setValue] = useState("");
  const { state, pending, send } = game;
  const view = state?.view;
  if (!view) return null;

  const playing = state.status === "playing";
  const n = Number(value);
  const valid = Number.isInteger(n) && n >= LOWEST && n <= HIGHEST && value.trim() !== "";
  const remaining = view.maxTurns - view.turns.length;

  async function ask(kind: "above" | "accuse") {
    if (!valid) return;
    await send({ kind, n });
  }

  return (
    <div className="flex flex-col gap-6">
      <SuspicionBar turns={view.turns} />

      {playing && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask("above");
          }}
          className="flex flex-col gap-3"
        >
          <label className="flex flex-col gap-1">
            <span className="text-xs uppercase tracking-widest text-party-cream/50">
              {t("numberLabel")}
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={LOWEST}
              max={HIGHEST}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              className="w-36 border border-party-cream/30 bg-party-black px-3 py-2 text-lg text-party-cream focus:border-party-red focus:outline-none"
            />
          </label>
          <div className="flex flex-wrap gap-2">
            <button
              type="submit"
              disabled={pending || !valid || n >= HIGHEST}
              className="font-display border border-party-cream px-4 py-2 text-xs uppercase tracking-widest text-party-cream hover:bg-party-cream hover:text-party-black disabled:opacity-40"
            >
              {t("askAbove", { n: valid ? n : "X" })}
            </button>
            <button
              type="button"
              onClick={() => ask("accuse")}
              disabled={pending || !valid}
              className="font-display border border-party-red bg-party-red px-4 py-2 text-xs uppercase tracking-widest text-party-cream hover:bg-party-red-dark disabled:opacity-40"
            >
              {t("accuse", { n: valid ? n : "X" })}
            </button>
          </div>
          <p className="text-xs uppercase tracking-widest text-party-cream/50">
            {t("remaining", { count: remaining })}
          </p>
        </form>
      )}

      {!playing && view.secret !== null && (
        <p className="text-sm text-party-cream/80">
          {state.status === "won" ? t("won", { count: view.turns.length }) : t("lost")}{" "}
          <span className="font-display text-2xl text-party-red">{view.secret}</span>
        </p>
      )}

      {view.turns.length > 0 && (
        <ol className="flex flex-col-reverse border-t border-party-cream/10">
          {view.turns.map((turn, i) => (
            <li
              key={i}
              className="flex items-baseline justify-between gap-4 border-b border-party-cream/10 py-2 text-sm"
            >
              <span className="text-party-cream/80">
                <span className="mr-3 text-xs text-party-cream/40">{i + 1}.</span>
                {turn.kind === "above" ? t("question", { n: turn.n }) : t("accusation", { n: turn.n })}
              </span>
              <span
                className={clsx(
                  "font-display text-xs uppercase tracking-widest",
                  turn.lie ? "text-atzar-gold" : turn.answer ? "text-party-cream" : "text-party-red",
                )}
              >
                {turn.kind === "above"
                  ? turn.answer
                    ? t("yes")
                    : t("no")
                  : turn.answer
                    ? t("guilty")
                    : t("innocent")}
                {turn.lie && ` · ${t("theLie")}`}
              </span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function interrogationShare(view: InterrogationView, won: boolean) {
  return { score: won ? `${view.turns.length}/${view.maxTurns}` : `X/${view.maxTurns}`, rows: [] };
}
