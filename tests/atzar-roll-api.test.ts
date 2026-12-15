import { ROLL_PRIZES } from "@/lib/atzar/prizes";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as roll } from "@/app/api/atzar/roll/route";
import { MAX_ROLL } from "@/lib/atzar/badges";
import { evaluateRoll, tierAchievement } from "@/lib/atzar/machine";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { fakeQuery, fakeSupabase, routeTables, type FakeSupabase } from "./helpers/supabase";

vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

let session: FakeSupabase;
let admin: FakeSupabase;

function post(body: unknown = { locale: "en" }) {
  return new NextRequest("https://dpra.example.com/api/atzar/roll", {
    method: "POST",
    body: JSON.stringify(body),
    headers: { "content-type": "application/json" },
  });
}

beforeEach(() => {
  session = fakeSupabase();
  admin = fakeSupabase();
  session.auth.getUser.mockResolvedValue({ data: { user: { id: "u1" } }, error: null } as never);
  admin.rpc.mockImplementation((async (name: string, args: { sticker_ids?: string[]; roll_tier?: string }) =>
    name === "award_stickers"
      ? { data: args.sticker_ids, error: null }
      : name === "pay_roll_prize"
        ? { data: ROLL_PRIZES[args.roll_tier as keyof typeof ROLL_PRIZES], error: null }
        : { data: "free", error: null }) as never);
  routeTables(admin, { atzar_settings: fakeQuery({ data: { online_enabled: true } }) });
  vi.mocked(createClient).mockResolvedValue(session as never);
  vi.mocked(createAdminClient).mockReturnValue(admin as never);
});

describe("POST /api/atzar/roll", () => {
  it("refuses a visitor without rolling anything", async () => {
    session.auth.getUser.mockResolvedValue({ data: { user: null }, error: null });
    const response = await roll(post());
    expect(response.status).toBe(401);
    expect(admin.rpc).not.toHaveBeenCalled();
  });

  it("rolls a number, scores it and records it for the citizen", async () => {
    const response = await roll(post());
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(Number.isInteger(body.number)).toBe(true);
    expect(body.number).toBeGreaterThanOrEqual(0);
    expect(body.number).toBeLessThanOrEqual(MAX_ROLL);
    // The score sent back is the one the badges give that number.
    const scored = evaluateRoll(body.number, "en");
    expect(body).toEqual({
      ...scored,
      roll_type: "free",
      achievements: [tierAchievement(scored.tier)],
      prize: ROLL_PRIZES[scored.tier],
    });

    expect(admin.rpc).toHaveBeenCalledWith("record_online_play", {
      target_user: "u1",
      play_score: body.score,
      play_payload: {
        number: body.number,
        badges: body.badges
          .filter((badge: { counts: boolean }) => badge.counts)
          .map((badge: { id: string }) => badge.id),
      },
    });
  });

  it("awards the achievement for the roll's tier", async () => {
    const body = await (await roll(post())).json();
    expect(admin.rpc).toHaveBeenCalledWith("award_stickers", {
      target_user: "u1",
      sticker_ids: [`atzar-${body.tier}`],
    });
  });

  it("pays the prize for the roll's tier", async () => {
    const body = await (await roll(post())).json();
    expect(admin.rpc).toHaveBeenCalledWith("pay_roll_prize", { target_user: "u1", roll_tier: body.tier });
    expect(body.prize).toBe(ROLL_PRIZES[body.tier as keyof typeof ROLL_PRIZES]);
  });

  it("answers with no achievements when the citizen already had it", async () => {
    admin.rpc.mockImplementation((async (name: string) =>
      name === "award_stickers" ? { data: [], error: null } : { data: "free", error: null }) as never);
    expect((await (await roll(post())).json()).achievements).toEqual([]);
  });

  it("says when a purchased roll was spent", async () => {
    admin.rpc.mockResolvedValue({ data: "paid", error: null });
    expect((await (await roll(post())).json()).roll_type).toBe("paid");
  });

  it.each([
    ["the machine is switched off", "disabled", 403],
    ["the citizen has no rolls left", "no_rolls", 409],
  ])("keeps the number to itself when %s", async (_case, outcome, status) => {
    admin.rpc.mockResolvedValue({ data: outcome, error: null });
    const response = await roll(post());
    expect(response.status).toBe(status);
    expect(await response.json()).toEqual({ error: outcome });
  });

  it("reports a failure to record the play without revealing the number", async () => {
    admin.rpc.mockResolvedValue({ data: null, error: { message: "disk full" } });
    const response = await roll(post());
    expect(response.status).toBe(500);
    expect(await response.json()).toEqual({ error: "failed" });
  });

  it.each([
    ["an unknown language", { locale: "xx" }],
    ["no body at all", undefined],
  ])("still rolls when sent %s", async (_case, body) => {
    const request =
      body === undefined
        ? new NextRequest("https://dpra.example.com/api/atzar/roll", { method: "POST" })
        : post(body);
    expect((await roll(request)).status).toBe(200);
  });

  describe("a rigged roll", () => {
    function rig(roll_number: number, message: string) {
      admin.rpc.mockImplementation((async (name: string) =>
        name === "take_rigged_roll"
          ? { data: [{ roll_number, message }], error: null }
          : { data: "free", error: null }) as never);
    }

    it("shows the admin's number and message, and spends, records and pays nothing", async () => {
      rig(777777, "The Party smiles on you.");
      const body = await (await roll(post())).json();

      expect(body).toEqual({
        ...evaluateRoll(777777, "en"),
        roll_type: "rigged",
        message: "The Party smiles on you.",
        achievements: [],
        prize: 0,
      });
      expect(admin.rpc).toHaveBeenCalledWith("take_rigged_roll", { target_user: "u1" });
      for (const name of ["record_online_play", "award_stickers", "pay_roll_prize"]) {
        expect(admin.rpc).not.toHaveBeenCalledWith(name, expect.anything());
      }
    });

    it("waits while the online machine is switched off", async () => {
      rig(5, "Hm.");
      routeTables(admin, { atzar_settings: fakeQuery({ data: { online_enabled: false } }) });
      const response = await roll(post());
      expect(response.status).toBe(403);
      expect(admin.rpc).not.toHaveBeenCalled();
    });

    it("rolls normally when there is none", async () => {
      admin.rpc.mockImplementation((async (name: string) =>
        name === "take_rigged_roll" ? { data: [], error: null } : { data: "free", error: null }) as never);
      const body = await (await roll(post())).json();
      expect(body.roll_type).toBe("free");
      expect(admin.rpc).toHaveBeenCalledWith("record_online_play", expect.anything());
    });
  });
});
