"use client";

import { useEffect, useRef, useState } from "react";
import { clsx } from "clsx";
import { useLocale, useTranslations } from "next-intl";
import { useRouter } from "@/i18n/navigation";
import type { RollResult } from "@/lib/atzar/machine";
import { MULTI_ROLL } from "@/lib/atzar/multi";
import { noStateRestore } from "@/components/ui/noStateRestore";
import { NewAchievements } from "@/components/cosmetics/NewAchievements";

const CELEBRATORY_TIERS: RollResult["tier"][] = ["epic", "anomaly", "mythic"];

// The reveal runs on a single clock: the reels stop one by one from the most
// significant digit to the least, then the badges appear one by one.
const TICK_MS = 70;
const TICKS_PER_REEL = 7;
const TICKS_BEFORE_BADGES = 6;
const TICKS_PER_BADGE = 5;
const IDLE_REELS = 6;

/** A roll as the server hands it over, with what came with it. */
type Rolled = RollResult & {
  /** Coins the roll's tier pays (migration 0033). */
  prize: number;
  /** The Commissariat's message, when an admin rigged this roll; it then counts for nothing. */
  message: string | null;
};

type RollError = "unauthorized" | "disabled" | "no_rolls" | "failed";

const LIGHTS = 13;

/** Where a roll stands among all possible rolls: the top half or the bottom one. */
function standing(percentile: number, locale: string) {
  const top = percentile >= 50;
  const share = Math.max(0.1, top ? 100 - percentile : percentile);
  return {
    key: top ? "top" : "bottom",
    percent: share.toLocaleString(locale, { maximumFractionDigits: share < 10 ? 1 : 0 }),
  } as const;
}

function randomDigits(length: number) {
  return Array.from({ length }, () => Math.floor(Math.random() * 10)).join("");
}

function spinAll(rolls: RollResult[]) {
  return rolls.map((rolled) => randomDigits(String(rolled.number).length));
}

function lastTick(result: RollResult) {
  return (
    String(result.number).length * TICKS_PER_REEL +
    TICKS_BEFORE_BADGES +
    result.badges.length * TICKS_PER_BADGE
  );
}

/** How many reels have stopped at a tick, and how many badges are out. */
function progress(result: RollResult, tick: number) {
  const reels = String(result.number).length;
  const badges =
    Math.floor((tick - reels * TICKS_PER_REEL - TICKS_BEFORE_BADGES) / TICKS_PER_BADGE) + 1;
  return {
    lockedReels: Math.min(reels, Math.floor(tick / TICKS_PER_REEL)),
    shownBadges: Math.max(0, Math.min(result.badges.length, badges)),
    done: tick >= lastTick(result),
  };
}

function readRoll(raw: RollResult & { prize?: unknown; roll_type?: unknown; message?: unknown }): Rolled {
  return {
    ...raw,
    prize: typeof raw.prize === "number" ? raw.prize : 0,
    message: raw.roll_type === "rigged" && typeof raw.message === "string" ? raw.message : null,
  };
}

export function OnlineMachine({
  freeRollAvailable,
  extraRolls,
  personalBest,
}: {
  freeRollAvailable: boolean;
  extraRolls: number;
  /** The citizen's best score before this page loaded, if they have played before. */
  personalBest: number | null;
}) {
  const t = useTranslations("atzar.play");
  const locale = useLocale();
  const router = useRouter();
  // `from` is the tick the reveal starts at: 0 for the full show.
  const [run, setRun] = useState<{
    id: number;
    /** One roll, or several rolled at once: they are revealed side by side. */
    rolls: Rolled[];
    from: number;
    achievements: string[];
  } | null>(null);
  const runs = useRef(0);
  const [frame, setFrame] = useState<{ tick: number; spins: string[] }>({ tick: 0, spins: [] });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<RollError | null>(null);
  const [best, setBest] = useState(personalBest);
  // Mirrors `best` without triggering the reveal effect below when it changes.
  const bestRef = useRef(personalBest);
  // Which of the rolls on screen set a new record, if any.
  const [recordIndex, setRecordIndex] = useState<number | null>(null);

  const rolls = run?.rolls ?? [];
  const end = Math.max(0, ...rolls.map(lastTick));
  const revealing = run !== null && frame.tick < end;
  const done = run !== null && !revealing;

  useEffect(() => {
    if (!run) return;
    const final = Math.max(...run.rolls.map(lastTick));
    let tick = run.from;
    const clock = setInterval(() => {
      tick += 1;
      setFrame({ tick, spins: spinAll(run.rolls) });
      if (tick >= final) {
        clearInterval(clock);
        const priorBest = bestRef.current;
        let newBest = priorBest;
        let record: number | null = null;
        run.rolls.forEach((rolled, i) => {
          // A rigged roll is not the citizen's own: it beats no record.
          if (rolled.message === null && (newBest === null || rolled.score > newBest)) {
            newBest = rolled.score;
            record = i;
          }
        });
        if (record !== null) {
          if (priorBest !== null) setRecordIndex(record);
          bestRef.current = newBest;
          setBest(newBest);
        }
        // The roll counts and the play history are rendered on the server.
        router.refresh();
      }
    }, TICK_MS);
    return () => clearInterval(clock);
  }, [run, router]);

  async function roll(count: 1 | typeof MULTI_ROLL) {
    setBusy(true);
    setError(null);
    setRecordIndex(null);
    try {
      const response = await fetch("/api/atzar/roll", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(count === 1 ? { locale } : { locale, count }),
      });
      const body = await response.json();
      if (!response.ok) {
        setError(
          (["unauthorized", "disabled", "no_rolls"] as const).find(
            (known) => known === body.error,
          ) ?? "failed",
        );
        return;
      }

      const rolled: Rolled[] = (Array.isArray(body.rolls) ? body.rolls : [body]).map(readRoll);
      // Citizens who asked their device for less motion get the result at once.
      const still =
        typeof window.matchMedia !== "function" ||
        window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const from = still ? Math.max(...rolled.map(lastTick)) - 1 : 0;
      setFrame({ tick: from, spins: spinAll(rolled) });
      const achievements = Array.isArray(body.achievements) ? (body.achievements as string[]) : [];
      runs.current += 1;
      setRun({ id: runs.current, rolls: rolled, from, achievements });
    } catch {
      setError("failed");
    } finally {
      setBusy(false);
    }
  }

  const available = (freeRollAvailable ? 1 : 0) + extraRolls;
  const celebratory = done && rolls.some((rolled) => CELEBRATORY_TIERS.includes(rolled.tier));
  const several = rolls.length > 1;
  const rows =
    run === null
      ? [Array.from({ length: IDLE_REELS }, () => ({ digit: "–", locked: false }))]
      : rolls.map((rolled, row) => {
          const { lockedReels } = progress(rolled, frame.tick);
          return [...String(rolled.number)].map((digit, i) => ({
            digit: i < lockedReels ? digit : (frame.spins[row]?.[i] ?? "0"),
            locked: i < lockedReels,
          }));
        });

  return (
    <div>
      <div className="atzar-cabinet mx-auto mb-6 max-w-xl p-3 sm:p-5">
        <div aria-hidden="true" className="mb-3 flex items-center justify-between px-1">
          {Array.from({ length: LIGHTS }, (_, i) => (
            <span
              key={i}
              className={clsx(
                "atzar-light",
                (busy || revealing) && "atzar-light-chase",
                celebratory && "atzar-light-party",
              )}
              style={{ animationDelay: `${(i % 4) * 110}ms` }}
            />
          ))}
        </div>

        <div aria-hidden="true" className="flex flex-col gap-2">
          {rows.map((reels, row) => (
            <div
              key={row}
              className={clsx(
                "atzar-window flex justify-center gap-1.5 px-2 sm:gap-2 sm:px-4",
                several ? "py-2 sm:py-3" : "py-4 sm:py-6",
              )}
            >
              {reels.map(({ digit, locked }, i) => {
                const spinning = run !== null && !locked;
                return (
                  <span
                    key={i}
                    className={clsx(
                      "atzar-reel font-display flex items-center justify-center tabular-nums",
                      several
                        ? "h-14 w-10 text-3xl sm:h-16 sm:w-14 sm:text-4xl"
                        : "h-20 w-12 text-5xl sm:h-28 sm:w-[4.5rem] sm:text-7xl",
                      locked && "atzar-reel-locked",
                      spinning && "overflow-hidden",
                      busy && "animate-pulse",
                    )}
                  >
                    <span
                      key={locked ? "locked" : frame.tick}
                      className={clsx(
                        "block",
                        locked && "atzar-digit-lock",
                        spinning && "atzar-digit-spin",
                      )}
                    >
                      {digit}
                    </span>
                  </span>
                );
              })}
            </div>
          ))}
        </div>

        <div className="mt-4 flex flex-col items-center justify-center gap-4 sm:flex-row">
          <button
            type="button"
            {...noStateRestore}
            onClick={() => roll(1)}
            disabled={busy || revealing || available < 1}
            className="atzar-roll-button font-display w-full px-6 py-4 text-base uppercase tracking-[0.25em] sm:w-auto sm:flex-1"
          >
            {busy || revealing ? t("rolling") : run ? t("rollAgain") : t("roll")}
          </button>
          <button
            type="button"
            {...noStateRestore}
            onClick={() => roll(MULTI_ROLL)}
            disabled={busy || revealing || available < MULTI_ROLL}
            title={available < MULTI_ROLL ? t("needRolls", { count: MULTI_ROLL }) : undefined}
            className="atzar-roll-button font-display w-full px-6 py-4 text-base uppercase tracking-[0.25em] sm:w-auto"
          >
            {t("rollMany", { count: MULTI_ROLL })}
          </button>
        </div>
      </div>

      <p className="sr-only" role="status">
        {done
          ? rolls
              .map((rolled) => t("announce", { number: rolled.number, score: rolled.score }))
              .join(" ")
          : ""}
      </p>

      <div className="mb-8 flex flex-col items-center gap-2">
        <p className="text-xs uppercase tracking-widest text-party-cream/50">
          {available === 0 && t("noRolls")}
          {freeRollAvailable && t("freeRoll")}
          {freeRollAvailable && extraRolls > 0 && " · "}
          {extraRolls > 0 && t("paidRolls", { count: extraRolls })}
        </p>
        {best !== null && (
          <p className="text-xs text-party-cream/40">
            {t("personalBest", { score: best.toLocaleString(locale) })}
          </p>
        )}
        {error && (
          <p role="alert" className="text-sm text-atzar-red">
            {t(`errors.${error}`)}
          </p>
        )}
      </div>

      {run && (
        <div className={clsx(several && "grid items-start gap-4 sm:grid-cols-3")}>
          {rolls.map((rolled, i) => (
            <RollOutcome
              key={`${run.id}-${i}`}
              result={rolled}
              tick={frame.tick}
              newRecord={recordIndex === i}
              // Several share the width, so each is told apart and kept small.
              label={several ? t("rollNumber", { index: i + 1 }) : null}
            />
          ))}
        </div>
      )}
      {done && run && run.achievements.length > 0 && (
        <div className="mt-6">
          <NewAchievements ids={run.achievements} />
        </div>
      )}
    </div>
  );
}

/** One roll's score, standing and badges, as far as the reveal has got. */
function RollOutcome({
  result,
  tick,
  newRecord,
  label,
}: {
  result: Rolled;
  tick: number;
  newRecord: boolean;
  /** Names the roll when it is one of several; null when it stands alone. */
  label: string | null;
}) {
  const t = useTranslations("atzar.play");
  const locale = useLocale();
  const [shareState, setShareState] = useState<"idle" | "copied" | "error">("idle");

  const compact = label !== null;
  const { lockedReels, shownBadges, done } = progress(result, tick);
  const reelsStopped = lockedReels === String(result.number).length;
  const celebratory = done && CELEBRATORY_TIERS.includes(result.tier);
  // Revealed cheapest first, listed best first: each new badge pushes the rest down.
  const revealed = result.badges.slice(0, shownBadges).reverse();
  // Side by side there is only room for the badges that count.
  const listed = compact ? revealed.filter((badge) => badge.counts) : revealed;
  const runningScore = revealed.reduce(
    (sum, badge) => sum + (badge.counts ? badge.points : 0),
    0,
  );
  const shownScore = done ? result.score : runningScore;
  const rank = standing(result.percentile, locale);

  async function share() {
    const emojiLine = result.badges
      .filter((badge) => badge.counts)
      .map((badge) => badge.emoji)
      .join("");
    const lines = [
      t("share.line1", { number: result.number }),
      t("share.line2", {
        score: result.score.toLocaleString(locale),
        tier: t(`tiers.${result.tier}`),
      }),
      emojiLine,
      `${window.location.origin}/${locale}/atzar`,
    ].filter((line) => line.length > 0);

    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      setShareState("copied");
    } catch {
      setShareState("error");
    }
  }

  return (
    <div className="min-w-0">
      {reelsStopped && (
        <div
          key={`${result.number}-${done}`}
          className={clsx(
            "atzar-result relative overflow-hidden border-2 text-center",
            compact ? "mb-3 px-2 py-4" : "mb-6 px-4 py-6",
            done ? `atzar-tier-${result.tier} atzar-result-in` : "atzar-tier-pending",
            celebratory && "atzar-burst",
          )}
        >
          {label !== null && (
            <p className="font-display mb-2 text-sm uppercase tracking-widest text-party-cream">
              {label}: <span className="tabular-nums">{result.number}</span>
            </p>
          )}
          {done && newRecord && (
            <p className="atzar-badge mb-2 text-xs uppercase tracking-[0.3em] text-atzar-gold-bright">
              {t("newRecord")}
            </p>
          )}
          <p className="mb-1 text-xs uppercase tracking-widest text-party-cream/50">
            {t("score")}
          </p>
          <p
            key={shownScore}
            className={clsx(
              "atzar-score font-display tabular-nums",
              compact ? "text-2xl" : "text-6xl sm:text-7xl",
            )}
          >
            {shownScore.toLocaleString(locale)}
          </p>
          {done && (
            <>
              <p className="atzar-tier-name font-display mt-3 text-sm uppercase tracking-[0.3em]">
                {t(`tiers.${result.tier}`)}
              </p>
              {result.message !== null && (
                <div role="status" className="mx-auto mt-4 max-w-sm border border-atzar-red/60 bg-atzar-black/70 px-4 py-3">
                  <p className="font-display text-xs uppercase tracking-[0.3em] text-atzar-red">{t("rigged.from")}</p>
                  <p className="mt-1 text-sm text-party-cream">{result.message}</p>
                  <p className="mt-2 text-[10px] uppercase tracking-widest text-party-cream/50">{t("rigged.void")}</p>
                </div>
              )}
              {result.prize > 0 && (
                <p className="font-display mt-2 text-lg text-atzar-gold-bright">{t("prize", { coins: result.prize })}</p>
              )}
              {result.badges.length === 0 ? (
                <p className="mt-2 text-xs text-party-cream/50">{t("noBadges")}</p>
              ) : (
                <>
                  <p className={clsx(
                      "atzar-tier-name font-display mt-2 uppercase tracking-wide",
                      compact ? "text-xl" : "text-3xl",
                    )}>
                    {t(rank.key, { percent: rank.percent })}
                  </p>
                  <p className="text-xs text-party-cream/50">{t("ofAllRolls")}</p>
                </>
              )}
              <button
                type="button"
                onClick={share}
                className="atzar-share font-display mt-4 border px-5 py-2 text-xs uppercase tracking-widest"
              >
                {shareState === "copied" ? t("share.copied") : t("share.button")}
              </button>
              {shareState === "error" && (
                <p className="mt-2 text-xs text-atzar-red">{t("share.error")}</p>
              )}
            </>
          )}
        </div>
      )}

      {listed.length > 0 && (
        <ul className="flex flex-col gap-2">
          {listed.map((badge) => {
            const points = (
              <span
                className={clsx(
                  "atzar-tier-name font-display whitespace-nowrap text-sm",
                  !badge.counts && "line-through",
                )}
              >
                +{badge.points.toLocaleString(locale)}
              </span>
            );
            return (
              <li
                key={badge.id}
                title={compact ? badge.description : undefined}
                className={clsx(
                  "atzar-badge atzar-badge-card flex items-start border py-2",
                  compact ? "gap-2 px-2" : "gap-3 px-3",
                  `atzar-tier-${badge.rarity}`,
                  !badge.counts && "opacity-50",
                )}
              >
                <span
                  aria-hidden="true"
                  className={clsx(
                    "text-2xl leading-none",
                    // Some badges have several emojis: room for one is enough here.
                    compact && "w-8 shrink-0 overflow-hidden whitespace-nowrap",
                  )}
                >
                  {badge.emoji}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="atzar-tier-name font-display block text-sm uppercase tracking-wide">
                    {badge.name}
                  </span>
                  {compact ? (
                    points
                  ) : (
                    <span className="block text-xs text-party-cream/60">{badge.description}</span>
                  )}
                  <span className="atzar-tier-name mt-1 block text-[10px] uppercase tracking-widest opacity-70">
                    {badge.counts ? t(`rarities.${badge.rarity}`) : t("outranked")}
                  </span>
                </span>
                {!compact && points}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
