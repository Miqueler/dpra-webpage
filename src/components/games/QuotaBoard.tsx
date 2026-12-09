"use client";

import { useState } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import type { Operator, QuotaView } from "@/lib/games/quota";
import type { GameHandle } from "./useGame";

const OPERATORS: { op: Operator; sign: string }[] = [
  { op: "+", sign: "+" },
  { op: "-", sign: "−" },
  { op: "*", sign: "×" },
  { op: "/", sign: "÷" },
];
const SIGN = Object.fromEntries(OPERATORS.map(({ op, sign }) => [op, sign])) as Record<Operator, string>;

/** Tap a number, an operation and another number to combine them. */
export function QuotaBoard({ game }: { game: GameHandle<QuotaView> }) {
  const t = useTranslations("games.quota");
  const [first, setFirst] = useState<number | null>(null);
  const [op, setOp] = useState<Operator | null>(null);
  const { state, pending, send } = game;
  const view = state?.view;
  if (!view) return null;
  const playing = state.status === "playing";

  function clear() {
    setFirst(null);
    setOp(null);
  }

  async function tapTile(id: number) {
    if (!playing || pending) return;
    if (first === null || op === null) {
      setFirst(first === id ? null : id);
      return;
    }
    if (id === first) {
      clear();
      return;
    }
    const a = first;
    const operator = op;
    clear();
    await send({ kind: "combine", a, op: operator, b: id });
  }

  async function command(kind: "undo" | "reset" | "submit") {
    clear();
    await send({ kind });
  }

  const value = (id: number | null) => view.tiles.find((tile) => tile.id === id)?.value;

  return (
    <div className="flex flex-col items-center gap-6">
      <div className="text-center">
        <p className="text-xs uppercase tracking-[0.3em] text-party-cream/50">{t("quota")}</p>
        <p className="font-display text-6xl text-party-red">{view.target}</p>
      </div>

      <div className="flex flex-wrap justify-center gap-2" aria-label={t("numbers")}>
        {view.tiles.map((tile) => (
          <button
            key={tile.id}
            type="button"
            onClick={() => tapTile(tile.id)}
            disabled={!playing || pending}
            aria-pressed={first === tile.id}
            className={clsx(
              "font-display min-w-16 border px-3 py-3 text-2xl transition-colors",
              first === tile.id
                ? "border-party-red bg-party-red text-party-cream"
                : tile.value === view.target
                  ? "border-atzar-gold bg-atzar-gold text-party-black"
                  : "border-party-cream/40 text-party-cream hover:border-party-cream",
              !playing && "opacity-70",
            )}
          >
            {tile.value}
          </button>
        ))}
      </div>

      {playing && (
        <>
          <div className="flex gap-2" aria-label={t("operations")}>
            {OPERATORS.map(({ op: o, sign }) => (
              <button
                key={o}
                type="button"
                onClick={() => setOp(op === o ? null : o)}
                disabled={first === null || pending}
                aria-pressed={op === o}
                aria-label={t(`ops.${o === "+" ? "add" : o === "-" ? "subtract" : o === "*" ? "multiply" : "divide"}`)}
                className={clsx(
                  "font-display h-12 w-12 border text-2xl disabled:opacity-30",
                  op === o
                    ? "border-party-cream bg-party-cream text-party-black"
                    : "border-party-cream/40 text-party-cream",
                )}
              >
                {sign}
              </button>
            ))}
          </div>
          <p className="h-5 text-sm text-party-cream/60">
            {first === null
              ? t("pickNumber")
              : op === null
                ? t("pickOperation", { n: value(first) ?? "" })
                : t("pickSecond", { n: value(first) ?? "", op: SIGN[op] })}
          </p>
          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={() => command("undo")}
              disabled={pending || view.steps.length === 0}
              className="font-display border border-party-cream/40 px-3 py-1.5 text-xs uppercase tracking-widest text-party-cream/80 hover:bg-party-cream hover:text-party-black disabled:opacity-30"
            >
              {t("undo")}
            </button>
            <button
              type="button"
              onClick={() => command("reset")}
              disabled={pending || view.steps.length === 0}
              className="font-display border border-party-cream/40 px-3 py-1.5 text-xs uppercase tracking-widest text-party-cream/80 hover:bg-party-cream hover:text-party-black disabled:opacity-30"
            >
              {t("reset")}
            </button>
            <button
              type="button"
              onClick={() => command("submit")}
              disabled={pending}
              className="font-display border border-party-red px-3 py-1.5 text-xs uppercase tracking-widest text-party-red hover:bg-party-red hover:text-party-cream disabled:opacity-30"
            >
              {t("submit")}
            </button>
          </div>
        </>
      )}

      {!playing && view.best !== null && (
        <p className="text-center text-sm text-party-cream/80">
          {state.status === "won"
            ? t("won", { count: view.steps.length })
            : t("lost", { best: view.best, off: Math.abs(view.best - view.target) })}
        </p>
      )}

      {view.steps.length > 0 && (
        <ol className="flex flex-col gap-1 text-sm text-party-cream/70">
          {view.steps.map((step, i) => (
            <li key={i} className="font-display tracking-wide">
              {step.a} {SIGN[step.op]} {step.b} = <span className="text-party-cream">{step.result}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function quotaShare(view: QuotaView, won: boolean) {
  const off = view.best === null ? null : Math.abs(view.best - view.target);
  return { score: won ? `✓ ${view.steps.length}` : `±${off ?? "?"}`, rows: [] };
}
