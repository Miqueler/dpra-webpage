import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/games/[game]/route";
import { gameDay } from "@/lib/games/day";
import { newspeak } from "@/lib/games/newspeak";
import { puzzleFor } from "@/lib/games/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import { fakeQuery, fakeSupabase, routeTables, type FakeQuery, type FakeSupabase } from "./helpers/supabase";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(), getAuthUser: vi.fn() }));

let session: FakeSupabase;
let admin: FakeSupabase;

function call(game: string, body: unknown) {
  const request = new NextRequest(`https://dpra.example.com/api/games/${game}`, {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
  return POST(request, { params: Promise.resolve({ game }) });
}

function signIn(id: string | null) {
  vi.mocked(getAuthUser).mockResolvedValue({ data: { user: id ? { id } : null }, error: null } as never);
}

beforeEach(() => {
  vi.stubEnv("GAMES_SECRET", "test-secret");
  session = fakeSupabase();
  admin = fakeSupabase();
  vi.mocked(createClient).mockResolvedValue(session as never);
  vi.mocked(createAdminClient).mockReturnValue(admin as never);
  signIn(null);
});

describe("POST /api/games/<game>", () => {
  it("knows only the three daily games", async () => {
    expect((await call("atzar", { mode: "practice" })).status).toBe(404);
  });

  it("refuses a body it cannot read", async () => {
    expect((await call("quota", { mode: "sideways" })).status).toBe(400);
  });
});

describe("practice", () => {
  const id = "practice-123";

  it("deals a puzzle to anyone, logged in or not, and stores nothing", async () => {
    const response = await call("quota", { mode: "practice", locale: "en", practice: { id, moves: [] } });
    const body = await response.json();
    expect(response.status).toBe(200);
    expect(body.status).toBe("playing");
    expect(body.view.numbers).toHaveLength(6);
    expect(body.moves).toEqual([]);
    expect(admin.from).not.toHaveBeenCalled();
  });

  it("plays a move on top of the ones the browser sends back", async () => {
    const first = await (
      await call("interrogation", { mode: "practice", practice: { id, moves: [] }, move: { kind: "above", n: 500 } })
    ).json();
    const second = await (
      await call("interrogation", {
        mode: "practice",
        practice: { id, moves: first.moves },
        move: { kind: "above", n: 250 },
      })
    ).json();
    expect(second.moves).toEqual([
      { kind: "above", n: 500 },
      { kind: "above", n: 250 },
    ]);
    expect(second.view.turns).toHaveLength(2);
    expect(second.view.secret).toBeNull();
  });

  it("explains a refused move without playing it", async () => {
    const response = await call("newspeak", {
      mode: "practice",
      locale: "en",
      practice: { id, moves: [] },
      move: "qzxvb",
    });
    expect(response.status).toBe(400);
    const body = await response.json();
    expect(body.error).toBe("not_a_word");
    expect(body.view.guesses).toEqual([]);
  });

  it("gives none of the daily achievements for practice, even to a citizen", async () => {
    signIn("22222222-2222-2222-2222-222222222222");
    const move = { kind: "combine", a: 0, op: "*", b: 1 };
    const body = await (await call("quota", { mode: "practice", practice: { id, moves: [] }, move })).json();
    expect(admin.rpc).not.toHaveBeenCalled();
    expect(body.stickers).toBeUndefined();
  });

  it("records a citizen's practice win and gives them the practice achievements it earns", async () => {
    signIn("22222222-2222-2222-2222-222222222222");
    admin.rpc.mockImplementation((async (name: string) =>
      name === "record_practice_win"
        ? { data: 10, error: null }
        : { data: ["practice-newspeak-won", "practice-newspeak-10"], error: null }) as never);
    const source = { kind: "practice", id, anyLength: true } as const;
    const answer = puzzleFor("newspeak", source, "en").answer;
    const body = await (
      await call("newspeak", { mode: "practice", locale: "en", practice: { id, moves: [], anyLength: true }, move: answer })
    ).json();

    expect(body.status).toBe("won");
    expect(admin.rpc).toHaveBeenCalledWith("record_practice_win", {
      target_user: "22222222-2222-2222-2222-222222222222",
      game_slug: "newspeak",
      puzzle_id: `any:en:${id}`,
    });
    const calls = admin.rpc.mock.calls as unknown as [string, { sticker_ids: string[] }][];
    const awarded = calls.find(([name]) => name === "award_stickers")![1];
    expect(awarded.sticker_ids).toEqual(
      expect.arrayContaining(["practice-newspeak-won", "practice-newspeak-10"]),
    );
    expect(awarded.sticker_ids).not.toContain("newspeak-won");
    expect(awarded.sticker_ids.includes("practice-newspeak-long")).toBe(answer.length > 8);
    expect(body.stickers).toEqual(["practice-newspeak-won", "practice-newspeak-10"]);
  });

  it("gives no practice achievements to a visitor", async () => {
    const answer = puzzleFor("newspeak", { kind: "practice", id }, "en").answer;
    const body = await (
      await call("newspeak", { mode: "practice", locale: "en", practice: { id, moves: [] }, move: answer })
    ).json();
    expect(body.status).toBe("won");
    expect(admin.rpc).not.toHaveBeenCalled();
    expect(body.stickers).toBeUndefined();
  });

  it("deals Newspeak of any length when asked, and takes a long guess only then", async () => {
    const anyLength = { kind: "practice", id, anyLength: true } as const;
    const open = await (
      await call("newspeak", { mode: "practice", locale: "en", practice: { id, moves: [], anyLength: true } })
    ).json();
    expect(open.view.maxLetters).toBeNull();

    const long = await (
      await call("newspeak", {
        mode: "practice",
        locale: "en",
        practice: { id, moves: [], anyLength: true },
        move: "revolution",
      })
    ).json();
    expect(long.moves).toEqual(["revolution"]);
    expect(long.view.guesses[0].word).toBe("revolution");
    expect(puzzleFor("newspeak", anyLength, "en").maxLetters).toBeNull();

    const refused = await call("newspeak", {
      mode: "practice",
      locale: "en",
      practice: { id, moves: [] },
      move: "revolution",
    });
    expect(refused.status).toBe(400);
    expect((await refused.json()).error).toBe("length");
  });

    it("deals the Plan's extra operators only when asked", async () => {
    const plain = await (await call("quota", { mode: "practice", practice: { id, moves: [] } })).json();
    expect(plain.view.extra).toBe(false);
    const extra = await (
      await call("quota", { mode: "practice", practice: { id, moves: [], extraOps: true }, move: { kind: "apply", a: 0, fn: "square" } })
    ).json();
    expect(extra.view.extra).toBe(true);
    expect(extra.moves).toEqual([{ kind: "apply", a: 0, fn: "square" }]);
    const refused = await call("quota", { mode: "practice", practice: { id, moves: [] }, move: { kind: "apply", a: 0, fn: "square" } });
    expect(refused.status).toBe(400);
  });

    it("refuses a made-up id or too many moves", async () => {
    expect((await call("quota", { mode: "practice", practice: { id: "x", moves: [] } })).status).toBe(400);
    const moves = new Array(30).fill({ kind: "accuse", n: 1 });
    expect((await call("interrogation", { mode: "practice", practice: { id, moves } })).status).toBe(400);
  });
});

describe("the daily game", () => {
  const user = "11111111-1111-1111-1111-111111111111";
  const day = () => gameDay();
  let read: FakeQuery;
  let write: FakeQuery;

  function stored(row: Record<string, unknown> | null) {
    read = fakeQuery({ data: row });
    write = fakeQuery({ data: [{ move_count: 1 }] });
    routeTables(admin, { game_sessions: [read, write] });
  }

  beforeEach(() => signIn(user));

  it("needs a citizen", async () => {
    signIn(null);
    expect((await call("quota", { mode: "daily", move: { kind: "submit" } })).status).toBe(401);
  });

  it("shows today's game without playing when no move is sent", async () => {
    stored(null);
    const body = await (await call("newspeak", { mode: "daily", locale: "ca" })).json();
    expect(body).toMatchObject({ status: "playing", locale: "ca", view: { guesses: [], answer: null } });
    expect(write.insert).not.toHaveBeenCalled();
  });

  it("stores the first move of the day", async () => {
    stored(null);
    const response = await call("interrogation", { mode: "daily", locale: "es", move: { kind: "above", n: 500 } });
    expect(response.status).toBe(200);
    expect(write.insert).toHaveBeenCalledWith({
      user_id: user,
      game: "interrogation",
      day: day(),
      locale: "es",
      moves: [{ kind: "above", n: 500 }],
      move_count: 1,
      status: "playing",
      score: null,
      finished_at: null,
    });
  });

  it("adds a move only if no other move got there first", async () => {
    stored({ locale: "en", moves: [{ kind: "above", n: 500 }], move_count: 1, status: "playing" });
    await call("interrogation", { mode: "daily", move: { kind: "above", n: 250 } });
    expect(write.update).toHaveBeenCalledWith(
      expect.objectContaining({ move_count: 2, moves: [{ kind: "above", n: 500 }, { kind: "above", n: 250 }] }),
    );
    expect(write.eq).toHaveBeenCalledWith("move_count", 1);

    stored({ locale: "en", moves: [], move_count: 0, status: "playing" });
    write = fakeQuery({ data: [] });
    routeTables(admin, { game_sessions: [read, write] });
    const conflict = await call("interrogation", { mode: "daily", move: { kind: "above", n: 250 } });
    expect(conflict.status).toBe(409);
    expect((await conflict.json()).error).toBe("conflict");
  });

  it("plays Newspeak in the language asked for, each with its own game, and wins with its word", async () => {
    const answer = puzzleFor("newspeak", { kind: "daily", day: day() }, "es").answer;
    stored({ locale: "es", moves: [], move_count: 0, status: "playing" });
    const body = await (await call("newspeak", { mode: "daily", locale: "es", move: answer })).json();

    expect(body).toMatchObject({ status: "won", score: 1, locale: "es", view: { answer } });
    expect(read.eq).toHaveBeenCalledWith("locale", "es");
    expect(write.eq).toHaveBeenCalledWith("locale", "es");
    expect(write.update).toHaveBeenCalledWith(
      expect.objectContaining({ status: "won", score: 1, finished_at: expect.any(String) }),
    );
  });

  it("awards the stickers a move earns, and answers with the new ones", async () => {
    const answer = puzzleFor("newspeak", { kind: "daily", day: day() }, "en").answer;
    stored({ locale: "en", moves: [], move_count: 0, status: "playing" });
    admin.rpc.mockResolvedValue({ data: ["newspeak-quick"], error: null } as never);

    const body = await (await call("newspeak", { mode: "daily", locale: "en", move: answer })).json();
    expect(admin.rpc).toHaveBeenCalledWith("award_stickers", {
      target_user: user,
      sticker_ids: ["newspeak-won", "newspeak-quick"],
    });
    expect(body.stickers).toEqual(["newspeak-quick"]);
  });

  it("keeps the other games at one a day, whatever the language", async () => {
    stored({ locale: "ca", moves: [], move_count: 0, status: "playing" });
    const body = await (await call("interrogation", { mode: "daily", locale: "en" })).json();
    expect(body.locale).toBe("ca");
    expect(read.eq).not.toHaveBeenCalledWith("locale", expect.anything());
  });

  it("never sends the word while the game is on", async () => {
    stored(null);
    const body = await (await call("newspeak", { mode: "daily", locale: "en", move: "power" })).json();
    const answer = puzzleFor("newspeak", { kind: "daily", day: day() }, "en").answer;
    if (answer !== "power") {
      expect(body.view.answer).toBeNull();
      expect(JSON.stringify(body)).not.toContain(`"${answer}"`);
    }
    expect(newspeak.maxMoves).toBe(8);
  });

  it("refuses moves once the game is over", async () => {
    stored({ locale: "en", moves: [{ kind: "submit" }], move_count: 1, status: "lost" });
    const response = await call("quota", { mode: "daily", move: { kind: "undo" } });
    expect(response.status).toBe(409);
    expect((await response.json()).error).toBe("finished");
    expect(write.update).not.toHaveBeenCalled();
  });
});

describe("a game the Commissariat has closed", () => {
  it("cannot be played, daily or practice", async () => {
    session.rpc.mockResolvedValue({ data: false, error: null });
    signIn("u1");
    const practice = await call("quota", { mode: "practice", practice: { id: "practice-123", moves: [] } });
    expect(practice.status).toBe(403);
    expect((await practice.json()).error).toBe("closed");
    expect((await call("quota", { mode: "daily" })).status).toBe(403);
    expect(session.rpc).toHaveBeenCalledWith("feature_enabled", { feature_name: "quota" });
    expect(admin.from).not.toHaveBeenCalled();
  });
});
