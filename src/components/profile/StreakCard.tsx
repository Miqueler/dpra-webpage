import { clsx } from "clsx";
import { getTranslations } from "next-intl/server";
import type { StreakMilestone } from "@/types/database";

/**
 * The citizen's streak: days in a row with some activity (the daily ration,
 * a daily game or an ATZAR roll), and the coins each milestone pays.
 */
export async function StreakCard({
  streak,
  activeToday,
  milestones,
}: {
  /** Days in a row, ending today or yesterday. */
  streak: number;
  activeToday: boolean;
  milestones: StreakMilestone[];
}) {
  const t = await getTranslations("auth.profile.streak");
  const next = milestones.find((m) => m.days > streak);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-xs uppercase tracking-widest text-party-cream/50">{t("title")}</p>
          <p className="font-display text-4xl text-party-cream">{t("days", { count: streak })}</p>
        </div>
        <p className={clsx("text-sm", activeToday ? "text-atzar-gold" : "text-party-cream/70")}>
          {activeToday ? t("activeToday") : streak > 0 ? t("keepGoing") : t("startToday")}
        </p>
      </div>

      <p className="text-xs text-party-cream/50">{t("how")}</p>

      <div>
        <p className="mb-2 text-xs uppercase tracking-widest text-party-cream/50">
          {t("milestones")} ·{" "}
          {next ? t("next", { count: next.days - streak }) : t("allReached")}
        </p>
        <ol className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
          {milestones.map((m) => {
            const reached = streak >= m.days;
            return (
              <li
                key={m.days}
                aria-label={`${t("days", { count: m.days })}: ${m.coins}¤${reached ? ` (${t("reached")})` : ""}`}
                className={clsx(
                  "flex flex-col items-center border px-1 py-2 text-center",
                  reached
                    ? "border-atzar-gold bg-atzar-gold text-party-black"
                    : m === next
                      ? "border-atzar-gold text-party-cream"
                      : "border-party-cream/15 text-party-cream/60",
                )}
              >
                <span className="font-display text-lg leading-none">{m.days}</span>
                <span className="text-[10px] uppercase tracking-widest">{m.coins}¤</span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
