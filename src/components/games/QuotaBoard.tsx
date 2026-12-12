"use client";

import { useState, type ReactNode } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import {
  EXTRA_OPERATORS,
  FUNCTIONS,
  formatQuota,
  OPERATORS,
  type ExtraOperator,
  type Operator,
  type QuotaFunction,
  type QuotaStep,
  type QuotaView,
} from "@/lib/games/quota";
import type { GameHandle } from "./useGame";

type BinaryOp = Operator | ExtraOperator;

const SIGN: Record<BinaryOp, string> = {
  "+": "+",
  "-": "−",
  "*": "×",
  "/": "÷",
  "^": "xʸ",
  root: "ʸ√x",
  log: "logᵧx",
};
const LABEL: Record<BinaryOp, string> = {
  "+": "add",
  "-": "subtract",
  "*": "multiply",
  "/": "divide",
  "^": "power",
  root: "root",
  log: "log",
};
const FUNCTION_SIGN: Record<QuotaFunction, string> = {
  sqrt: "√x",
  cbrt: "∛x",
  square: "x²",
  ln: "ln x",
  log10: "log x",
  factorial: "x!",
};

/** A step as written on the record: 2 + 3 = 5, ⁴√16 = 2, log₂ 8 = 3, 5! = 120. */
function Formula({ step }: { step: QuotaStep }) {
  const a = formatQuota(step.a);
  const result = <span className="text-party-cream">{formatQuota(step.result)}</span>;
  let left: ReactNode;
  if ("fn" in step) {
    left =
      step.fn === "square" ? <>{a}²</> :
      step.fn === "factorial" ? <>{a}!</> :
      step.fn === "sqrt" ? <>√{a}</> :
      step.fn === "cbrt" ? <>∛{a}</> :
      step.fn === "ln" ? <>ln {a}</> :
      <>log {a}</>;
  } else {
    const b = formatQuota(step.b);
    left =
      step.op === "^" ? <>{a}<sup>{b}</sup></> :
      step.op === "root" ? <><sup>{b}</sup>√{a}</> :
      step.op === "log" ? <>log<sub>{b}</sub> {a}</> :
      <>{a} {SIGN[step.op]} {b}</>;
  }
  return <>{left} = {result}</>;
}

function OpButton({
  sign,
  label,
  pressed,
  disabled,
  onClick,
  wide,
}: {
  sign: string;
  label: string;
  pressed?: boolean;
  disabled: boolean;
  onClick: () => void;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-pressed={pressed}
      aria-label={label}
      title={label}
      className={clsx(
        "font-display h-12 border disabled:opacity-30",
        wide ? "min-w-14 px-2 text-base" : "w-12 text-2xl",
        pressed ? "border-party-cream bg-party-cream text-party-black" : "border-party-cream/40 text-party-cream",
      )}
    >
      {sign}
    </button>
  );
}

/**
 * Tap a number, an operation and another number to combine them. With the
 * extra operators, an operation on one number applies at once.
 */
export function QuotaBoard({ game }: { game: GameHandle<QuotaView> }) {
  const t = useTranslations("games.quota");
  const [first, setFirst] = useState<number | null>(null);
  const [op, setOp] = useState<BinaryOp | null>(null);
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

  async function applyFunction(fn: QuotaFunction) {
    if (first === null) return;
    const a = first;
    clear();
    await send({ kind: "apply", a, fn });
  }

  async function command(kind: "undo" | "reset" | "submit") {
    clear();
    await send({ kind });
  }

  const value = (id: number | null) => {
    const found = view.tiles.find((tile) => tile.id === id)?.value;
    return found === undefined ? "" : formatQuota(found);
  };
  const binary = view.extra ? [...OPERATORS, ...EXTRA_OPERATORS] : OPERATORS;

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
              "font-display min-w-16 border px-3 py-3 text-2xl tabular-nums transition-colors",
              first === tile.id
                ? "border-party-red bg-party-red text-party-cream"
                : tile.value === view.target
                  ? "border-atzar-gold bg-atzar-gold text-party-black"
                  : "border-party-cream/40 text-party-cream hover:border-party-cream",
              !playing && "opacity-70",
            )}
          >
            {formatQuota(tile.value)}
          </button>
        ))}
      </div>

      {playing && (
        <>
          <div className="flex flex-col items-center gap-2">
            <div className="flex flex-wrap justify-center gap-2" aria-label={t("operations")}>
              {binary.map((o) => (
                <OpButton
                  key={o}
                  sign={SIGN[o]}
                  label={t(`ops.${LABEL[o]}`)}
                  pressed={op === o}
                  disabled={first === null || pending}
                  onClick={() => setOp(op === o ? null : o)}
                  wide={o.length > 1}
                />
              ))}
            </div>
            {view.extra && (
              <div className="flex flex-wrap justify-center gap-2" aria-label={t("functions")}>
                {FUNCTIONS.map((fn) => (
                  <OpButton
                    key={fn}
                    sign={FUNCTION_SIGN[fn]}
                    label={t(`fns.${fn}`)}
                    disabled={first === null || pending}
                    onClick={() => applyFunction(fn)}
                    wide
                  />
                ))}
              </div>
            )}
          </div>
          <p className="min-h-5 text-center text-sm text-party-cream/60">
            {first === null
              ? t("pickNumber")
              : op === null
                ? t(view.extra ? "pickOperationExtra" : "pickOperation", { n: value(first) })
                : op === "^"
                  ? t("pickPower", { n: value(first) })
                  : op === "root"
                    ? t("pickRoot", { n: value(first) })
                    : op === "log"
                      ? t("pickLog", { n: value(first) })
                      : t("pickSecond", { n: value(first), op: SIGN[op] })}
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
            : t("lost", {
                best: formatQuota(view.best),
                off: formatQuota(Math.abs(view.best - view.target)),
              })}
        </p>
      )}

      {view.steps.length > 0 && (
        <ol className="flex flex-col gap-1 text-sm text-party-cream/70">
          {view.steps.map((step, i) => (
            <li key={i} className="font-display tracking-wide">
              <Formula step={step} />
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

export function quotaShare(view: QuotaView, won: boolean) {
  const off = view.best === null ? null : formatQuota(Math.abs(view.best - view.target));
  return { score: won ? `✓ ${view.steps.length}` : `±${off ?? "?"}`, rows: [] };
}
