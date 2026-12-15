"use client";

import { useState, useTransition, type CSSProperties } from "react";
import { clsx } from "clsx";
import { useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import { FINISHES, LOOTBOX_PRICE, RARITIES, type Rarity } from "@/lib/cosmetics/hats";
import { HatImage } from "./HatImage";
import { createClient } from "@/lib/supabase/client";
import type { OpenedCrate } from "@/types/database";

/** Each rarity's glow, rays and confetti. */
const GLOW: Record<Rarity, string> = {
  common: "#e3d8bd",
  rare: "#38bdf8",
  epic: "#e879f9",
  legendary: "#f2c14e",
};

/** Confetti pieces for the rarer hats. */
const CONFETTI: Record<Rarity, number> = { common: 0, rare: 0, epic: 14, legendary: 28 };

/** How long the crate shakes before it opens, rarer hats keeping you waiting longer. */
const SUSPENSE_MS: Record<Rarity, number> = { common: 1100, rare: 1300, epic: 1600, legendary: 2000 };

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function reducedMotion() {
  return typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
}

/** The Ministry's supply crate: planks, iron corners and a red star. */
function Crate({ glow }: { glow: string | null }) {
  return (
    <svg viewBox="0 0 120 110" className="h-full w-full" aria-hidden>
      {glow && <ellipse cx={60} cy={62} rx={58} ry={50} fill={glow} opacity={0.35} className="lootbox-glow" />}
      {/* Lid */}
      <g className="lootbox-lid">
        <rect x={8} y={14} width={104} height={22} rx={2} fill="#8a5a2b" stroke="#15120f" strokeWidth={3} />
        <line x1={8} y1={25} x2={112} y2={25} stroke="#15120f" strokeWidth={1.5} opacity={0.5} />
      </g>
      {/* Body */}
      <rect x={12} y={36} width={96} height={66} rx={2} fill="#a26a35" stroke="#15120f" strokeWidth={3} />
      {[52, 68, 84].map((y) => (
        <line key={y} x1={12} y1={y} x2={108} y2={y} stroke="#15120f" strokeWidth={1.5} opacity={0.45} />
      ))}
      <line x1={14} y1={40} x2={106} y2={98} stroke="#6e4520" strokeWidth={6} />
      {/* Iron corners */}
      {[
        [12, 36],
        [96, 36],
        [12, 90],
        [96, 90],
      ].map(([x, y]) => (
        <rect key={`${x}-${y}`} x={x} y={y} width={12} height={12} fill="#4a4540" stroke="#15120f" strokeWidth={2} />
      ))}
      {/* Star */}
      <polygon
        points="60,52 64.4,63.9 77.1,64.4 67.1,72.3 70.6,84.6 60,77.5 49.4,84.6 52.9,72.3 42.9,64.4 55.6,63.9"
        fill="#a3201e"
        stroke="#15120f"
        strokeWidth={2}
      />
    </svg>
  );
}

/**
 * Opens supply crates: pays (or takes a gifted one), shakes, bursts, shows the
 * hat, and offers to wear it.
 */
export function LootboxOpener({
  affordable,
  gifts = 0,
  suspense = true,
}: {
  affordable: boolean;
  /** Gifted crates waiting to be opened, for free. */
  gifts?: number;
  /** Whether to shake the crate before opening it; tests turn it off. */
  suspense?: boolean;
}) {
  const t = useTranslations("games.lootbox");
  const tHats = useTranslations("games.hats");
  const router = useRouter();
  const [phase, setPhase] = useState<"idle" | "shaking" | "revealed">("idle");
  const [glow, setGlow] = useState<string | null>(null);
  const [opened, setOpened] = useState<OpenedCrate | null>(null);
  const [wearing, setWearing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function open(gifted = false) {
    setError(null);
    setOpened(null);
    setGlow(null);
    setWearing(false);
    setPhase("shaking");
    const started = Date.now();
    startTransition(async () => {
      const supabase = createClient();
      const { data, error } = gifted
        ? await supabase.rpc("open_gift_crate")
        : await supabase.rpc("open_crate");
      const box = data?.[0];
      if (error || !box) {
        setPhase("idle");
        const known = ["insufficient_coins", "no_gift", "feature_disabled"].find((code) => error?.message.includes(code));
        setError(t(known ? `errors.${known}` : "errors.failed"));
        return;
      }
      if (suspense && !reducedMotion()) {
        // The crate starts to glow in the hat's colour, then keeps you waiting.
        setGlow(GLOW[box.rarity]);
        await wait(Math.max(0, SUSPENSE_MS[box.rarity] - (Date.now() - started)));
      }
      setOpened(box);
      setPhase("revealed");
      // The balance and the collection.
      router.refresh();
    });
  }

  function wear(hat: string, finish: OpenedCrate["finish"]) {
    startTransition(async () => {
      const { error } = await createClient().rpc("wear_hat", { hat_id: hat, finish_id: finish });
      if (error) {
        setError(t("errors.failed"));
        return;
      }
      setWearing(true);
      router.refresh();
    });
  }

  const rarity = opened ? RARITIES[opened.rarity] : null;
  const colour = opened ? GLOW[opened.rarity] : null;
  const busy = pending || phase === "shaking";

  return (
    <div className="flex w-full flex-col items-center gap-5">
      <div className="relative flex h-64 w-full max-w-sm items-center justify-center">
        {phase !== "revealed" && (
          <div
            className={clsx("h-40 w-44", phase === "shaking" && "lootbox-crate-shake")}
            style={{ "--lootbox-glow": glow ?? "transparent" } as CSSProperties}
          >
            <Crate glow={glow} />
          </div>
        )}

        {phase === "revealed" && opened && rarity && colour && (
          <div
            role="status"
            className="relative flex h-full w-full flex-col items-center justify-end gap-1 pb-1 text-center"
            style={{ "--lootbox-colour": colour } as CSSProperties}
          >
            <span aria-hidden className="lootbox-flash pointer-events-none absolute inset-0" />
            {/* The rays and confetti are centred on the hat itself. */}
            <span className="relative flex h-32 w-32 items-center justify-center">
              <span aria-hidden className="lootbox-rays pointer-events-none absolute left-1/2 top-1/2 h-72 w-72" />
              {Array.from({ length: CONFETTI[opened.rarity] }, (_, i) => {
                const angle = (360 / CONFETTI[opened.rarity]) * i + (i % 3) * 7;
                const distance = 90 + (i % 4) * 22;
                return (
                  <span
                    key={i}
                    aria-hidden
                    className="lootbox-confetti pointer-events-none absolute left-1/2 top-1/2 h-2 w-1.5"
                    style={
                      {
                        "--dx": `${Math.cos((angle * Math.PI) / 180) * distance}px`,
                        "--dy": `${Math.sin((angle * Math.PI) / 180) * distance}px`,
                        "--spin": `${(i % 2 ? 1 : -1) * (180 + i * 25)}deg`,
                        background: i % 3 === 0 ? "#f1e9d8" : colour,
                        animationDelay: `${(i % 5) * 30}ms`,
                      } as CSSProperties
                    }
                  />
                );
              })}
              <HatImage
                hat={opened.hat}
                finish={opened.finish}
                pixels={144}
                className="lootbox-hat relative h-32 w-32 drop-shadow-[0_6px_10px_rgba(0,0,0,0.6)]"
              />
            </span>
            {opened.finish && (
              <p
                className={clsx(
                  "lootbox-label font-display relative text-sm uppercase tracking-[0.3em]",
                  FINISHES[opened.finish].text,
                )}
              >
                ✦ {tHats(`finishes.${opened.finish}.found`)} ✦
              </p>
            )}
            <p className={clsx("lootbox-label font-display relative text-xs uppercase tracking-[0.3em]", rarity.text)}>
              {tHats(`rarities.${opened.rarity}`)}
            </p>
            <p
              className="lootbox-label font-display relative text-2xl uppercase tracking-wide text-party-cream"
              style={{ animationDelay: "120ms" }}
            >
              {opened.finish
                ? tHats(`finishes.${opened.finish}.name`, { name: tHats(`names.${opened.hat}`) })
                : tHats(`names.${opened.hat}`)}
            </p>
            <p
              className="lootbox-label relative text-sm text-party-cream/70"
              style={{ animationDelay: "240ms" }}
            >
              {opened.duplicate ? t("duplicate", { coins: opened.refund }) : t("new")}
            </p>
            {opened.duplicate && (
              <span
                aria-hidden
                className="lootbox-coins font-display pointer-events-none absolute right-6 top-8 text-2xl text-atzar-gold-bright"
              >
                +{opened.refund}¤
              </span>
            )}
          </div>
        )}
      </div>

      {phase === "revealed" &&
        opened &&
        !opened.duplicate &&
        (wearing ? (
          <p className="text-xs uppercase tracking-widest text-atzar-gold">{t("wearing")}</p>
        ) : (
          <button
            type="button"
            onClick={() => wear(opened.hat, opened.finish)}
            disabled={pending}
            className="font-display border border-party-cream/40 px-4 py-2 text-xs uppercase tracking-widest text-party-cream hover:bg-party-cream hover:text-party-black disabled:opacity-50"
          >
            {t("wear")}
          </button>
        ))}

      {gifts > 0 && (
        <button
          type="button"
          onClick={() => open(true)}
          disabled={busy}
          className="font-display border border-party-red bg-party-red px-6 py-3 text-sm uppercase tracking-widest text-party-cream transition-transform hover:scale-105 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
        >
          {phase === "shaking" ? t("opening") : `${t("openGift")} (${gifts})`}
        </button>
      )}
      <button
        type="button"
        onClick={() => open()}
        disabled={busy || !affordable}
        className="font-display border border-atzar-gold bg-atzar-gold px-6 py-3 text-sm uppercase tracking-widest text-party-black transition-transform hover:scale-105 hover:bg-atzar-gold-bright active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:scale-100"
      >
        {phase === "shaking" ? t("opening") : t(opened ? "another" : "open", { price: LOOTBOX_PRICE })}
      </button>
      {!affordable && phase !== "shaking" && (
        <p className="text-xs uppercase tracking-widest text-party-cream/40">{t("cannotAfford")}</p>
      )}
      {error && (
        <p role="alert" className="text-sm text-party-red">
          {error}
        </p>
      )}
    </div>
  );
}
