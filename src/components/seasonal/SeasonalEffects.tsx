"use client";

import { activeSeason } from "@/lib/season";
import { ChristmasGarland } from "@/components/seasonal/ChristmasGarland";
import { ChristmasSnow } from "@/components/seasonal/ChristmasSnow";

/** Renders whichever seasonal theme, if any, is active today. */
export function SeasonalEffects() {
  const season = activeSeason();

  if (season === "christmas") {
    return (
      <>
        <ChristmasGarland />
        <ChristmasSnow />
      </>
    );
  }

  return null;
}
