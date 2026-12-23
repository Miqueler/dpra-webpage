import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as roll } from "@/app/api/atzar/roll/route";
import { evaluateRoll, tierAchievement, type RollResult } from "@/lib/atzar/machine";
import { ROLL_PRIZES } from "@/lib/atzar/prizes";
import { createAdminClient } from "@/lib/supabase/admin";
import { getAuthUser } from "@/lib/supabase/server";
import { fakeQuery, fakeSupabase, routeTables, type FakeSupabase } from "./helpers/supabase";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn(), getAuthUser: vi.fn() }));

type Args = { sticker_ids: string[]; roll_tier: keyof typeof ROLL_PRIZES; plays: unknown[] };
type Reply = { data: unknown; error: unknown };

let admin: FakeSupabase;

/** The database's answers, with some of them replaced. */
function database(replies: Record<string, Reply> = {}) {
  admin.rpc.mockImplementation((async (name: string, args: Args) => {
    if (replies[name]) return replies[name];
    if (name === "take_rigged_roll") return { data: [], error: null };
    if (name === "award_stickers") return { data: args.sticker_ids, error: null };
    if (name === "pay_roll_prize") return { data: ROLL_PRIZES[args.roll_tier], error: null };
    return { data: args.plays.map((_, i) => (i === 0 ? "free" : "paid")), error: null };
  }) as never);
}

const calls = (name: string) =>
  (admin.rpc.mock.calls as unknown as [string, Args][]).filter(([called]) => called === name);

function post(count: unknown = 3) {
  return roll(
    new NextRequest("https://dpra.example.com/api/atzar/roll", {
      method: "POST",
      body: JSON.stringify({ locale: "en", count }),
    }),
  );
}

beforeEach(() => {
  admin = fakeSupabase();
  database();
  routeTables(admin, { atzar_settings: fakeQuery({ data: { online_enabled: true } }) });
  vi.mocked(createAdminClient).mockReturnValue(admin as never);
  vi.mocked(getAuthUser).mockResolvedValue({ data: { user: { id: "u1" } }, error: null } as never);
});

describe("POST /api/atzar/roll with count 3", () => {
  it("rolls three numbers, records them together and pays each one", async () => {
    const response = await post();
    expect(response.status).toBe(200);
    const body = (await response.json()) as {
      rolls: (RollResult & { roll_type: string; prize: number })[];
      achievements: string[];
    };

    expect(body.rolls.map((r) => r.roll_type)).toEqual(["free", "paid", "paid"]);
    for (const { roll_type, prize, ...result } of body.rolls) {
      expect(roll_type).toBeTruthy();
      expect(result).toEqual(evaluateRoll(result.number, "en"));
      expect(prize).toBe(ROLL_PRIZES[result.tier]);
    }
    expect(calls("record_online_plays")).toEqual([
      [
        "record_online_plays",
        {
          target_user: "u1",
          plays: body.rolls.map((r) => ({
            score: r.score,
            payload: { number: r.number, badges: r.badges.filter((b) => b.counts).map((b) => b.id) },
          })),
        },
      ],
    ]);
    expect(calls("pay_roll_prize")).toHaveLength(3);
    // Each tier's achievement once, even if two rolls share it.
    expect(body.achievements).toEqual([...new Set(body.rolls.map((r) => tierAchievement(r.tier)))]);
  });

  it.each([
    ["disabled", 403],
    ["no_rolls", 409],
  ])("reveals and pays nothing when refused with %s", async (outcome, status) => {
    database({ record_online_plays: { data: [outcome], error: null } });
    const response = await post();
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: outcome });
    expect(calls("pay_roll_prize")).toEqual([]);
  });

  it("reports a failure to record", async () => {
    database({ record_online_plays: { data: null, error: { message: "disk full" } } });
    const response = await post();
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "failed" });
  });

  it.each([0, 2, 4, -1, "3", 1000])("refuses a count of %s before rolling", async (count) => {
    const response = await post(count);
    expect(response.status).toBe(400);
    expect(admin.rpc).not.toHaveBeenCalled();
  });

  const rigged = { data: [{ roll_number: 777777, message: "Hm." }], error: null };

  it("shows a rigged roll first, and spends and pays only the other two", async () => {
    database({ take_rigged_roll: rigged });
    const body = await (await post()).json();
    expect(body.rolls).toHaveLength(3);
    expect(body.rolls[0]).toEqual({
      ...evaluateRoll(777777, "en"),
      roll_type: "rigged",
      message: "Hm.",
      prize: 0,
    });
    expect(calls("record_online_plays")[0][1].plays).toHaveLength(2);
    expect(calls("pay_roll_prize")).toHaveLength(2);
  });

  it("still shows a rigged roll when the other two are refused", async () => {
    database({
      take_rigged_roll: rigged,
      record_online_plays: { data: ["no_rolls"], error: null },
    });
    const response = await post();
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.rolls.map((r: RollResult) => r.number)).toEqual([777777]);
    expect(calls("pay_roll_prize")).toEqual([]);
  });
});
