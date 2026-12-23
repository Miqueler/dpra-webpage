import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { routing, type Locale } from "@/i18n/routing";
import { gameDay } from "@/lib/games/day";
import { GAMES, isGameSlug, type GameSlug } from "@/lib/games/registry";
import { checkMove, replay, type GameState } from "@/lib/games/server";
import { MoveError, type PuzzleSource } from "@/lib/games/types";
import { practiceAchievementsEarned, stickersEarned } from "@/lib/cosmetics/earn";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { featureOpen } from "@/lib/features";

type Body = {
  mode?: unknown;
  locale?: unknown;
  move?: unknown;
  /** Practice games are not stored: the browser sends its id and the moves so far. */
  practice?: { id?: unknown; moves?: unknown; anyLength?: unknown; extraOps?: unknown };
};

const PRACTICE_ID = /^[A-Za-z0-9-]{8,64}$/;

function fail(error: string, status: number, state?: GameState) {
  return NextResponse.json({ error, ...state }, { status });
}

/**
 * POST /api/games/<game>
 * Body: { mode: "daily" | "practice", locale, move?, practice?: { id, moves, anyLength?, extraOps? } }
 *
 * Plays a move (or, without one, just returns the game as it stands) and
 * answers with { status, score, view }. The answer is worked out here from
 * the server's secret; the browser only ever sees what the view shows.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ game: string }> }) {
  const { game } = await params;
  if (!isGameSlug(game)) return fail("unknown_game", 404);

  const body = (await request.json().catch(() => null)) as Body | null;
  if (!body) return fail("invalid", 400);
  const locale: Locale = routing.locales.find((l) => l === body.locale) ?? routing.defaultLocale;

  // The Commissariat can close a game, practice included, from the admin page.
  if (!(await featureOpen(await createClient(), game))) return fail("closed", 403);

  if (body.mode === "practice") return practice(game, locale, body);
  if (body.mode === "daily") return daily(game, locale, body);
  return fail("invalid", 400);
}

/** Parses, checks and plays `raw` after `moves`; a MoveError becomes a 400. */
async function playMove(
  slug: GameSlug,
  source: PuzzleSource,
  locale: Locale,
  moves: unknown[],
  raw: unknown,
) {
  const rules = GAMES[slug];
  const current = replay(slug, source, locale, moves);
  try {
    if (current.status !== "playing") throw new MoveError("finished");
    const move = rules.parseMove(raw);
    await checkMove(slug, move, locale);
    const next = [...moves, move];
    return { ok: true as const, moves: next, state: replay(slug, source, locale, next) };
  } catch (error) {
    if (error instanceof MoveError) return { ok: false as const, error: error.code, state: current };
    throw error;
  }
}

/**
 * Gives a citizen the stickers their game has earned, and answers with the
 * ones that are new to them. A sticker that cannot be stored is not worth
 * failing the move over: it is awarded again on the next move that earns it.
 */
async function award(userId: string, slug: GameSlug, state: GameState, moves: unknown[]) {
  const earned = stickersEarned(slug, state, moves);
  if (earned.length === 0) return [];
  const { data, error } = await createAdminClient().rpc("award_stickers", {
    target_user: userId,
    sticker_ids: earned,
  });
  return error || !data ? [] : data;
}

async function practice(slug: GameSlug, locale: Locale, body: Body) {
  const id = body.practice?.id;
  const sent = body.practice?.moves ?? [];
  if (typeof id !== "string" || !PRACTICE_ID.test(id) || !Array.isArray(sent)) {
    return fail("invalid", 400);
  }
  if (sent.length > GAMES[slug].maxMoves) return fail("invalid", 400);

  const source: Extract<PuzzleSource, { kind: "practice" }> = { kind: "practice", id };
  if (body.practice?.anyLength === true) source.anyLength = true;
  if (body.practice?.extraOps === true) source.extraOps = true;
  let moves: unknown[];
  try {
    moves = sent.map((move) => GAMES[slug].parseMove(move));
    replay(slug, source, locale, moves);
  } catch (error) {
    if (error instanceof MoveError) return fail("invalid", 400);
    throw error;
  }

  if (body.move === undefined) {
    return NextResponse.json({ ...replay(slug, source, locale, moves), moves });
  }
  const result = await playMove(slug, source, locale, moves, body.move);
  if (!result.ok) return fail(result.error, 400, result.state);
  // The daily game's achievements are earned only in the daily game;
  // practice has its own, for citizens who are signed in.
  if (result.state.status !== "won") return NextResponse.json({ ...result.state, moves: result.moves });
  const stickers = await awardPractice(slug, source, locale, result.state);
  return NextResponse.json({ ...result.state, moves: result.moves, ...(stickers.length ? { stickers } : {}) });
}

/**
 * Records a won practice game for a signed-in citizen and gives them the
 * practice achievements it earns. Answers with the new ones. Failing to
 * record a win does not fail the move.
 */
async function awardPractice(
  slug: GameSlug,
  source: Extract<PuzzleSource, { kind: "practice" }>,
  locale: Locale,
  state: GameState,
): Promise<string[]> {
  const { data: auth } = await (await createClient()).auth.getUser();
  if (!auth.user) return [];
  const admin = createAdminClient();
  // The same id is a different puzzle in another language or with the options.
  const options = `${source.anyLength ? "any" : ""}${source.extraOps ? "extra" : ""}`;
  const { data: wins, error } = await admin.rpc("record_practice_win", {
    target_user: auth.user.id,
    game_slug: slug,
    puzzle_id: `${options}:${locale}:${source.id}`,
  });
  if (error || typeof wins !== "number") return [];
  const earned = practiceAchievementsEarned(slug, state, wins);
  const { data } = await admin.rpc("award_stickers", { target_user: auth.user.id, sticker_ids: earned });
  return data ?? [];
}

async function daily(slug: GameSlug, requested: Locale, body: Body) {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return fail("unauthorized", 401);

  const day = gameDay();
  const source: PuzzleSource = { kind: "daily", day };
  const admin = createAdminClient();
  // Newspeak has a game a day in each language, with its own word and
  // results; the other games have one a day, whatever the language.
  const byLanguage = slug === "newspeak";
  let read = admin
    .from("game_sessions")
    .select("*")
    .eq("user_id", auth.user.id)
    .eq("game", slug)
    .eq("day", day);
  if (byLanguage) read = read.eq("locale", requested);
  const { data: row, error: readError } = await read.maybeSingle();
  if (readError) return fail("failed", 500);

  const locale = row?.locale ?? requested;
  const moves = row?.moves ?? [];

  if (body.move === undefined) {
    return NextResponse.json({ ...replay(slug, source, locale, moves), locale });
  }

  const result = await playMove(slug, source, locale, moves, body.move);
  if (!result.ok) {
    return fail(result.error, result.error === "finished" ? 409 : 400, result.state);
  }

  const { status, score } = result.state;
  const fields = {
    moves: result.moves,
    move_count: result.moves.length,
    status,
    score,
    finished_at: status === "playing" ? null : new Date().toISOString(),
  };

  if (!row) {
    const { error } = await admin
      .from("game_sessions")
      .insert({ user_id: auth.user.id, game: slug, day, locale, ...fields });
    // Another move created the row first.
    if (error) return fail(error.code === "23505" ? "conflict" : "failed", error.code === "23505" ? 409 : 500);
  } else {
    const { data: updated, error } = await admin
      .from("game_sessions")
      .update(fields)
      .eq("user_id", auth.user.id)
      .eq("game", slug)
      .eq("day", day)
      .eq("locale", row.locale)
      .eq("move_count", row.move_count)
      .select("move_count");
    if (error) return fail("failed", 500);
    // Another move got there first: the page reloads the game.
    if (!updated || updated.length === 0) return fail("conflict", 409);
  }

  const stickers = await award(auth.user.id, slug, result.state, result.moves);
  return NextResponse.json({ ...result.state, locale, stickers });
}
