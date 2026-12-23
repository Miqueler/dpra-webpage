import { randomInt } from "node:crypto";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { routing } from "@/i18n/routing";
import { MAX_ROLL } from "@/lib/atzar/badges";
import { evaluateRoll, tierAchievement, type RollResult } from "@/lib/atzar/machine";
import { MULTI_ROLL } from "@/lib/atzar/multi";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthUser } from "@/lib/supabase/server";

/**
 * POST /api/atzar/roll
 * Body: { locale, count? }
 *
 * One roll on the online ATZAR machine for the logged-in citizen. The number
 * is rolled and scored here, never in the browser, and is only handed back
 * once the database has spent a roll for it.
 *
 * If an admin has rigged the citizen's next roll (migration 0035), that roll
 * shows the admin's number and message instead. It spends no roll and is not
 * recorded, so it counts for no ranking, prize, coins or achievement.
 *
 * With `count: 3` it rolls three numbers at once and answers with
 * `{ rolls, achievements }`: see multiRoll below.
 */
export async function POST(request: NextRequest) {
  const { data: auth } = await getAuthUser();
  if (!auth.user) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }

  const body = (await request.json().catch(() => null)) as { locale?: unknown; count?: unknown } | null;
  const locale = routing.locales.find((known) => known === body?.locale) ?? routing.defaultLocale;
  const count = body?.count ?? 1;
  if (count !== 1 && count !== MULTI_ROLL) {
    return NextResponse.json({ error: "invalid_count" }, { status: 400 });
  }

  const admin = createAdminClient();

  const rigged = await riggedRoll(admin, auth.user.id);
  if (rigged === "disabled") {
    return NextResponse.json({ error: "disabled" }, { status: 403 });
  }
  if (count === MULTI_ROLL) {
    return multiRoll(admin, auth.user.id, locale, rigged);
  }
  if (rigged) {
    return NextResponse.json({
      ...evaluateRoll(rigged.roll_number, locale),
      roll_type: "rigged",
      message: rigged.message,
      achievements: [],
      prize: 0,
    });
  }

  const result = evaluateRoll(randomInt(MAX_ROLL + 1), locale);

  const { data: outcome, error } = await admin.rpc("record_online_play", {
    target_user: auth.user.id,
    play_score: result.score,
    play_payload: playPayload(result),
  });

  if (error || !outcome) {
    return NextResponse.json({ error: "failed" }, { status: 500 });
  }
  if (outcome === "disabled") {
    return NextResponse.json({ error: "disabled" }, { status: 403 });
  }
  if (outcome === "no_rolls") {
    return NextResponse.json({ error: "no_rolls" }, { status: 409 });
  }

  // The achievement and the coins for the roll's tier. Neither is worth
  // failing the roll over if it cannot be stored.
  const [{ data: achievements }, { data: prize }] = await Promise.all([
    admin.rpc("award_stickers", { target_user: auth.user.id, sticker_ids: [tierAchievement(result.tier)] }),
    admin.rpc("pay_roll_prize", { target_user: auth.user.id, roll_tier: result.tier }),
  ]);

  return NextResponse.json({
    ...result,
    roll_type: outcome,
    achievements: achievements ?? [],
    prize: typeof prize === "number" ? prize : 0,
  });
}

/** What the play history keeps of a roll, besides its score. */
function playPayload(result: RollResult) {
  return {
    number: result.number,
    badges: result.badges.filter((badge) => badge.counts).map((badge) => badge.id),
  };
}

/**
 * Three rolls at once. Either all of them are spent and recorded, or none.
 *
 * A rigged roll takes the place of the first one, and as ever costs nothing,
 * so only the other two are spent. It is used up by now, so if those two are
 * refused it is still shown, on its own.
 */
async function multiRoll(
  admin: ReturnType<typeof createAdminClient>,
  userId: string,
  locale: string,
  rigged: { roll_number: number; message: string } | null,
) {
  const riggedRolls = rigged
    ? [
        {
          ...evaluateRoll(rigged.roll_number, locale),
          roll_type: "rigged" as const,
          message: rigged.message,
          prize: 0,
        },
      ]
    : [];
  const results = Array.from({ length: MULTI_ROLL - riggedRolls.length }, () =>
    evaluateRoll(randomInt(MAX_ROLL + 1), locale),
  );

  const { data: outcomes, error } = await admin.rpc("record_online_plays", {
    target_user: userId,
    plays: results.map((result) => ({ score: result.score, payload: playPayload(result) })),
  });

  const refusal =
    error || !outcomes?.length
      ? "failed"
      : outcomes[0] === "disabled" || outcomes[0] === "no_rolls"
        ? outcomes[0]
        : null;
  if (refusal) {
    if (riggedRolls.length > 0) {
      return NextResponse.json({ rolls: riggedRolls, achievements: [] });
    }
    const status = { failed: 500, disabled: 403, no_rolls: 409 }[refusal];
    return NextResponse.json({ error: refusal }, { status });
  }

  // As for a single roll, not worth failing the rolls over.
  const [{ data: achievements }, ...prizes] = await Promise.all([
    admin.rpc("award_stickers", {
      target_user: userId,
      sticker_ids: [...new Set(results.map((result) => tierAchievement(result.tier)))],
    }),
    ...results.map((result) =>
      admin.rpc("pay_roll_prize", { target_user: userId, roll_tier: result.tier }),
    ),
  ]);

  return NextResponse.json({
    rolls: [
      ...riggedRolls,
      ...results.map((result, i) => ({
        ...result,
        roll_type: outcomes![i],
        prize: typeof prizes[i].data === "number" ? prizes[i].data : 0,
      })),
    ],
    achievements: achievements ?? [],
  });
}

/**
 * The citizen's waiting rigged roll, now used, if the online machine is on.
 * A rigged roll that cannot be read is not worth failing the roll over: the
 * citizen just rolls normally.
 */
async function riggedRoll(admin: ReturnType<typeof createAdminClient>, userId: string) {
  const { data: settings } = await admin.from("atzar_settings").select("online_enabled").maybeSingle();
  if (settings && !settings.online_enabled) return "disabled" as const;
  const { data, error } = await admin.rpc("take_rigged_roll", { target_user: userId });
  const row = !error && Array.isArray(data) ? data[0] : undefined;
  return row && Number.isInteger(row.roll_number) && typeof row.message === "string" ? row : null;
}
