import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { RANKS } from "@/lib/ranks";
import { buyQuote, sellQuote } from "@/lib/market/quote";
import { SYMBOLS } from "@/lib/market/companies";
import { createDatabase, type TestDatabase } from "./helpers/database";

// Runs the real SQL in supabase/migrations against an in-memory Postgres.
// Every test signs up its own citizens, so tests do not depend on each other.

let db: TestDatabase;
let n = 0;

/** A username no other test uses. */
function unique(base: string) {
  n += 1;
  return `${base}_${n}`;
}

/** A confirmed citizen with the 50-coin sign-up bonus. */
async function citizen(base = "citizen") {
  const username = unique(base);
  const id = await db.signUp({ metadata: { username } });
  return { id, username };
}

/** A citizen promoted to admin, the way the guide says to do it by hand. */
async function commissar() {
  const admin = await citizen("commissar");
  await db.admin("update profiles set is_admin = true where id = $1", [admin.id]);
  return admin;
}

beforeAll(async () => {
  db = await createDatabase();
}, 60_000);

afterAll(async () => {
  await db?.close();
});

describe("the functions the site calls", () => {
  // Supabase rejects an UPDATE or DELETE with no WHERE clause at run time
  // ("UPDATE requires a WHERE clause"). The in-memory Postgres does not, so
  // this reads the functions as they stand after every migration.
  it("never update or delete without a WHERE clause", async () => {
    const functions = await db.admin<{ name: string; body: string }>(
      `select p.proname as name, p.prosrc as body
       from pg_proc p join pg_namespace n on n.oid = p.pronamespace
       where n.nspname = 'public'`,
    );
    expect(functions.length).toBeGreaterThan(5);

    const offenders: string[] = [];
    for (const { name, body } of functions) {
      const code = body.replace(/--.*$/gm, "");
      for (const statement of code.split(";")) {
        const write = /\b(update\s+[\w.]+\s+set|delete\s+from)\b/i.test(statement);
        const upsert = /\bdo\s+update\s+set\b/i.test(statement);
        if (write && !upsert && !/\bwhere\b/i.test(statement)) offenders.push(name);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("running a migration again", () => {
  // Migrations are pasted into the Supabase SQL editor by hand. From 0026 on,
  // each one can be run a second time, so a run that stopped halfway, or a
  // file run twice by mistake, is mended by running it again.
  const FIRST_RERUNNABLE = "0026";

  it("works for every migration from 0026 on", async () => {
    const fresh = await createDatabase();
    try {
      const dir = join(process.cwd(), "supabase/migrations");
      const files = readdirSync(dir).filter((file) => file >= FIRST_RERUNNABLE).sort();
      expect(files.length).toBeGreaterThanOrEqual(3);
      for (const file of files) {
        await expect(fresh.pg.exec(readFileSync(join(dir, file), "utf8")), file).resolves.toBeDefined();
      }
    } finally {
      await fresh.close();
    }
  }, 120_000);
});

describe("signing up", () => {
  it("creates a profile with a machine code and the sign-up bonus", async () => {
    const id = await db.signUp({ email: "newcomer@upc.edu" });
    const profile = await db.profile(id);

    expect(profile).toMatchObject({
      username: "newcomer",
      coins: 50,
      rank: "citizen",
      is_admin: false,
      invited_by: null,
    });
    // No 0/O or 1/I, so the code can be read off a screen and typed in.
    expect(profile.machine_code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(await db.ledger(id)).toEqual([[50, "signup_bonus"]]);
  });

  it("uses the username the citizen asked for", async () => {
    const username = unique("great.abril");
    const id = await db.signUp({ email: "someone@upc.edu", metadata: { username } });
    expect((await db.profile(id)).username).toBe(username);
  });

  it.each(["ab", "has spaces", "x".repeat(21), "", "abríl", "a@b"])(
    "ignores the unacceptable requested username %j and falls back to the email",
    async (username) => {
      const local = unique("fallback");
      const id = await db.signUp({ email: `${local}@upc.edu`, metadata: { username } });
      expect((await db.profile(id)).username).toBe(local);
    },
  );

  it("numbers a requested username that is already taken", async () => {
    const username = unique("popular");
    await db.signUp({ metadata: { username } });
    const second = await db.signUp({ metadata: { username } });
    const third = await db.signUp({ metadata: { username } });

    expect((await db.profile(second)).username).toBe(`${username}1`);
    expect((await db.profile(third)).username).toBe(`${username}2`);
  });

  it("numbers an email-derived username that is already taken", async () => {
    const local = unique("twin");
    await db.signUp({ email: `${local}@upc.edu` });
    const second = await db.signUp({ email: `${local}@gmail.com` });
    expect((await db.profile(second)).username).toBe(`${local}1`);
  });

  it("gives every citizen a different machine code", async () => {
    const ids = await Promise.all(Array.from({ length: 5 }, () => citizen().then((c) => c.id)));
    const codes = await Promise.all(ids.map(async (id) => (await db.profile(id)).machine_code));
    expect(new Set(codes).size).toBe(5);
  });

  it("copies the Google avatar onto the profile", async () => {
    const id = await db.signUp({
      metadata: { username: unique("pictured"), avatar_url: "https://lh3.example/a.png" },
    });
    const [row] = await db.admin("select avatar_url from profiles where id = $1", [id]);
    expect(row.avatar_url).toBe("https://lh3.example/a.png");
  });
});

describe("the sign-up bonus for email sign-ups", () => {
  it("is withheld until the email is confirmed", async () => {
    const id = await db.signUp({ confirmed: false, metadata: { username: unique("pending") } });
    expect((await db.profile(id)).coins).toBe(0);
    expect(await db.ledger(id)).toEqual([]);

    await db.confirmEmail(id);
    expect((await db.profile(id)).coins).toBe(50);
    expect(await db.ledger(id)).toEqual([[50, "signup_bonus"]]);
  });

  it("is never paid twice", async () => {
    const id = await db.signUp({ confirmed: false, metadata: { username: unique("once") } });
    await db.confirmEmail(id);
    // e.g. the address is changed and confirmed again
    await db.admin("update auth.users set email_confirmed_at = null where id = $1", [id]);
    await db.confirmEmail(id);

    expect((await db.profile(id)).coins).toBe(50);
    expect(await db.ledger(id)).toEqual([[50, "signup_bonus"]]);
  });

  it("cannot be claimed by calling the function directly", async () => {
    const { id } = await citizen();
    await expect(db.as(id, "select grant_signup_bonus($1)", [id])).rejects.toThrow(
      /permission denied/,
    );
  });
});

describe("changing a username", () => {
  const rename = (id: string, username: string, target = id) =>
    db.as(id, "update profiles set username = $1 where id = $2 returning username", [
      username,
      target,
    ]);

  it("lets a citizen rename themself", async () => {
    const { id } = await citizen();
    const username = unique("renamed");
    expect(await rename(id, username)).toEqual([{ username }]);
    expect((await db.profile(id)).username).toBe(username);
  });

  it.each(["ab", "has spaces", "x".repeat(21), "", "abríl", "a@b", "<b>hi</b>"])(
    "refuses the unacceptable username %j",
    async (username) => {
      const me = await citizen();
      await expect(rename(me.id, username)).rejects.toThrow(/not acceptable/);
      expect((await db.profile(me.id)).username).toBe(me.username);
    },
  );

  it("refuses a username that belongs to someone else, with the code the form expects", async () => {
    const me = await citizen();
    const other = await citizen();
    // UsernameForm shows its "taken" message for Postgres error 23505.
    await expect(rename(me.id, other.username)).rejects.toMatchObject({ code: "23505" });
  });

  it("does not let a citizen rename someone else", async () => {
    const me = await citizen();
    const other = await citizen();
    expect(await rename(me.id, unique("hijacked"), other.id)).toEqual([]);
    expect((await db.profile(other.id)).username).toBe(other.username);
  });

  it("does not let a visitor rename anyone", async () => {
    const other = await citizen();
    expect(
      await db.as(null, "update profiles set username = $1 where id = $2 returning id", [
        unique("anon"),
        other.id,
      ]),
    ).toEqual([]);
  });

  it("leaves an older email-derived name alone when other fields change", async () => {
    // Names derived from an email may contain characters the rule forbids.
    const local = `legacy+tag${unique("")}`;
    const id = await db.signUp({ email: `${local}@upc.edu` });
    expect((await db.profile(id)).username).toBe(local);

    await db.as(id, "update profiles set avatar_url = 'https://x.example/a.png' where id = $1", [
      id,
    ]);
    expect((await db.profile(id)).username).toBe(local);
  });
});

describe("fields only the Party may change", () => {
  it.each([
    ["coins", "coins = 1000000"],
    ["rank", "rank = 'Supreme Leader'"],
    ["is_admin", "is_admin = true"],
    ["machine_code", "machine_code = 'HACKED'"],
    // Back-dating it would let the daily bonus be claimed again.
    ["last_daily_bonus_at", "last_daily_bonus_at = '2000-01-01'"],
  ])("refuses a citizen editing their own %s", async (_column, assignment) => {
    const { id } = await citizen();
    const before = await db.profile(id);

    await expect(db.as(id, `update profiles set ${assignment} where id = $1`, [id])).rejects.toThrow(
      /Only the Party/,
    );
    expect(await db.profile(id)).toEqual(before);
  });

  it("refuses a citizen assigning themself a sponsor", async () => {
    const me = await citizen();
    const other = await citizen();
    await expect(
      db.as(me.id, "update profiles set invited_by = $1 where id = $2", [other.id, me.id]),
    ).rejects.toThrow(/Only the Party/);
  });
});

describe("claim_daily_bonus", () => {
  it("pays 20 coins once per day", async () => {
    const { id } = await citizen();
    const [today] = await db.admin<{ today: string }>("select current_date::text as today");

    expect(await db.as(id, "select claim_daily_bonus() as paid")).toEqual([{ paid: 20 }]);
    expect(await db.profile(id)).toMatchObject({ coins: 70, last_daily_bonus_at: today.today });
    expect(await db.ledger(id)).toEqual([
      [20, "daily_bonus"],
      [50, "signup_bonus"],
    ]);

    await expect(db.as(id, "select claim_daily_bonus()")).rejects.toThrow(
      /already been distributed/,
    );
    expect((await db.profile(id)).coins).toBe(70);
  });

  it("pays 2 coins more for each day of streak after the first, up to 50", async () => {
    const { id } = await citizen();
    for (let ago = 1; ago <= 4; ago++) {
      await db.admin(
        "insert into activity_days (user_id, day) values ($1, (now() at time zone 'Europe/Madrid')::date - $2::int)",
        [id, ago],
      );
    }
    // Five days in a row with today.
    expect(await db.as(id, "select claim_daily_bonus() as paid")).toEqual([{ paid: 28 }]);

    const long = await citizen();
    for (let ago = 1; ago <= 40; ago++) {
      await db.admin(
        "insert into activity_days (user_id, day) values ($1, (now() at time zone 'Europe/Madrid')::date - $2::int)",
        [long.id, ago],
      );
    }
    expect(await db.as(long.id, "select claim_daily_bonus() as paid")).toEqual([{ paid: 50 }]);
  });

  it("pays again the next day", async () => {
    const { id } = await citizen();
    await db.as(id, "select claim_daily_bonus()");
    await db.admin("update profiles set last_daily_bonus_at = current_date - 1 where id = $1", [id]);

    await db.as(id, "select claim_daily_bonus()");
    expect((await db.profile(id)).coins).toBe(90);
  });

  it("pays each citizen separately", async () => {
    const a = await citizen();
    const b = await citizen();
    await db.as(a.id, "select claim_daily_bonus()");
    await db.as(b.id, "select claim_daily_bonus()");

    expect((await db.profile(a.id)).coins).toBe(70);
    expect((await db.profile(b.id)).coins).toBe(70);
  });

  it("pays nothing to a visitor", async () => {
    await expect(db.as(null, "select claim_daily_bonus()")).rejects.toThrow();
  });
});

describe("buy_roll", () => {
  const freeRollUsed = async (id: string) =>
    (
      await db.admin<{ free_roll_used: boolean }>(
        "select free_roll_used from daily_rolls where user_id = $1 and roll_date = current_date",
        [id],
      )
    )[0]?.free_roll_used;

  it("spends 20 coins per extra roll and stops when the citizen cannot pay", async () => {
    const { id } = await citizen();

    await db.as(id, "select buy_roll()");
    expect((await db.profile(id)).coins).toBe(30);
    expect((await db.profile(id)).extra_rolls).toBe(1);

    await db.as(id, "select buy_roll()");
    expect((await db.profile(id)).coins).toBe(10);
    expect((await db.profile(id)).extra_rolls).toBe(2);

    await expect(db.as(id, "select buy_roll()")).rejects.toThrow(/Insufficient coins/);
    expect((await db.profile(id)).coins).toBe(10);
    expect((await db.profile(id)).extra_rolls).toBe(2);
    expect(await db.ledger(id)).toEqual([
      [-20, "roll_purchase"],
      [-20, "roll_purchase"],
      [50, "signup_bonus"],
    ]);
  });

  it("keeps a free roll that was already used today", async () => {
    const { id } = await citizen();
    await db.admin("insert into daily_rolls (user_id, free_roll_used) values ($1, true)", [id]);

    await db.as(id, "select buy_roll()");
    expect((await db.profile(id)).extra_rolls).toBe(1);
    expect(await freeRollUsed(id)).toBe(true);
  });

  it("can be bought with exactly 20 coins", async () => {
    const { id } = await citizen();
    await db.admin("update profiles set coins = 20 where id = $1", [id]);

    await db.as(id, "select buy_roll()");
    expect((await db.profile(id)).coins).toBe(0);
  });
});

describe("buy_rolls", () => {
  it("buys several rolls in one purchase, on top of earlier ones", async () => {
    const { id } = await citizen();
    await db.admin("update profiles set coins = 100 where id = $1", [id]);
    await db.as(id, "select buy_roll()");
    await db.as(id, "select buy_rolls(3)");

    expect((await db.profile(id)).extra_rolls).toBe(4);
    expect((await db.profile(id)).coins).toBe(20);
    expect(await db.ledger(id)).toContainEqual([-60, "roll_purchase"]);
  });

  it("buys none when the citizen cannot pay for all", async () => {
    const { id } = await citizen(); // 50 coins
    await expect(db.as(id, "select buy_rolls(3)")).rejects.toThrow(/Insufficient coins/);
    expect((await db.profile(id)).extra_rolls).toBe(0);
    expect((await db.profile(id)).coins).toBe(50);
  });

  it.each(["0", "-5", "101", "null", "2147483647"])("refuses a quantity of %s", async (quantity) => {
    const { id } = await citizen();
    await expect(db.as(id, `select buy_rolls(${quantity})`)).rejects.toThrow(/between 1 and 100/);
    expect((await db.profile(id)).coins).toBe(50);
  });

  it("sells nothing to a visitor", async () => {
    await expect(db.as(null, "select buy_rolls(1)")).rejects.toThrow(/permission denied/);
  });
});

describe("redeem_invite", () => {
  it("pays 25 coins to both the new citizen and their sponsor", async () => {
    const sponsor = await citizen("sponsor");
    const recruit = await citizen("recruit");

    await db.as(recruit.id, "select redeem_invite($1)", [sponsor.username]);

    expect(await db.profile(recruit.id)).toMatchObject({ coins: 75, invited_by: sponsor.id });
    expect((await db.profile(sponsor.id)).coins).toBe(75);
    expect(await db.ledger(sponsor.id)).toContainEqual([25, "invite_bonus"]);
    expect(await db.ledger(recruit.id)).toContainEqual([25, "invite_bonus"]);
  });

  it("can only be redeemed once per citizen", async () => {
    const first = await citizen("sponsor");
    const second = await citizen("sponsor");
    const recruit = await citizen("recruit");
    await db.as(recruit.id, "select redeem_invite($1)", [first.username]);

    await expect(
      db.as(recruit.id, "select redeem_invite($1)", [second.username]),
    ).rejects.toThrow(/already been redeemed/);
    expect((await db.profile(recruit.id)).coins).toBe(75);
    expect((await db.profile(second.id)).coins).toBe(50);
  });

  it("refuses an unknown sponsor", async () => {
    const recruit = await citizen("recruit");
    await expect(
      db.as(recruit.id, "select redeem_invite($1)", ["nobody_at_all"]),
    ).rejects.toThrow(/Unknown sponsor/);
    expect((await db.profile(recruit.id)).coins).toBe(50);
  });

  it("refuses a citizen sponsoring themself", async () => {
    const me = await citizen();
    await expect(db.as(me.id, "select redeem_invite($1)", [me.username])).rejects.toThrow(
      /cannot sponsor themself/,
    );
    expect(await db.profile(me.id)).toMatchObject({ coins: 50, invited_by: null });
  });

  it("still finds a sponsor who has renamed themself", async () => {
    const sponsor = await citizen("sponsor");
    const recruit = await citizen("recruit");
    const renamed = unique("renamed_sponsor");
    await db.as(sponsor.id, "update profiles set username = $1 where id = $2", [
      renamed,
      sponsor.id,
    ]);

    await db.as(recruit.id, "select redeem_invite($1)", [renamed]);
    expect((await db.profile(recruit.id)).invited_by).toBe(sponsor.id);
  });
});

describe("grant_coins", () => {
  it("lets an admin grant coins, recording who and why", async () => {
    const admin = await commissar();
    const target = await citizen();

    await db.as(admin.id, "select grant_coins($1, 40, 'event_grant', 'May Day parade')", [
      target.id,
    ]);

    expect((await db.profile(target.id)).coins).toBe(90);
    const [entry] = await db.admin(
      "select amount, reason, note, created_by from coin_transactions where user_id = $1 and reason = 'event_grant'",
      [target.id],
    );
    expect(entry).toEqual({
      amount: 40,
      reason: "event_grant",
      note: "May Day parade",
      created_by: admin.id,
    });
  });

  it("lets an admin take coins away", async () => {
    const admin = await commissar();
    const target = await citizen();
    await db.as(admin.id, "select grant_coins($1, -30, 'admin_grant')", [target.id]);
    expect((await db.profile(target.id)).coins).toBe(20);
  });

  it("refuses a citizen who is not an admin", async () => {
    const me = await citizen();
    await expect(
      db.as(me.id, "select grant_coins($1, 1000, 'admin_grant')", [me.id]),
    ).rejects.toThrow(/Only the Commissariat/);
    expect((await db.profile(me.id)).coins).toBe(50);
  });

  it("refuses a visitor", async () => {
    const target = await citizen();
    await expect(
      db.as(null, "select grant_coins($1, 1000, 'admin_grant')", [target.id]),
    ).rejects.toThrow();
    expect((await db.profile(target.id)).coins).toBe(50);
  });

  it.each(["signup_bonus", "daily_bonus", "roll_purchase", "whatever"])(
    "refuses the reason %j",
    async (reason) => {
      const admin = await commissar();
      const target = await citizen();
      await expect(
        db.as(admin.id, "select grant_coins($1, 10, $2)", [target.id, reason]),
      ).rejects.toThrow(/Invalid grant reason/);
      expect((await db.profile(target.id)).coins).toBe(50);
    },
  );
});

describe("set_rank", () => {
  it.each(RANKS)("lets an admin assign the rank %j", async (rank) => {
    const admin = await commissar();
    const target = await citizen();

    await db.as(admin.id, "select set_rank($1, $2)", [target.id, rank]);

    expect((await db.profile(target.id)).rank).toBe(rank);
  });

  it("knows exactly the ranks the site translates", async () => {
    const [{ definition }] = await db.admin<{ definition: string }>(
      `select pg_get_constraintdef(oid) as definition
       from pg_constraint where conname = 'profiles_rank_check'`,
    );
    const allowed = [...definition.matchAll(/'([^']+)'/g)].map((match) => match[1]);
    expect(allowed.sort()).toEqual([...RANKS].sort());
  });

  it("refuses a citizen who is not an admin", async () => {
    const me = await citizen();
    await expect(db.as(me.id, "select set_rank($1, 'supreme_leader')", [me.id])).rejects.toThrow(
      /Only the Commissariat/,
    );
    expect((await db.profile(me.id)).rank).toBe("citizen");
  });

  it("refuses a visitor", async () => {
    const target = await citizen();
    await expect(db.as(null, "select set_rank($1, 'supreme_leader')", [target.id])).rejects.toThrow();
    expect((await db.profile(target.id)).rank).toBe("citizen");
  });

  it.each(["", "Citizen", "Hero of Labour", "emperor", null])(
    "refuses the rank %j",
    async (rank) => {
      const admin = await commissar();
      const target = await citizen();
      await expect(
        db.as(admin.id, "select set_rank($1, $2)", [target.id, rank]),
      ).rejects.toThrow(/Unknown rank/);
      expect((await db.profile(target.id)).rank).toBe("citizen");
    },
  );

  it("refuses a citizen who does not exist", async () => {
    const admin = await commissar();
    await expect(
      db.as(admin.id, "select set_rank('00000000-0000-0000-0000-000000000000', 'comrade')"),
    ).rejects.toThrow(/Unknown citizen/);
  });
});

describe("delete_citizen", () => {
  const exists = async (id: string) =>
    (await db.admin("select 1 from auth.users where id = $1", [id])).length === 1;

  it("removes the citizen and everything attached to them", async () => {
    const admin = await commissar();
    const target = await citizen("doomed");
    const friend = await citizen("friend");
    await db.as(friend.id, "select redeem_invite($1)", [target.username]);
    await db.admin(
      "insert into friendships (user_id, friend_id, status) values ($1, $2, 'accepted')",
      [target.id, friend.id],
    );
    await db.admin("insert into rng_sessions (user_id, score) values ($1, 7)", [target.id]);

    await db.as(admin.id, "select delete_citizen($1)", [target.id]);

    expect(await exists(target.id)).toBe(false);
    expect(await db.profile(target.id)).toBeUndefined();
    for (const table of ["coin_transactions", "rng_sessions"]) {
      expect(await db.admin(`select 1 from ${table} where user_id = $1`, [target.id])).toEqual([]);
    }
    expect(
      await db.admin("select 1 from friendships where user_id = $1 or friend_id = $1", [target.id]),
    ).toEqual([]);
    // The people they knew stay, without a sponsor.
    expect(await db.profile(friend.id)).toMatchObject({ invited_by: null, coins: 75 });
  });

  it("keeps the coins a deleted former admin granted", async () => {
    const admin = await commissar();
    const former = await commissar();
    const target = await citizen();
    await db.as(former.id, "select grant_coins($1, 10, 'admin_grant')", [target.id]);
    await db.admin("update profiles set is_admin = false where id = $1", [former.id]);

    await db.as(admin.id, "select delete_citizen($1)", [former.id]);

    expect(await exists(former.id)).toBe(false);
    expect(
      await db.admin(
        "select created_by from coin_transactions where user_id = $1 and reason = 'admin_grant'",
        [target.id],
      ),
    ).toEqual([{ created_by: null }]);
    expect((await db.profile(target.id)).coins).toBe(60);
  });

  it("refuses to delete an admin, including oneself", async () => {
    const admin = await commissar();
    const other = await commissar();
    for (const id of [admin.id, other.id]) {
      await expect(db.as(admin.id, "select delete_citizen($1)", [id])).rejects.toThrow(
        /commissar cannot be deleted/,
      );
      expect(await exists(id)).toBe(true);
    }
  });

  it("refuses a citizen who is not an admin", async () => {
    const me = await citizen();
    const target = await citizen();
    await expect(db.as(me.id, "select delete_citizen($1)", [target.id])).rejects.toThrow(
      /Only the Commissariat/,
    );
    expect(await exists(target.id)).toBe(true);
  });

  it("refuses a visitor", async () => {
    const target = await citizen();
    await expect(db.as(null, "select delete_citizen($1)", [target.id])).rejects.toThrow();
    expect(await exists(target.id)).toBe(true);
  });

  it("refuses a citizen who does not exist", async () => {
    const admin = await commissar();
    await expect(
      db.as(admin.id, "select delete_citizen('00000000-0000-0000-0000-000000000000')"),
    ).rejects.toThrow(/Unknown citizen/);
  });
});

describe("admin_citizens", () => {
  it("shows an admin each citizen's file", async () => {
    const admin = await commissar();
    const sponsor = await citizen("sponsor");
    const local = unique("recruit");
    const recruit = await db.signUp({ email: `${local}@upc.edu`, confirmed: false });
    await db.confirmEmail(recruit);
    await db.as(recruit, "select redeem_invite($1)", [sponsor.username]);
    await db.admin(
      "insert into friendships (user_id, friend_id, status) values ($1, $2, 'accepted')",
      [recruit, sponsor.id],
    );
    await db.admin("insert into rng_sessions (user_id, score) values ($1, 7), ($1, 42)", [recruit]);
    await db.admin("update auth.users set last_sign_in_at = '2026-05-01T10:00:00Z' where id = $1", [
      recruit,
    ]);

    const rows = await db.as(admin.id, "select * from admin_citizens()");
    const file = (id: string) => rows.find((row) => row.id === id);

    expect(file(recruit)).toMatchObject({
      username: local,
      rank: "citizen",
      coins: 75,
      is_admin: false,
      email: `${local}@upc.edu`,
      email_confirmed: true,
      invited_by_username: sponsor.username,
      invited_count: 0,
      friend_count: 1,
      plays: 2,
      best_score: 42,
    });
    expect(file(recruit)!.last_sign_in_at).toEqual(new Date("2026-05-01T10:00:00Z"));
    expect(file(recruit)!.last_played_at).not.toBeNull();
    expect(file(sponsor.id)).toMatchObject({
      invited_by_username: null,
      invited_count: 1,
      friend_count: 1,
      plays: 0,
      best_score: null,
      last_played_at: null,
    });
    expect(file(admin.id)).toMatchObject({ is_admin: true });
  });

  it("marks an email that has not been confirmed", async () => {
    const admin = await commissar();
    const pending = await db.signUp({ confirmed: false });

    const [row] = await db.as(admin.id, "select * from admin_citizens() where id = $1", [pending]);
    expect(row).toMatchObject({ email_confirmed: false, coins: 0 });
  });

  it("lists citizens by username", async () => {
    const admin = await commissar();
    const rows = await db.as<{ username: string }>(
      admin.id,
      "select username from admin_citizens()",
    );
    const names = rows.map((row) => row.username);
    expect(names).toEqual([...names].sort());
  });

  it("refuses a citizen who is not an admin", async () => {
    const me = await citizen();
    await expect(db.as(me.id, "select * from admin_citizens()")).rejects.toThrow(
      /Only the Commissariat/,
    );
  });

  it("refuses a visitor", async () => {
    await expect(db.as(null, "select * from admin_citizens()")).rejects.toThrow();
  });
});

describe("linking a play to the machine", () => {
  /** What the machine route does when someone presses play. */
  async function pressPlay() {
    const [session] = await db.admin<{ code: string; expires_at: Date }>(
      "select * from create_machine_session()",
    );
    return session;
  }

  async function session(code: string) {
    const [row] = await db.admin<{
      user_id: string | null;
      claimed_at: Date | null;
      expires_at: Date;
    }>("select user_id, claimed_at, expires_at from machine_sessions where code = $1", [code]);
    return row;
  }

  it("gives the machine a different, typeable code for each play", async () => {
    const first = await pressPlay();
    const second = await pressPlay();

    expect(first.code).toMatch(/^[A-HJ-NP-Z2-9]{6}$/);
    expect(second.code).not.toBe(first.code);
    expect(first.expires_at.getTime()).toBeGreaterThan(Date.now());
    expect((await session(first.code)).user_id).toBeNull();
  });

  it("links the code to the citizen who types it in, however they type it", async () => {
    const me = await citizen();
    const { code } = await pressPlay();

    await db.as(me.id, "select claim_machine_session($1)", [` ${code.toLowerCase()} `]);

    const linked = await session(code);
    expect(linked.user_id).toBe(me.id);
    expect(linked.claimed_at).not.toBeNull();
  });

  it("lets the same citizen enter their code twice", async () => {
    const me = await citizen();
    const { code } = await pressPlay();
    await db.as(me.id, "select claim_machine_session($1)", [code]);
    await db.as(me.id, "select claim_machine_session($1)", [code]);
    expect((await session(code)).user_id).toBe(me.id);
  });

  it("does not let a second citizen take over a claimed code", async () => {
    const me = await citizen();
    const other = await citizen();
    const { code } = await pressPlay();
    await db.as(me.id, "select claim_machine_session($1)", [code]);

    await expect(db.as(other.id, "select claim_machine_session($1)", [code])).rejects.toThrow(
      /already been claimed/,
    );
    expect((await session(code)).user_id).toBe(me.id);
  });

  it("refuses a code the machine never showed", async () => {
    const me = await citizen();
    await expect(db.as(me.id, "select claim_machine_session('NOPE99')")).rejects.toThrow(
      /unknown or has expired/,
    );
  });

  it("refuses a code that has run out of time", async () => {
    const me = await citizen();
    const { code } = await pressPlay();
    await db.admin("update machine_sessions set expires_at = now() - interval '1 second' where code = $1", [
      code,
    ]);

    await expect(db.as(me.id, "select claim_machine_session($1)", [code])).rejects.toThrow(
      /unknown or has expired/,
    );
    expect((await session(code)).user_id).toBeNull();
  });

  it("refuses a code that was already played", async () => {
    const me = await citizen();
    const { code } = await pressPlay();
    await db.admin("update machine_sessions set used_at = now() where code = $1", [code]);

    await expect(db.as(me.id, "select claim_machine_session($1)", [code])).rejects.toThrow(
      /unknown or has expired/,
    );
  });

  it("refuses a visitor", async () => {
    const { code } = await pressPlay();
    await expect(db.as(null, "select claim_machine_session($1)", [code])).rejects.toThrow();
    expect((await session(code)).user_id).toBeNull();
  });

  it("keeps codes out of citizens' reach", async () => {
    const me = await citizen();
    await pressPlay();

    await expect(db.as(me.id, "select * from machine_sessions")).rejects.toThrow(
      /permission denied/,
    );
    await expect(db.as(me.id, "select * from create_machine_session()")).rejects.toThrow(
      /permission denied/,
    );
  });

  it("clears out codes that expired more than a day ago", async () => {
    const stale = await pressPlay();
    const recent = await pressPlay();
    await db.admin("update machine_sessions set expires_at = now() - interval '2 days' where code = $1", [
      stale.code,
    ]);
    await db.admin("update machine_sessions set expires_at = now() - interval '1 hour' where code = $1", [
      recent.code,
    ]);

    await pressPlay();

    expect(await session(stale.code)).toBeUndefined();
    expect(await session(recent.code)).toBeDefined();
  });
});

describe("the online machine", () => {
  async function switchMachine(on: boolean) {
    await db.admin("update atzar_settings set online_enabled = $1 where id", [on]);
  }

  /** What the roll route does once it has rolled and scored a number. */
  async function play(userId: string, score = 123) {
    const [{ outcome }] = await db.admin<{ outcome: string }>(
      "select record_online_play($1, $2, $3) as outcome",
      [userId, score, JSON.stringify({ number: 4096 })],
    );
    return outcome;
  }

  async function plays(userId: string) {
    return db.admin<{ score: number; source: string; payload: unknown }>(
      "select score, source, payload from rng_sessions where user_id = $1 order by played_at",
      [userId],
    );
  }

  it("starts switched off, and only an admin can switch it", async () => {
    await switchMachine(false);
    const admin = await commissar();
    const me = await citizen();

    await expect(db.as(me.id, "select set_online_machine(true)")).rejects.toThrow(
      /Only the Commissariat/,
    );
    await expect(db.as(null, "select set_online_machine(true)")).rejects.toThrow();
    await expect(
      db.as(me.id, "update atzar_settings set online_enabled = true returning id"),
    ).resolves.toEqual([]);
    expect(await db.as(me.id, "select online_enabled from atzar_settings")).toEqual([
      { online_enabled: false },
    ]);

    await db.as(admin.id, "select set_online_machine(true)");
    const [settings] = await db.admin("select online_enabled, updated_by from atzar_settings");
    expect(settings).toEqual({ online_enabled: true, updated_by: admin.id });

    await db.as(admin.id, "select set_online_machine(false)");
    expect(await db.as(me.id, "select online_enabled from atzar_settings")).toEqual([
      { online_enabled: false },
    ]);
  });

  it("never holds more than one row of settings", async () => {
    await expect(db.admin("insert into atzar_settings (id) values (false)")).rejects.toThrow();
    await expect(db.admin("insert into atzar_settings default values")).rejects.toThrow();
  });

  it("records nothing and spends nothing while switched off", async () => {
    await switchMachine(false);
    const me = await citizen();

    expect(await play(me.id)).toBe("disabled");
    expect(await plays(me.id)).toEqual([]);
    expect(await db.admin("select * from daily_rolls where user_id = $1", [me.id])).toEqual([]);
  });

  it("spends the free roll first, then purchased rolls, then refuses", async () => {
    await switchMachine(true);
    const me = await citizen();
    await db.as(me.id, "select buy_roll()");

    expect(await play(me.id, 10)).toBe("free");
    expect(await play(me.id, 20)).toBe("paid");
    expect(await play(me.id, 30)).toBe("no_rolls");

    expect(await plays(me.id)).toEqual([
      { score: 10, source: "online", payload: { number: 4096 } },
      { score: 20, source: "online", payload: { number: 4096 } },
    ]);
    const [roll] = await db.admin("select free_roll_used from daily_rolls where user_id = $1", [
      me.id,
    ]);
    expect(roll).toEqual({ free_roll_used: true });
    expect((await db.profile(me.id)).extra_rolls).toBe(0);
  });

  it("keeps a bought roll after the day changes, unlike the free one", async () => {
    await switchMachine(true);
    const me = await citizen();
    await db.as(me.id, "select buy_roll()");

    // Yesterday has come and gone; nothing has happened yet today.
    await db.admin("update daily_rolls set roll_date = current_date - 1 where user_id = $1", [
      me.id,
    ]);

    expect(await play(me.id, 10)).toBe("free");
    expect(await play(me.id, 20)).toBe("paid");
    expect(await play(me.id, 30)).toBe("no_rolls");
    expect((await db.profile(me.id)).extra_rolls).toBe(0);
  });

  describe("several rolls at once", () => {
    async function playMany(userId: string, scores: number[]) {
      const [{ outcome }] = await db.admin<{ outcome: string[] }>(
        "select record_online_plays($1, $2::text::jsonb) as outcome",
        [userId, JSON.stringify(scores.map((score) => ({ score, payload: { number: score } })))],
      );
      return outcome;
    }

    it("spends and records all of them, the free roll first", async () => {
      await switchMachine(true);
      const me = await citizen();
      await db.as(me.id, "select buy_rolls(2)");

      expect(await playMany(me.id, [10, 20, 30])).toEqual(["free", "paid", "paid"]);
      const recorded = await plays(me.id);
      expect(recorded).toHaveLength(3);
      expect(recorded).toContainEqual({ score: 20, source: "online", payload: { number: 20 } });
      expect(await playMany(me.id, [40])).toEqual(["no_rolls"]);
    });

    it("spends and records none when there are too few rolls", async () => {
      await switchMachine(true);
      const me = await citizen();
      await db.as(me.id, "select buy_roll()");

      expect(await playMany(me.id, [10, 20, 30])).toEqual(["no_rolls"]);
      expect(await plays(me.id)).toEqual([]);
      expect(
        await db.admin("select free_roll_used from daily_rolls where user_id = $1", [me.id]),
      ).toEqual([{ free_roll_used: false }]);
      expect((await db.profile(me.id)).extra_rolls).toBe(1);
    });

    it("does nothing while switched off, and is not for citizens to call", async () => {
      await switchMachine(false);
      const me = await citizen();
      expect(await playMany(me.id, [10])).toEqual(["disabled"]);
      await expect(
        db.as(me.id, "select record_online_plays($1, '[]')", [me.id]),
      ).rejects.toThrow(/permission denied/);
    });
  });

  it("shares the daily roll with the physical machine", async () => {
    await switchMachine(true);
    const me = await citizen();
    await db.admin("insert into daily_rolls (user_id, free_roll_used) values ($1, true)", [me.id]);
    expect(await play(me.id)).toBe("no_rolls");
  });

  it("puts online plays on the leaderboard", async () => {
    await switchMachine(true);
    const me = await citizen("online_player");
    await play(me.id, 777);

    const [row] = await db.as(me.id, "select best_score from leaderboard where user_id = $1", [
      me.id,
    ]);
    expect(row).toEqual({ best_score: 777 });
  });

  it("cannot be called by citizens to record a score of their choosing", async () => {
    await switchMachine(true);
    const me = await citizen();
    await expect(
      db.as(me.id, "select record_online_play($1, 999999, '{}')", [me.id]),
    ).rejects.toThrow(/permission denied/);
    expect(await plays(me.id)).toEqual([]);
  });
});

describe("email login toggle", () => {
  it("starts on, and only an admin can switch it", async () => {
    const admin = await commissar();
    const me = await citizen();

    expect(await db.as(null, "select email_login_enabled from auth_settings")).toEqual([
      { email_login_enabled: true },
    ]);

    await expect(db.as(me.id, "select set_email_login(false)")).rejects.toThrow(
      /Only the Commissariat/,
    );
    await expect(db.as(null, "select set_email_login(false)")).rejects.toThrow();
    await expect(
      db.as(me.id, "update auth_settings set email_login_enabled = false returning id"),
    ).resolves.toEqual([]);

    await db.as(admin.id, "select set_email_login(false)");
    const [settings] = await db.admin(
      "select email_login_enabled, updated_by from auth_settings",
    );
    expect(settings).toEqual({ email_login_enabled: false, updated_by: admin.id });
    expect(await db.as(null, "select email_login_enabled from auth_settings")).toEqual([
      { email_login_enabled: false },
    ]);

    await db.as(admin.id, "select set_email_login(true)");
    expect(await db.as(null, "select email_login_enabled from auth_settings")).toEqual([
      { email_login_enabled: true },
    ]);
  });

  it("never holds more than one row of settings", async () => {
    await expect(db.admin("insert into auth_settings (id) values (false)")).rejects.toThrow();
    await expect(db.admin("insert into auth_settings default values")).rejects.toThrow();
  });
});

describe("accepting the privacy policy", () => {
  async function acceptedAt(userId: string) {
    const [row] = await db.admin<{ privacy_accepted_at: Date | null }>(
      "select privacy_accepted_at from profiles where id = $1",
      [userId],
    );
    return row.privacy_accepted_at;
  }

  it("has not happened yet for a new citizen", async () => {
    const me = await citizen();
    expect(await acceptedAt(me.id)).toBeNull();
  });

  it("is recorded for the citizen who accepts, and nobody else", async () => {
    const me = await citizen();
    const other = await citizen();

    await db.as(me.id, "select accept_privacy_policy()");

    expect(await acceptedAt(me.id)).toBeInstanceOf(Date);
    expect(await acceptedAt(other.id)).toBeNull();
  });

  it("keeps the first date when accepted again", async () => {
    const me = await citizen();
    await db.admin("update profiles set privacy_accepted_at = '2026-01-01T00:00:00Z' where id = $1", [
      me.id,
    ]);

    await db.as(me.id, "select accept_privacy_policy()");

    expect(await acceptedAt(me.id)).toEqual(new Date("2026-01-01T00:00:00Z"));
  });

  it("refuses a visitor", async () => {
    await expect(db.as(null, "select accept_privacy_policy()")).rejects.toThrow();
  });

  it("was granted in advance to everyone who already had an account", async () => {
    // The migration's own statement, run again over citizens who signed up
    // "before" it.
    const veteran = await citizen("veteran");
    expect(await acceptedAt(veteran.id)).toBeNull();

    const migration = readFileSync(
      join(process.cwd(), "supabase/migrations/0009_privacy_acceptance.sql"),
      "utf8",
    );
    const backfill = migration.match(/update public\.profiles[^;]+;/)?.[0];
    expect(backfill).toBeDefined();
    await db.admin(backfill!);

    expect(await acceptedAt(veteran.id)).toBeInstanceOf(Date);
  });
});

describe("who can see what", () => {
  it("lets citizens look each other up, but shows visitors nothing", async () => {
    const me = await citizen();
    const other = await citizen();

    expect(
      await db.as(me.id, "select username from profiles where id = $1", [other.id]),
    ).toEqual([{ username: other.username }]);
    expect(await db.as(null, "select username from profiles")).toEqual([]);
  });

  it("shows a citizen only their own coin ledger", async () => {
    const me = await citizen();
    const other = await citizen();

    const mine = await db.as<{ user_id: string }>(me.id, "select user_id from coin_transactions");
    expect(mine.map((row) => row.user_id)).toEqual([me.id]);
    expect(
      await db.as(me.id, "select 1 from coin_transactions where user_id = $1", [other.id]),
    ).toEqual([]);
  });

  it("shows an admin every ledger", async () => {
    const admin = await citizen("commissar");
    const other = await citizen();
    await db.admin("update profiles set is_admin = true where id = $1", [admin.id]);

    expect(
      await db.as(admin.id, "select amount from coin_transactions where user_id = $1", [other.id]),
    ).toEqual([{ amount: 50 }]);
  });

  it.each([
    [
      "write themself a ledger entry",
      "insert into coin_transactions (user_id, amount, reason) values ($1, 1000, 'admin_grant')",
    ],
    ["record a play for themself", "insert into rng_sessions (user_id, score) values ($1, 9999)"],
  ])("does not let a citizen %s", async (_what, sql) => {
    const { id } = await citizen();
    await expect(db.as(id, sql, [id])).rejects.toThrow(/row-level security/);
  });

  it("does not let a citizen grant themself rolls", async () => {
    const { id } = await citizen();
    await expect(
      db.as(id, "update profiles set extra_rolls = 99 where id = $1 returning id", [id]),
    ).rejects.toThrow(/Only the Party/);
    expect((await db.profile(id)).extra_rolls).toBe(0);
  });

  it("does not let a citizen edit their rolls or delete ledger entries", async () => {
    const { id } = await citizen();
    await db.as(id, "select buy_roll()");

    expect(
      await db.as(id, "update daily_rolls set free_roll_used = true where user_id = $1 returning id", [
        id,
      ]),
    ).toEqual([]);
    expect(
      await db.as(id, "delete from coin_transactions where user_id = $1 returning id", [id]),
    ).toEqual([]);
    expect((await db.profile(id)).coins).toBe(30);
  });
});

describe("friendships", () => {
  const request = (from: string, to: string, as = from) =>
    db.as<{ id: string }>(
      as,
      "insert into friendships (user_id, friend_id) values ($1, $2) returning id",
      [from, to],
    );
  const accept = (requestId: string, as: string) =>
    db.as(as, "update friendships set status = 'accepted' where id = $1 returning status", [
      requestId,
    ]);
  const play = (userId: string, score: number) =>
    db.admin("insert into rng_sessions (user_id, score) values ($1, $2)", [userId, score]);
  const scoresSeenBy = async (viewer: string, player: string) =>
    (
      await db.as<{ score: number }>(
        viewer,
        "select score from rng_sessions where user_id = $1 order by score",
        [player],
      )
    ).map((row) => row.score);

  it("starts as a pending request that only the recipient can accept", async () => {
    const a = await citizen();
    const b = await citizen();
    const [{ id }] = await request(a.id, b.id);

    expect(await accept(id, a.id)).toEqual([]);
    expect(await accept(id, b.id)).toEqual([{ status: "accepted" }]);
  });

  it("cannot be sent in someone else's name", async () => {
    const a = await citizen();
    const b = await citizen();
    const c = await citizen();
    await expect(request(b.id, c.id, a.id)).rejects.toThrow(/row-level security/);
  });

  it("cannot be sent to oneself or twice to the same citizen", async () => {
    const a = await citizen();
    const b = await citizen();
    await expect(request(a.id, a.id)).rejects.toThrow();
    await request(a.id, b.id);
    await expect(request(a.id, b.id)).rejects.toMatchObject({ code: "23505" });
  });

  it("is invisible to citizens who are not part of it", async () => {
    const a = await citizen();
    const b = await citizen();
    const outsider = await citizen();
    await request(a.id, b.id);

    expect(await db.as(outsider.id, "select 1 from friendships")).toEqual([]);
    expect(await db.as(b.id, "select 1 from friendships")).toHaveLength(1);
  });

  it("can be withdrawn by either side but not by an outsider", async () => {
    const a = await citizen();
    const b = await citizen();
    const outsider = await citizen();
    const [{ id }] = await request(a.id, b.id);
    const remove = (as: string) =>
      db.as(as, "delete from friendships where id = $1 returning id", [id]);

    expect(await remove(outsider.id)).toEqual([]);
    expect(await remove(b.id)).toEqual([{ id }]);
  });

  it("shares play history only once the request is accepted", async () => {
    const a = await citizen();
    const b = await citizen();
    const outsider = await citizen();
    await play(a.id, 12);
    await play(a.id, 40);

    expect(await scoresSeenBy(a.id, a.id)).toEqual([12, 40]);
    expect(await scoresSeenBy(b.id, a.id)).toEqual([]);

    const [{ id }] = await request(a.id, b.id);
    expect(await scoresSeenBy(b.id, a.id)).toEqual([]);

    await accept(id, b.id);
    expect(await scoresSeenBy(b.id, a.id)).toEqual([12, 40]);
    expect(await scoresSeenBy(outsider.id, a.id)).toEqual([]);
  });
});

describe("leaderboard", () => {
  it("lists each player's best score and number of plays, without coin balances", async () => {
    const player = await citizen("champion");
    const idle = await citizen("spectator");
    await db.admin(
      "insert into rng_sessions (user_id, score) values ($1, 30), ($1, 95), ($1, 60)",
      [player.id],
    );

    const rows = await db.as(idle.id, "select * from leaderboard where user_id = any($1)", [
      [player.id, idle.id],
    ]);

    // Citizens who never played are not listed.
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      user_id: player.id,
      username: player.username,
      best_score: 95,
    });
    expect(Number(rows[0].plays)).toBe(3);
    expect(Object.keys(rows[0])).not.toContain("coins");
    expect(Object.keys(rows[0])).not.toContain("machine_code");
  });

  it("runs with the caller's privileges, not its creator's", async () => {
    const [view] = await db.admin<{ reloptions: string[] | null }>(
      "select reloptions from pg_class where oid = 'public.leaderboard'::regclass",
    );
    expect(view.reloptions).toContain("security_invoker=true");
  });

  it("shows visitors nothing", async () => {
    const player = await citizen("champion");
    await db.admin("insert into rng_sessions (user_id, score) values ($1, 80)", [player.id]);

    await expect(db.as(null, "select * from leaderboard")).rejects.toThrow(/permission denied/);
    await expect(db.as(null, "select * from leaderboard_rows()")).rejects.toThrow(
      /permission denied/,
    );
  });

  it("does not open up the play history behind it", async () => {
    const player = await citizen("champion");
    const stranger = await citizen("stranger");
    await db.admin("insert into rng_sessions (user_id, score) values ($1, 80)", [player.id]);

    expect(
      await db.as(stranger.id, "select * from rng_sessions where user_id = $1", [player.id]),
    ).toEqual([]);
  });
});

describe("the rolls an admin sees", () => {
  it("are everyone's", async () => {
    const admin = await commissar();
    const player = await citizen("roller");
    await db.admin("insert into rng_sessions (user_id, score) values ($1, 80)", [player.id]);

    expect(
      await db.as(admin.id, "select score from rng_sessions where user_id = $1", [player.id]),
    ).toEqual([{ score: 80 }]);
  });

  it("cannot be changed by them", async () => {
    const admin = await commissar();
    const player = await citizen("roller");
    await db.admin("insert into rng_sessions (user_id, score) values ($1, 80)", [player.id]);

    await db.as(admin.id, "update rng_sessions set score = 1 where user_id = $1", [player.id]);
    await db.as(admin.id, "delete from rng_sessions where user_id = $1", [player.id]);

    expect(await db.admin("select score from rng_sessions where user_id = $1", [player.id])).toEqual(
      [{ score: 80 }],
    );
  });
});

describe("news, and the weekly bulletin", () => {
  async function post(userId: string, title = "Harvest exceeds plan", body = "Again.") {
    const [{ id }] = await db.as<{ id: string }>(userId, "select post_bulletin($1, $2) as id", [
      title,
      body,
    ]);
    return id;
  }

  async function issue(id: string) {
    const [row] = await db.admin<{ title: string; body: string; author_username: string }>(
      "select title, body, author_username from bulletins where id = $1",
      [id],
    );
    return row;
  }

  it("can be posted by an admin and read by anyone, visitors included", async () => {
    const admin = await commissar();
    const id = await post(admin.id, "  Week 1  ", "  News.  ");

    expect(await issue(id)).toEqual({
      title: "Week 1",
      body: "News.",
      author_username: admin.username,
    });
    const [visible] = await db.as<{ title: string; week_of: string }>(
      null,
      "select title, week_of::text from bulletins where id = $1",
      [id],
    );
    expect(visible.title).toBe("Week 1");
    // Filed under the Monday of the week it was posted in.
    expect(new Date(`${visible.week_of}T00:00:00Z`).getUTCDay()).toBe(1);
  });

  it("cannot be posted by a citizen until an admin makes them an editor", async () => {
    const admin = await commissar();
    const me = await citizen("reporter");

    await expect(post(me.id)).rejects.toThrow(/Only news writers/);
    await expect(db.as(null, "select post_bulletin('a', 'b')")).rejects.toThrow();
    await expect(
      db.as(
        me.id,
        "insert into bulletins (title, body, author_username) values ('a', 'b', 'c') returning id",
      ),
    ).rejects.toThrow();

    await db.as(admin.id, "select set_bulletin_editor($1, true)", [me.id]);
    expect(await db.as(me.id, "select can_post_bulletin($1) as ok", [me.id])).toEqual([
      { ok: true },
    ]);
    const id = await post(me.id);
    expect((await issue(id)).author_username).toBe(me.username);

    await db.as(admin.id, "select set_bulletin_editor($1, false)", [me.id]);
    await expect(post(me.id)).rejects.toThrow(/Only news writers/);
  });

  it("has editors appointed only by admins", async () => {
    const me = await citizen("reporter");
    await expect(
      db.as(me.id, "select set_bulletin_editor($1, true)", [me.id]),
    ).rejects.toThrow(/Only the Commissariat/);
    await expect(
      db.as(me.id, "insert into bulletin_editors (user_id) values ($1) returning user_id", [me.id]),
    ).rejects.toThrow();
    expect(await db.admin("select * from bulletin_editors where user_id = $1", [me.id])).toEqual(
      [],
    );
  });

  it("lets editors change only their own issues, and admins change any", async () => {
    const admin = await commissar();
    const author = await citizen("reporter");
    const other = await citizen("reporter");
    await db.as(admin.id, "select set_bulletin_editor($1, true)", [author.id]);
    await db.as(admin.id, "select set_bulletin_editor($1, true)", [other.id]);
    const id = await post(author.id);

    await expect(
      db.as(other.id, "select update_bulletin($1, 'x', 'y')", [id]),
    ).rejects.toThrow(/Only its author/);
    await expect(db.as(other.id, "select delete_bulletin($1)", [id])).rejects.toThrow(
      /Only its author/,
    );

    await db.as(author.id, "select update_bulletin($1, 'Fixed', 'Typo gone')", [id]);
    expect(await issue(id)).toMatchObject({ title: "Fixed", body: "Typo gone" });

    await db.as(admin.id, "select update_bulletin($1, 'Censored', 'Nothing happened')", [id]);
    expect(await issue(id)).toMatchObject({ title: "Censored" });

    // An editor who loses the role can no longer touch their old issues.
    await db.as(admin.id, "select set_bulletin_editor($1, false)", [author.id]);
    await expect(db.as(author.id, "select delete_bulletin($1)", [id])).rejects.toThrow(
      /Only its author/,
    );

    await db.as(admin.id, "select delete_bulletin($1)", [id]);
    expect(await issue(id)).toBeUndefined();
  });

  it("files a post under the weekly bulletin unless it says otherwise", async () => {
    const admin = await commissar();
    const issueId = await post(admin.id);
    const [{ id: updateId }] = await db.as<{ id: string }>(
      admin.id,
      "select post_bulletin('New admin console', 'Tabs!', 'update') as id",
    );
    const kinds = await db.as<{ id: string; kind: string }>(
      null,
      "select id, kind from bulletins where id = any($1)",
      [[issueId, updateId]],
    );
    expect(Object.fromEntries(kinds.map((r) => [r.id, r.kind]))).toEqual({
      [issueId]: "bulletin",
      [updateId]: "update",
    });

    // Editing keeps the kind unless a new one is given.
    await db.as(admin.id, "select update_bulletin($1, 'Console', 'Tabs.')", [updateId]);
    await db.as(admin.id, "select update_bulletin($1, 'Party', 'Friday.', 'announcement')", [issueId]);
    expect(
      await db.admin("select kind from bulletins where id = any($1) order by title", [[updateId, issueId]]),
    ).toEqual([{ kind: "update" }, { kind: "announcement" }]);

    await expect(db.as(admin.id, "select post_bulletin('a', 'b', 'gossip')")).rejects.toThrow(/known kind/);
  });

  it("needs a headline and a body", async () => {
    const admin = await commissar();
    await expect(post(admin.id, "   ", "body")).rejects.toThrow(/needs a title/);
    await expect(post(admin.id, "title", "")).rejects.toThrow(/needs a title/);
    await expect(post(admin.id, "x".repeat(121), "body")).rejects.toThrow(/needs a title/);
  });

  it("keeps an issue and its byline when the author is deleted", async () => {
    const admin = await commissar();
    const author = await citizen("reporter");
    await db.as(admin.id, "select set_bulletin_editor($1, true)", [author.id]);
    const id = await post(author.id);

    await db.as(admin.id, "select delete_citizen($1)", [author.id]);
    expect((await issue(id)).author_username).toBe(author.username);
    expect(
      await db.admin("select * from bulletin_editors where user_id = $1", [author.id]),
    ).toEqual([]);
  });
});

describe("sticker spots", () => {
  const BUCKET = "sticker-photos";

  /** Uploads a photo the way the Storage API does, as the citizen. */
  async function upload(userId: string, name = `${userId}/${crypto.randomUUID()}.webp`, size = 200_000) {
    await db.as(
      userId,
      `insert into storage.objects (bucket_id, name, owner_id, metadata)
       values ($1, $2, $3, $4) returning id`,
      [BUCKET, name, userId, JSON.stringify({ size, mimetype: "image/webp" })],
    );
    return name;
  }

  async function report(userId: string, photo: string, stickers: number | null = 1) {
    const [{ id }] = await db.as<{ id: string }>(
      userId,
      "select post_sticker_spot($1, 41.3846, 2.1163, 12, $2) as id",
      [photo, stickers],
    );
    return id;
  }

  async function objectExists(name: string) {
    const rows = await db.admin("select 1 from storage.objects where name = $1", [name]);
    return rows.length > 0;
  }

  it("has a public bucket that only takes small WebP and JPEG files", async () => {
    expect(
      await db.admin(
        "select public, file_size_limit::int as file_size_limit, allowed_mime_types from storage.buckets where id = $1",
        [BUCKET],
      ),
    ).toEqual([
      { public: true, file_size_limit: 1048576, allowed_mime_types: ["image/webp", "image/jpeg"] },
    ]);
  });

  it("lets a citizen upload a photo and report a spot, seen by other citizens only", async () => {
    const me = await citizen("sticker");
    const other = await citizen("sticker");
    const photo = await upload(me.id);
    const id = await report(me.id, photo, 3);

    const [spot] = await db.as<Record<string, unknown>>(
      other.id,
      "select user_id, author_username, photo_path, latitude, sticker_count from sticker_spots where id = $1",
      [id],
    );
    expect(spot).toEqual({
      user_id: me.id,
      author_username: me.username,
      photo_path: photo,
      latitude: 41.3846,
      sticker_count: 3,
    });
    expect(await db.as(null, "select * from sticker_spots where id = $1", [id])).toEqual([]);
  });

  it("awards a sticker for putting a sticker up, once", async () => {
    const me = await citizen("sticker");
    await report(me.id, await upload(me.id));
    expect(await db.admin("select sticker from citizen_stickers where user_id = $1", [me.id])).toEqual([
      { sticker: "territory-sticker" },
    ]);
    await report(me.id, await upload(me.id));
    expect(await db.admin("select sticker from citizen_stickers where user_id = $1", [me.id])).toEqual([
      { sticker: "territory-sticker" },
    ]);
  });

  it("counts one sticker when no number is given", async () => {
    const me = await citizen("sticker");
    const id = await report(me.id, await upload(me.id), null);
    expect(
      await db.admin("select sticker_count from sticker_spots where id = $1", [id]),
    ).toEqual([{ sticker_count: 1 }]);
  });

  it("only takes uploads into the citizen's own folder", async () => {
    const me = await citizen("sticker");
    const other = await citizen("sticker");
    await expect(upload(me.id, `${other.id}/forged.webp`)).rejects.toThrow(/row-level security/);
    await expect(upload(me.id, "loose.webp")).rejects.toThrow(/row-level security/);
    await expect(
      db.as(null, "insert into storage.objects (bucket_id, name) values ($1, 'x/y.webp') returning id", [
        BUCKET,
      ]),
    ).rejects.toThrow();
  });

  it("refuses a spot without its own uploaded photo, a bad location or a bad count", async () => {
    const me = await citizen("sticker");
    const other = await citizen("sticker");
    const theirs = await upload(other.id);

    await expect(report(me.id, `${me.id}/never-uploaded.webp`)).rejects.toThrow(/Upload the photo/);
    await expect(report(me.id, theirs)).rejects.toThrow(/Upload the photo/);
    await expect(db.as(null, "select post_sticker_spot('a/b.webp', 0, 0)")).rejects.toThrow();

    const photo = await upload(me.id);
    await expect(report(me.id, photo, 0)).rejects.toThrow(/between 1 and 500/);
    await expect(report(me.id, photo, 501)).rejects.toThrow(/between 1 and 500/);
    await expect(
      db.as(me.id, "select post_sticker_spot($1, 91, 0)", [photo]),
    ).rejects.toThrow(/valid location/);

    await report(me.id, photo);
    await expect(report(me.id, photo)).rejects.toThrow(/already on the map/);
    await expect(
      db.as(
        me.id,
        `insert into sticker_spots (author_username, photo_path, latitude, longitude)
         values ('x', 'y', 0, 0) returning id`,
      ),
    ).rejects.toThrow();
  });

  it("lets a citizen take back an unused photo of their own, but not one on the map", async () => {
    const me = await citizen("sticker");
    const other = await citizen("sticker");
    const unused = await upload(me.id);
    const used = await upload(me.id);
    await report(me.id, used);

    await db.as(other.id, "delete from storage.objects where name = $1", [unused]);
    expect(await objectExists(unused)).toBe(true);

    await db.as(me.id, "delete from storage.objects where name = $1", [used]);
    expect(await objectExists(used)).toBe(true);

    await db.as(me.id, "delete from storage.objects where name = $1", [unused]);
    expect(await objectExists(unused)).toBe(false);
  });

  it("is deleted only by admins, who then delete the photo", async () => {
    const admin = await commissar();
    const me = await citizen("sticker");
    const photo = await upload(me.id);
    const id = await report(me.id, photo);

    await expect(db.as(me.id, "select delete_sticker_spot($1)", [id])).rejects.toThrow(
      /Only the Commissariat/,
    );
    await expect(
      db.as(me.id, "delete from sticker_spots where id = $1 returning id", [id]),
    ).resolves.toEqual([]);

    expect(await db.as(admin.id, "select delete_sticker_spot($1) as path", [id])).toEqual([
      { path: photo },
    ]);
    expect(await db.admin("select * from sticker_spots where id = $1", [id])).toEqual([]);
    await expect(db.as(admin.id, "select delete_sticker_spot($1)", [id])).rejects.toThrow(
      /Unknown sticker spot/,
    );

    await db.as(admin.id, "delete from storage.objects where name = $1", [photo]);
    expect(await objectExists(photo)).toBe(false);
  });

  it("tells admins how much storage the photos use, and which are unused", async () => {
    const admin = await commissar();
    const me = await citizen("sticker");
    const [before] = await db.as<{ photos: number; bytes: string }>(
      admin.id,
      "select * from sticker_storage_usage()",
    );

    await report(me.id, await upload(me.id, undefined, 300_000));
    const stale = await upload(me.id, undefined, 50_000);
    const fresh = await upload(me.id, undefined, 20_000);
    await db.admin(
      "update storage.objects set created_at = now() - interval '2 hours' where name = $1",
      [stale],
    );

    const [after] = await db.as<{ photos: number; bytes: string; unused_photos: number; unused_bytes: string }>(
      admin.id,
      "select * from sticker_storage_usage()",
    );
    expect(after.photos - before.photos).toBe(3);
    expect(Number(after.bytes) - Number(before.bytes)).toBe(370_000);

    const unused = await db.as<{ name: string }>(
      admin.id,
      "select unused_sticker_photos() as name",
    );
    const names = unused.map((row) => row.name);
    expect(names).toContain(stale);
    // Too recent: its spot may still be on its way.
    expect(names).not.toContain(fresh);

    await expect(db.as(me.id, "select * from sticker_storage_usage()")).rejects.toThrow(
      /Only the Commissariat/,
    );
    await expect(db.as(me.id, "select unused_sticker_photos()")).rejects.toThrow(
      /Only the Commissariat/,
    );
  });

  it("stays on the map when its author is deleted", async () => {
    const admin = await commissar();
    const me = await citizen("sticker");
    const id = await report(me.id, await upload(me.id));

    await db.as(admin.id, "select delete_citizen($1)", [me.id]);
    expect(
      await db.admin("select user_id, author_username from sticker_spots where id = $1", [id]),
    ).toEqual([{ user_id: null, author_username: me.username }]);
  });
});

describe("streaks and daily game rewards", () => {
  const TODAY = "(now() at time zone 'Europe/Madrid')::date";

  async function activeDaysAgo(userId: string, ...ago: number[]) {
    for (const n of ago) {
      await db.admin(`insert into activity_days (user_id, day) values ($1, ${TODAY} - $2::int)`, [userId, n]);
    }
  }

  async function days(userId: string) {
    const rows = await db.admin<{ ago: number }>(
      `select ${TODAY} - day as ago from activity_days where user_id = $1 order by day desc`,
      [userId],
    );
    return rows.map((r) => r.ago);
  }

  /** What the games route does when a citizen makes the day's first move. */
  async function startGame(userId: string, game: string, status = "playing", locale = "en") {
    await db.admin(
      `insert into game_sessions (user_id, game, day, locale, moves, move_count, status)
       values ($1, $2, ${TODAY}, $4, '[]', 0, $3)`,
      [userId, game, status, locale],
    );
  }

  async function finishGame(userId: string, game: string, status: "won" | "lost", locale = "en") {
    await db.admin(
      `update game_sessions set status = $3
       where user_id = $1 and game = $2 and day = ${TODAY} and locale = $4`,
      [userId, game, status, locale],
    );
  }

  it("counts the daily ration as a day of activity, once", async () => {
    const { id } = await citizen();
    await db.as(id, "select claim_daily_bonus()");
    expect(await days(id)).toEqual([0]);
  });

  it("counts a daily game and an ATZAR roll as activity", async () => {
    const a = await citizen();
    await startGame(a.id, "quota");
    expect(await days(a.id)).toEqual([0]);

    const b = await citizen();
    await db.admin("insert into rng_sessions (user_id, score) values ($1, 1)", [b.id]);
    expect(await days(b.id)).toEqual([0]);
  });

  it("pays a milestone when today's activity reaches it, and only once that day", async () => {
    const { id } = await citizen();
    await activeDaysAgo(id, 1, 2, 3, 4, 5, 6);
    await db.as(id, "select claim_daily_bonus()");
    await startGame(id, "interrogation");

    expect(await db.ledger(id)).toEqual([
      [32, "daily_bonus"],
      [50, "signup_bonus"],
      [50, "streak_bonus"],
    ]);
    expect(
      await db.admin("select note from coin_transactions where user_id = $1 and reason = 'streak_bonus'", [id]),
    ).toEqual([{ note: "7 days" }]);
  });

  it("starts the streak again after a day without activity", async () => {
    const { id } = await citizen();
    // Two days ago and three: yesterday was missed, so today is day one.
    await activeDaysAgo(id, 2, 3, 4, 5, 6, 7);
    await db.as(id, "select claim_daily_bonus()");
    expect(await db.ledger(id)).toEqual([
      [20, "daily_bonus"],
      [50, "signup_bonus"],
    ]);
  });

  it("pays for a finished daily game, more for a win, once per game a day", async () => {
    const { id } = await citizen();
    await startGame(id, "newspeak", "playing", "en");
    await finishGame(id, "newspeak", "won", "en");
    // The same day's word in another language pays nothing more.
    await startGame(id, "newspeak", "lost", "ca");
    await startGame(id, "quota");
    await finishGame(id, "quota", "lost");

    expect(await db.ledger(id)).toEqual([
      [10, "game_reward"],
      [30, "game_reward"],
      [50, "signup_bonus"],
    ]);
    expect((await db.profile(id)).coins).toBe(90);
  });

  it("lets citizens read only their own activity, and nobody call the payers", async () => {
    const me = await citizen();
    const other = await citizen();
    await activeDaysAgo(other.id, 0);
    expect(await db.as(me.id, "select * from activity_days")).toEqual([]);
    expect((await db.as(null, "select days, coins from streak_milestones order by days"))[0]).toEqual({
      days: 3,
      coins: 20,
    });
    await expect(db.as(me.id, "select record_activity($1)", [me.id])).rejects.toThrow();
    await expect(
      db.as(me.id, `select reward_daily_game($1, 'quota', ${TODAY}, true)`, [me.id]),
    ).rejects.toThrow();
  });
});

describe("best_rolls", () => {
  type Best = { username: string; score: number; roll: number | null };

  async function best(as: string | null, period: string, usernames: string[]) {
    const rows = await db.as<Best>(as, "select username, score, roll from best_rolls($1, 50)", [period]);
    return rows.filter((r) => usernames.includes(r.username)).map((r) => [r.username, r.score, r.roll]);
  }

  async function roll(userId: string, score: number | null, number: number | null, daysAgo = 0) {
    await db.admin(
      `insert into rng_sessions (user_id, score, payload, played_at)
       values ($1, $2, $3, now() - make_interval(days => $4))`,
      [userId, score, number === null ? null : JSON.stringify({ number }), daysAgo],
    );
  }

  it("lists each citizen once, with their best roll of the period, best first", async () => {
    // High scores, so these rows make the first 50 whatever other tests rolled.
    const a = await citizen("roller");
    const b = await citizen("roller");
    await roll(a.id, 900_001, 111_111);
    await roll(a.id, 900_005, 222_222);
    await roll(b.id, 900_003, 333_333);
    await roll(b.id, 900_009, 444_444, 400);
    await roll(b.id, null, 555_555);
    const names = [a.username, b.username];

    expect(await best(a.id, "day", names)).toEqual([
      [a.username, 900_005, 222_222],
      [b.username, 900_003, 333_333],
    ]);
    expect(await best(a.id, "all", names)).toEqual([
      [b.username, 900_009, 444_444],
      [a.username, 900_005, 222_222],
    ]);
  });

  it("leaves out rolls from before this week", async () => {
    const a = await citizen("roller");
    await roll(a.id, 900_100, 1, 8);
    expect(await best(a.id, "week", [a.username])).toEqual([]);
    expect(await best(a.id, "all", [a.username])).toEqual([[a.username, 900_100, 1]]);
  });

  it("shows visitors nothing", async () => {
    await expect(db.as(null, "select * from best_rolls('all')")).rejects.toThrow(/permission denied/);
  });
});

describe("stickers", () => {
  const TODAY = "(now() at time zone 'Europe/Madrid')::date";

  async function album(userId: string) {
    const rows = await db.admin<{ sticker: string; source: string }>(
      "select sticker, source from citizen_stickers where user_id = $1 order by sticker",
      [userId],
    );
    return rows.map((r) => [r.sticker, r.source]);
  }

  it("has the same stickers and prices as the site's catalogue", async () => {
    const { STICKERS } = await import("@/lib/cosmetics/catalog");
    const rows = await db.as<{ id: string; price: number | null }>(null, "select id, price from stickers order by id");
    expect(rows).toEqual(
      STICKERS.map((s) => ({ id: s.id, price: s.price ?? null })).sort((a, b) => (a.id < b.id ? -1 : 1)),
    );
  });

  it("sells a shop sticker once, for its price, through the ledger", async () => {
    const { id } = await citizen();
    await db.admin("update profiles set coins = 200 where id = $1", [id]);

    expect(await db.as(id, "select buy_sticker('pi') as paid")).toEqual([{ paid: 80 }]);
    expect((await db.profile(id)).coins).toBe(120);
    expect(await album(id)).toEqual([["pi", "shop"]]);
    expect(await db.ledger(id)).toEqual([
      [-80, "sticker_purchase"],
      [50, "signup_bonus"],
    ]);

    await expect(db.as(id, "select buy_sticker('pi')")).rejects.toThrow(/already_owned/);
    // 120 coins left: the 150-coin sticker is out of reach.
    await expect(db.as(id, "select buy_sticker('prometo')")).rejects.toThrow(/insufficient_coins/);
    await expect(db.as(id, "select buy_sticker('op-add')")).rejects.toThrow(/not_for_sale/);
    await expect(db.as(id, "select buy_sticker('nonsense')")).rejects.toThrow(/not_for_sale/);
    expect((await db.profile(id)).coins).toBe(120);
    expect(await album(id)).toEqual([["pi", "shop"]]);
  });

  it("lets citizens read only their own album, and write none of it", async () => {
    const me = await citizen();
    const other = await citizen();
    await db.admin("select award_stickers($1, array['op-add'])", [other.id]);
    expect(await db.as(me.id, "select * from citizen_stickers")).toEqual([]);
    await expect(
      db.as(me.id, "insert into citizen_stickers (user_id, sticker, source) values ($1, 'euler', 'earned')", [me.id]),
    ).rejects.toThrow();
    await expect(db.as(me.id, "select award_stickers($1, array['op-add'])", [me.id])).rejects.toThrow();
    await expect(db.as(null, "select buy_sticker('pi')")).rejects.toThrow();
  });

  it("awards earned stickers once, and never gives the shop's away", async () => {
    const { id } = await citizen();
    const first = await db.admin<{ award_stickers: string }>(
      "select award_stickers($1, array['op-add', 'op-mul', 'pi'])",
      [id],
    );
    expect(first.map((r) => r.award_stickers).sort()).toEqual(["op-add", "op-mul"]);
    const again = await db.admin("select award_stickers($1, array['op-add'])", [id]);
    expect(again).toEqual([]);
    expect(await album(id)).toEqual([
      ["op-add", "earned"],
      ["op-mul", "earned"],
    ]);
  });

  it("awards a sticker for a 7-day streak and for a first ATZAR roll", async () => {
    const { id } = await citizen();
    for (const n of [1, 2, 3, 4, 5, 6]) {
      await db.admin(`insert into activity_days (user_id, day) values ($1, ${TODAY} - $2::int)`, [id, n]);
    }
    await db.admin("insert into rng_sessions (user_id, score) values ($1, 1), ($1, 2)", [id]);
    expect(await album(id)).toEqual([
      ["atzar-first", "earned"],
      ["streak-7", "earned"],
    ]);
  });

  it("awards the polyglot sticker for solving the day's Newspeak in all three languages", async () => {
    const { id } = await citizen();
    for (const locale of ["ca", "es"]) {
      await db.admin(
        `insert into game_sessions (user_id, game, day, locale, status) values ($1, 'newspeak', ${TODAY}, $2, 'won')`,
        [id, locale],
      );
    }
    expect(await album(id)).toEqual([]);
    await db.admin(
      `insert into game_sessions (user_id, game, day, locale, status) values ($1, 'newspeak', ${TODAY}, 'en', 'playing')`,
      [id],
    );
    await db.admin(
      `update game_sessions set status = 'won' where user_id = $1 and game = 'newspeak' and locale = 'en'`,
      [id],
    );
    expect(await album(id)).toEqual([["newspeak-polyglot", "earned"]]);
  });
});

describe("lootboxes and hats", () => {
  type Opened = { hat: string; rarity: string; duplicate: boolean; refund: number };

  async function open(userId: string) {
    const [row] = await db.as<Opened>(userId, "select * from open_lootbox()");
    return row;
  }

  async function hats(userId: string) {
    return db.admin<{ hat: string; copies: number; equipped: boolean }>(
      "select hat, copies, equipped from citizen_hats where user_id = $1 order by hat",
      [userId],
    );
  }

  it("has the same hats, rarities, odds and refunds as the site's catalogue", async () => {
    const { HATS, RARITIES } = await import("@/lib/cosmetics/hats");
    const rows = await db.as<{ id: string; rarity: string }>(null, "select id, rarity from hats order by id");
    expect(rows).toEqual(
      HATS.map((h) => ({ id: h.id, rarity: h.rarity })).sort((a, b) => (a.id < b.id ? -1 : 1)),
    );
    const rarities = await db.as<{ rarity: string; weight: number; dupe_coins: number }>(
      null,
      "select rarity, weight, dupe_coins from hat_rarities order by weight desc",
    );
    expect(rarities).toEqual(
      Object.entries(RARITIES).map(([rarity, r]) => ({ rarity, weight: r.weight, dupe_coins: r.dupeCoins })),
    );
  });

  it("charges 100 coins for a lootbox, gives a hat, and pays for duplicates by rarity", async () => {
    const { id } = await citizen();
    await db.admin("update profiles set coins = 5000 where id = $1", [id]);
    const [{ refunds }] = await db.admin<{ refunds: Record<string, number> }>(
      "select jsonb_object_agg(rarity, dupe_coins) as refunds from hat_rarities",
    );
    const [{ ofRarity }] = await db.admin<{ ofRarity: Record<string, string> }>(
      `select jsonb_object_agg(id, rarity) as "ofRarity" from hats`,
    );

    const finishesFound = async () =>
      (await db.admin<{ n: number }>("select count(*)::int as n from citizen_hat_finishes where user_id = $1", [id]))[0].n;

    const seen = new Set<string>();
    let expected = 5000;
    let duplicates = 0;
    for (let i = 0; i < 40; i++) {
      const before = await finishesFound();
      const box = await open(id);
      // Now and then a hat comes with a finish (0032): a new one is never a duplicate.
      const newFinish = (await finishesFound()) > before;
      expect(box.rarity).toBe(ofRarity[box.hat]);
      expect(box.duplicate).toBe(seen.has(box.hat) && !newFinish);
      if (box.duplicate) {
        // A repeated finish pays the duplicate coins times its multiplier.
        expect([1, 3, 5, 10].map((m) => m * refunds[box.rarity])).toContain(box.refund);
        duplicates += 1;
      } else {
        expect(box.refund).toBe(0);
      }
      seen.add(box.hat);
      expected += box.refund - 100;
    }

    expect((await db.profile(id)).coins).toBe(expected);
    const owned = await hats(id);
    expect(owned.map((h) => h.hat).sort()).toEqual([...seen].sort());
    expect(owned.reduce((n, h) => n + h.copies, 0)).toBe(40);
    const ledger = await db.ledger(id);
    expect(ledger.filter(([, reason]) => reason === "lootbox_purchase")).toHaveLength(40);
    expect(ledger.filter(([, reason]) => reason === "hat_duplicate")).toHaveLength(duplicates);
  });

  it("refuses a lootbox without the coins, and to visitors", async () => {
    const { id } = await citizen(); // 50 coins
    await expect(open(id)).rejects.toThrow(/insufficient_coins/);
    expect((await db.profile(id)).coins).toBe(50);
    expect(await hats(id)).toEqual([]);
    await expect(db.as(null, "select * from open_lootbox()")).rejects.toThrow();
  });

  it("wears one owned hat at a time, and shows others only the one worn", async () => {
    const me = await citizen();
    const other = await citizen();
    await db.admin(
      "insert into citizen_hats (user_id, hat) values ($1, 'ushanka'), ($1, 'fedora'), ($2, 'top-hat')",
      [me.id, other.id],
    );

    await expect(db.as(me.id, "select equip_hat('top-hat')")).rejects.toThrow(/not_owned/);
    await db.as(me.id, "select equip_hat('ushanka')");
    await db.as(me.id, "select equip_hat('fedora')");
    expect((await hats(me.id)).filter((h) => h.equipped).map((h) => h.hat)).toEqual(["fedora"]);

    expect(await db.as(other.id, "select hat from citizen_hats where user_id = $1", [me.id])).toEqual([
      { hat: "fedora" },
    ]);

    await db.as(me.id, "select equip_hat(null)");
    expect((await hats(me.id)).some((h) => h.equipped)).toBe(false);
    expect(await db.as(other.id, "select hat from citizen_hats where user_id = $1", [me.id])).toEqual([]);
  });

  it("lets nobody write hats directly", async () => {
    const me = await citizen();
    await expect(
      db.as(me.id, "insert into citizen_hats (user_id, hat) values ($1, 'imperial-crown')", [me.id]),
    ).rejects.toThrow();
  });
});

describe("gifts", () => {
  type Opened = { hat: string; rarity: string; duplicate: boolean; refund: number };

  async function stickers(userId: string) {
    const rows = await db.admin<{ sticker: string; source: string }>(
      "select sticker, source from citizen_stickers where user_id = $1 order by sticker",
      [userId],
    );
    return rows;
  }

  it("lets a citizen buy a crate for another, who opens it for free", async () => {
    const giver = await citizen();
    const friend = await citizen();
    await db.admin("update profiles set coins = 500 where id = $1", [giver.id]);

    const earned = await db.as<{ gift_lootbox: string }>(giver.id, "select gift_lootbox($1)", [
      friend.username.toUpperCase(),
    ]);
    expect(earned.map((r) => r.gift_lootbox)).toEqual(["good-friend"]);
    expect((await db.profile(giver.id)).coins).toBe(400);
    expect((await db.ledger(giver.id)).filter(([, reason]) => reason === "lootbox_gift")).toHaveLength(1);

    // The friend sees the gift, and the giver sees it was sent.
    expect(await db.as(friend.id, "select sender from lootbox_gifts where opened_at is null")).toEqual([
      { sender: giver.id },
    ]);
    const before = (await db.profile(friend.id)).coins;
    const [box] = await db.as<Opened>(friend.id, "select * from open_gift_lootbox()");
    expect(box.duplicate).toBe(false);
    expect((await db.profile(friend.id)).coins).toBe(before);
    expect(await db.admin("select hat from citizen_hats where user_id = $1", [friend.id])).toEqual([
      { hat: box.hat },
    ]);
    await expect(db.as(friend.id, "select * from open_gift_lootbox()")).rejects.toThrow(/no_gift/);
    // Only the recipient can open it.
    await expect(db.as(giver.id, "select * from open_gift_lootbox()")).rejects.toThrow(/no_gift/);
  });

  it("refuses gifts to yourself, to nobody, and without the coins", async () => {
    const me = await citizen(); // 50 coins
    const other = await citizen();
    await expect(db.as(me.id, "select gift_lootbox($1)", [other.username])).rejects.toThrow(/insufficient_coins/);
    await db.admin("update profiles set coins = 500 where id = $1", [me.id]);
    await expect(db.as(me.id, "select gift_lootbox($1)", [me.username])).rejects.toThrow(/gift_to_self/);
    await expect(db.as(me.id, "select gift_lootbox('nobody-at-all')")).rejects.toThrow(/unknown_citizen/);
    await expect(db.as(null, "select gift_lootbox($1)", [other.username])).rejects.toThrow();
    expect((await db.profile(me.id)).coins).toBe(500);
  });

  it("earns Good friend for the first gift and the next achievement for the twentieth", async () => {
    const giver = await citizen();
    const friend = await citizen();
    await db.admin("update profiles set coins = 5000 where id = $1", [giver.id]);
    const earned: string[] = [];
    for (let i = 0; i < 20; i++) {
      const rows = await db.as<{ gift_lootbox: string }>(giver.id, "select gift_lootbox($1)", [friend.username]);
      earned.push(...rows.map((r) => `${i + 1}:${r.gift_lootbox}`));
    }
    expect(earned).toEqual(["1:good-friend", "20:good-friend-20"]);
    expect((await db.profile(giver.id)).coins).toBe(3000);
  });

  it("lets an admin gift lootboxes, hats and any achievement, and nobody else", async () => {
    const admin = await commissar();
    const me = await citizen();

    await db.as(admin.id, "select admin_gift_lootboxes($1, 3)", [me.id]);
    expect(await db.as(me.id, "select from_admin from lootbox_gifts where opened_at is null")).toEqual([
      { from_admin: true },
      { from_admin: true },
      { from_admin: true },
    ]);
    // An admin's gifts cost nothing and earn no achievements.
    expect(await db.ledger(admin.id)).not.toContainEqual(expect.arrayContaining(["lootbox_gift"]));
    expect(await stickers(admin.id)).toEqual([]);
    await expect(db.as(admin.id, "select admin_gift_lootboxes($1, 0)", [me.id])).rejects.toThrow(/invalid_amount/);

    await db.as(admin.id, "select admin_gift_rolls($1, 5)", [me.id]);
    expect((await db.profile(me.id)).extra_rolls).toBe(5);
    await expect(db.as(admin.id, "select admin_gift_rolls($1, 0)", [me.id])).rejects.toThrow(/invalid_amount/);
    await expect(db.as(admin.id, "select admin_gift_rolls($1, 101)", [me.id])).rejects.toThrow(/invalid_amount/);

    await db.as(admin.id, "select admin_give_hat($1, 'imperial-crown')", [me.id]);
    expect(await db.as(admin.id, "select hat from citizen_hats where user_id = $1", [me.id])).toEqual([
      { hat: "imperial-crown" },
    ]);
    await expect(db.as(admin.id, "select admin_give_hat($1, 'imperial-crown')", [me.id])).rejects.toThrow(
      /already_owned/,
    );
    await expect(db.as(admin.id, "select admin_give_hat($1, 'no-such-hat')", [me.id])).rejects.toThrow(/unknown_hat/);

    await db.as(admin.id, "select admin_give_sticker($1, 'pi')", [me.id]);
    await db.as(admin.id, "select admin_give_sticker($1, 'atzar-mythic')", [me.id]);
    expect(await stickers(me.id)).toEqual([
      { sticker: "atzar-mythic", source: "gift" },
      { sticker: "pi", source: "gift" },
    ]);
    await expect(db.as(admin.id, "select admin_give_sticker($1, 'pi')", [me.id])).rejects.toThrow(/already_owned/);

    const other = await citizen();
    await expect(db.as(other.id, "select admin_gift_lootboxes($1, 1)", [other.id])).rejects.toThrow(/Commissariat/);
    await expect(db.as(other.id, "select admin_gift_rolls($1, 1)", [other.id])).rejects.toThrow(/Commissariat/);
    await expect(db.as(other.id, "select admin_give_hat($1, 'fedora')", [other.id])).rejects.toThrow(/Commissariat/);
    await expect(db.as(other.id, "select admin_give_sticker($1, 'pi')", [other.id])).rejects.toThrow(/Commissariat/);
  });

  it("lets nobody write gifts or call the hat draw directly", async () => {
    const me = await citizen();
    await expect(
      db.as(me.id, "insert into lootbox_gifts (recipient, sender) values ($1, $1)", [me.id]),
    ).rejects.toThrow();
    await expect(db.as(me.id, "select * from draw_hat($1)", [me.id])).rejects.toThrow();
  });
});

describe("remove_sticker", () => {
  it("lets an admin see a citizen's album and take a sticker out, without refunding it", async () => {
    const admin = await commissar();
    const me = await citizen();
    await db.admin("update profiles set coins = 200 where id = $1", [me.id]);
    await db.as(me.id, "select buy_sticker('pi')");
    await db.admin("select award_stickers($1, array['op-add'])", [me.id]);

    expect(
      await db.as(admin.id, "select sticker from citizen_stickers where user_id = $1 order by sticker", [me.id]),
    ).toEqual([{ sticker: "op-add" }, { sticker: "pi" }]);

    await db.as(admin.id, "select remove_sticker($1, 'pi')", [me.id]);
    expect(await db.as(me.id, "select sticker from citizen_stickers")).toEqual([{ sticker: "op-add" }]);
    expect((await db.profile(me.id)).coins).toBe(120);

    // It can be bought again.
    await db.as(me.id, "select buy_sticker('pi')");
    expect((await db.profile(me.id)).coins).toBe(40);
  });

  it("is refused to citizens who are not admins", async () => {
    const me = await citizen();
    const other = await citizen();
    await db.admin("select award_stickers($1, array['op-add'])", [other.id]);
    await expect(db.as(me.id, "select remove_sticker($1, 'op-add')", [other.id])).rejects.toThrow(
      /Only the Commissariat/,
    );
    await expect(db.as(me.id, "select remove_sticker($1, 'op-add')", [me.id])).rejects.toThrow(
      /Only the Commissariat/,
    );
    expect(await db.admin("select sticker from citizen_stickers where user_id = $1", [other.id])).toEqual([
      { sticker: "op-add" },
    ]);
  });
});

describe("sticker likes", () => {
  async function spot() {
    const author = await citizen("sticker");
    const photo = `${author.id}/${crypto.randomUUID()}.webp`;
    await db.as(
      author.id,
      `insert into storage.objects (bucket_id, name, owner_id, metadata) values ('sticker-photos', $1, $2, '{}')`,
      [photo, author.id],
    );
    const [{ id }] = await db.as<{ id: string }>(author.id, "select post_sticker_spot($1, 41.38, 2.11) as id", [photo]);
    return { id, author };
  }

  async function toggle(userId: string, spotId: string) {
    const [row] = await db.as<{ liked: boolean; likes: number }>(userId, "select * from toggle_sticker_like($1)", [
      spotId,
    ]);
    return row;
  }

  it("likes a spot once per citizen, and takes the like back on a second press", async () => {
    const { id } = await spot();
    const a = await citizen();
    const b = await citizen();

    expect(await toggle(a.id, id)).toEqual({ liked: true, likes: 1 });
    expect(await toggle(b.id, id)).toEqual({ liked: true, likes: 2 });
    expect(await toggle(a.id, id)).toEqual({ liked: false, likes: 1 });
    expect(await db.as(a.id, "select like_count from sticker_spots where id = $1", [id])).toEqual([
      { like_count: 1 },
    ]);
  });

  it("shows citizens only their own likes, and lets nobody write them directly", async () => {
    const { id } = await spot();
    const a = await citizen();
    const b = await citizen();
    await toggle(a.id, id);
    expect(await db.as(b.id, "select * from sticker_likes")).toEqual([]);
    expect(await db.as(a.id, "select spot_id from sticker_likes")).toEqual([{ spot_id: id }]);
    await expect(
      db.as(b.id, "insert into sticker_likes (spot_id, user_id) values ($1, $2)", [id, b.id]),
    ).rejects.toThrow();
    await expect(
      db.as(b.id, "update sticker_spots set like_count = 999 where id = $1 returning id", [id]),
    ).resolves.toEqual([]);
  });

  it("refuses visitors and unknown spots, and forgets likes with their spot", async () => {
    const { id } = await spot();
    const a = await citizen();
    await expect(db.as(null, "select * from toggle_sticker_like($1)", [id])).rejects.toThrow();
    await expect(toggle(a.id, crypto.randomUUID())).rejects.toThrow(/Unknown sticker spot/);
    await toggle(a.id, id);
    await db.admin("delete from sticker_spots where id = $1", [id]);
    expect(await db.admin("select * from sticker_likes where spot_id = $1", [id])).toEqual([]);
  });
});

describe("database_usage", () => {
  it("tells admins how big the database is, and nobody else", async () => {
    const admin = await commissar();
    const me = await citizen();
    const [{ bytes }] = await db.as<{ bytes: string | number }>(admin.id, "select database_usage() as bytes");
    expect(Number(bytes)).toBeGreaterThan(0);
    await expect(db.as(me.id, "select database_usage()")).rejects.toThrow(/Only the Commissariat/);
    await expect(db.as(null, "select database_usage()")).rejects.toThrow();
  });
});

describe("badge proposals", () => {
  async function propose(userId: string, title = "Perfect number", description = "Equals the sum of its divisors.") {
    const [row] = await db.as<{ id: string; status: string }>(
      userId,
      "insert into badge_proposals (user_id, title, description) values ($1, $2, $3) returning id, status",
      [userId, title, description],
    );
    return row;
  }

  it("lets a citizen propose a badge, which waits for review", async () => {
    const me = await citizen();
    expect((await propose(me.id)).status).toBe("pending");
    expect(await db.as(me.id, "select title, status, reviewed_by from badge_proposals")).toEqual([
      { title: "Perfect number", status: "pending", reviewed_by: null },
    ]);
  });

  it("refuses proposals in someone else's name, already reviewed, empty or too long", async () => {
    const me = await citizen();
    const other = await citizen();
    await expect(
      db.as(me.id, "insert into badge_proposals (user_id, title, description) values ($1, 'x', 'y')", [other.id]),
    ).rejects.toThrow();
    await expect(
      db.as(me.id, "insert into badge_proposals (user_id, title, description, status) values ($1, 'x', 'y', 'accepted')", [
        me.id,
      ]),
    ).rejects.toThrow();
    await expect(propose(me.id, "   ")).rejects.toThrow();
    await expect(propose(me.id, "x".repeat(61))).rejects.toThrow();
    await expect(propose(me.id, "Fine", "x".repeat(501))).rejects.toThrow();
    await expect(db.as(null, "insert into badge_proposals (user_id, title, description) values ($1, 'x', 'y')", [me.id])).rejects.toThrow();
  });

  it("keeps no more than five proposals waiting per citizen", async () => {
    const me = await citizen();
    for (let i = 0; i < 5; i += 1) await propose(me.id, `Badge ${i}`);
    await expect(propose(me.id, "One too many")).rejects.toThrow(/too_many_pending/);
    const admin = await commissar();
    const [{ id }] = await db.as<{ id: string }>(me.id, "select id from badge_proposals limit 1");
    await db.as(admin.id, "select review_badge_proposal($1, 'rejected')", [id]);
    expect((await propose(me.id, "Room again")).status).toBe("pending");
  });

  it("shows citizens only their own proposals, and admins every one", async () => {
    const a = await citizen();
    const b = await citizen();
    const { id } = await propose(a.id);
    expect(await db.as(b.id, "select * from badge_proposals where id = $1", [id])).toEqual([]);
    const admin = await commissar();
    expect(await db.as(admin.id, "select id from badge_proposals where id = $1", [id])).toEqual([{ id }]);
  });

  it("lets only admins review, and nobody edit a proposal directly", async () => {
    const me = await citizen();
    const { id } = await propose(me.id);
    await expect(db.as(me.id, "select review_badge_proposal($1, 'accepted')", [id])).rejects.toThrow(/Commissariat/);
    await expect(
      db.as(me.id, "update badge_proposals set status = 'accepted' where id = $1 returning id", [id]),
    ).resolves.toEqual([]);

    const admin = await commissar();
    await db.as(admin.id, "select review_badge_proposal($1, 'accepted')", [id]);
    const [row] = await db.as<{ status: string; reviewed_by: string; reviewed_at: string | null }>(
      me.id,
      "select status, reviewed_by, reviewed_at from badge_proposals where id = $1",
      [id],
    );
    expect(row.status).toBe("accepted");
    expect(row.reviewed_by).toBe(admin.id);
    expect(row.reviewed_at).not.toBeNull();

    await db.as(admin.id, "select review_badge_proposal($1, 'pending')", [id]);
    expect(await db.as(me.id, "select status, reviewed_by from badge_proposals where id = $1", [id])).toEqual([
      { status: "pending", reviewed_by: null },
    ]);
    await expect(db.as(admin.id, "select review_badge_proposal($1, 'maybe')", [id])).rejects.toThrow();
    await expect(db.as(admin.id, "select review_badge_proposal($1, 'accepted')", [crypto.randomUUID()])).rejects.toThrow(
      /Unknown proposal/,
    );
  });

  it("lets a citizen withdraw a pending proposal but not a reviewed one, and admins delete any", async () => {
    const me = await citizen();
    const admin = await commissar();
    const first = await propose(me.id, "First");
    const second = await propose(me.id, "Second");
    await db.as(admin.id, "select review_badge_proposal($1, 'rejected')", [second.id]);

    await db.as(me.id, "delete from badge_proposals where id = $1", [first.id]);
    await db.as(me.id, "delete from badge_proposals where id = $1", [second.id]);
    expect(await db.as(me.id, "select title from badge_proposals")).toEqual([{ title: "Second" }]);

    const other = await citizen();
    const theirs = await propose(other.id);
    await db.as(me.id, "delete from badge_proposals where id = $1", [theirs.id]);
    expect(await db.admin("select id from badge_proposals where id = $1", [theirs.id])).toEqual([{ id: theirs.id }]);

    await db.as(admin.id, "delete from badge_proposals where id = $1", [second.id]);
    expect(await db.as(me.id, "select * from badge_proposals")).toEqual([]);
  });
});

describe("daily_game_results", () => {
  const TODAY = "(now() at time zone 'Europe/Madrid')::date";

  it("names each citizen and their picture, for the page to draw with their hat", async () => {
    const username = unique("pictured");
    const pictured = await db.signUp({ metadata: { username, avatar_url: "https://lh3.example/p.png" } });
    const plain = await citizen();
    for (const [id, status] of [
      [pictured, "won"],
      [plain.id, "lost"],
    ]) {
      await db.admin(
        `insert into game_sessions (user_id, game, day, locale, moves, move_count, status, finished_at)
         values ($1, 'interrogation', ${TODAY}, 'en', '[]', 0, $2, now())`,
        [id, status],
      );
    }
    const rows = await db.as<{ user_id: string; username: string; avatar_url: string | null; status: string }>(
      plain.id,
      `select user_id, username, avatar_url, status from daily_game_results('interrogation', ${TODAY})
       where user_id = any ($1)`,
      [[pictured, plain.id]],
    );
    expect(rows).toEqual([
      { user_id: pictured, username, avatar_url: "https://lh3.example/p.png", status: "won" },
      { user_id: plain.id, username: plain.username, avatar_url: null, status: "lost" },
    ]);
    await expect(db.as(null, `select * from daily_game_results('interrogation', ${TODAY})`)).rejects.toThrow();
  });
});

describe("feature switches", () => {
  // The switches are shared by every test: each test opens what it closed.
  async function close(admin: { id: string }, feature: string, run: () => Promise<void>) {
    await db.as(admin.id, "select set_feature($1, false)", [feature]);
    try {
      await run();
    } finally {
      await db.as(admin.id, "select set_feature($1, true)", [feature]);
    }
  }

  it("are all open to begin with, and anyone can read them", async () => {
    const rows = await db.as<{ feature: string; enabled: boolean }>(
      null,
      "select feature, enabled from feature_switches order by feature",
    );
    expect(rows.map((r) => r.feature)).toEqual(
      ["api", "daily_bonus", "gifting", "hat_exchange", "interrogation", "lootboxes", "market", "newspeak", "quota", "shop"],
    );
    expect(rows.every((r) => r.enabled)).toBe(true);
    expect(await db.as(null, "select feature_enabled('quota') as open")).toEqual([{ open: true }]);
  });

  it("can only be changed by an admin", async () => {
    const me = await citizen();
    await expect(db.as(me.id, "select set_feature('shop', false)")).rejects.toThrow(/Commissariat/);
    await expect(db.as(null, "select set_feature('shop', false)")).rejects.toThrow();
    const admin = await commissar();
    await expect(db.as(admin.id, "select set_feature('casino', false)")).rejects.toThrow(/unknown_feature/);
  });

  it("close the daily bonus, the crates and gifting without moving a coin", async () => {
    const admin = await commissar();
    const me = await citizen();
    const friend = await citizen();
    await db.admin("update profiles set coins = 1000 where id = $1", [me.id]);

    await close(admin, "daily_bonus", async () => {
      await expect(db.as(me.id, "select claim_daily_bonus()")).rejects.toThrow(/feature_disabled/);
    });
    await close(admin, "lootboxes", async () => {
      await expect(db.as(me.id, "select * from open_lootbox()")).rejects.toThrow(/feature_disabled/);
      // An admin can still give crates, but they wait until crates reopen.
      await db.as(admin.id, "select admin_gift_lootboxes($1, 1)", [me.id]);
      await expect(db.as(me.id, "select * from open_gift_lootbox()")).rejects.toThrow(/feature_disabled/);
    });
    await close(admin, "gifting", async () => {
      await expect(db.as(me.id, "select gift_lootbox($1)", [friend.username])).rejects.toThrow(/feature_disabled/);
    });
    expect((await db.profile(me.id)).coins).toBe(1000);

    // Open again, everything works.
    await db.as(me.id, "select * from open_gift_lootbox()");
    await db.as(me.id, "select gift_lootbox($1)", [friend.username]);
  });

  it("close the shop", async () => {
    const admin = await commissar();
    const me = await citizen();
    await db.admin("update profiles set coins = 10000 where id = $1", [me.id]);
    const [{ id }] = await db.admin<{ id: string }>("select id from stickers where price is not null limit 1");
    await close(admin, "shop", async () => {
      await expect(db.as(me.id, "select buy_sticker($1)", [id])).rejects.toThrow(/feature_disabled/);
    });
    await db.as(me.id, "select buy_sticker($1)", [id]);
  });
});

describe("admin_bulk_gift", () => {
  it("counts the audience without giving anything on a dry run", async () => {
    const admin = await commissar();
    const one = await citizen();
    const two = await citizen();
    const [{ admin_bulk_gift: count }] = await db.as<{ admin_bulk_gift: number }>(
      admin.id,
      "select admin_bulk_gift('list', 50, 0, 0, 7, $1, null, true)",
      [[one.username, two.username.toUpperCase(), "nobody-at-all"]],
    );
    expect(count).toBe(2);
    expect((await db.profile(one.id)).coins).toBe(50);
  });

  it("gives coins, crates and rolls to the citizens named, recorded as an event grant", async () => {
    const admin = await commissar();
    const one = await citizen();
    const two = await citizen();
    const left = await citizen();
    await db.as(
      admin.id,
      "select admin_bulk_gift('list', 30, 2, 5, 7, $1, 'Congress')",
      [[one.username, two.username]],
    );

    for (const who of [one, two]) {
      expect((await db.profile(who.id)).coins).toBe(80);
      expect((await db.profile(who.id)).extra_rolls).toBe(5);
      expect(await db.admin("select count(*)::int as n from lootbox_gifts where recipient = $1 and from_admin", [who.id]))
        .toEqual([{ n: 2 }]);
    }
    expect((await db.profile(left.id)).coins).toBe(50);
    expect((await db.profile(left.id)).extra_rolls).toBe(0);
    expect(
      await db.admin("select amount, note, created_by from coin_transactions where user_id = $1 and reason = 'event_grant'", [one.id]),
    ).toEqual([{ amount: 30, note: "Congress", created_by: admin.id }]);
  });

  it("finds the citizens active in the last days", async () => {
    const admin = await commissar();
    const active = await citizen();
    const idle = await citizen();
    await db.admin(
      "insert into activity_days (user_id, day) values ($1, (now() at time zone 'Europe/Madrid')::date), ($2, (now() at time zone 'Europe/Madrid')::date - 30)",
      [active.id, idle.id],
    );
    const ids = await db.admin<{ user_id: string }>(
      "select distinct user_id from activity_days where day > (now() at time zone 'Europe/Madrid')::date - 7",
    );
    const [{ admin_bulk_gift: count }] = await db.as<{ admin_bulk_gift: number }>(
      admin.id,
      "select admin_bulk_gift('active', 0, 1, 0, 7, null, null, true)",
    );
    expect(count).toBe(ids.length);
    expect(ids.map((r) => r.user_id)).toContain(active.id);
    expect(ids.map((r) => r.user_id)).not.toContain(idle.id);
  });

  it("refuses empty or oversized gifts, unknown audiences and anyone but an admin", async () => {
    const admin = await commissar();
    const me = await citizen();
    await expect(db.as(admin.id, "select admin_bulk_gift('everyone', 0, 0)")).rejects.toThrow(/empty_gift/);
    await expect(db.as(admin.id, "select admin_bulk_gift('everyone', 20000, 0)")).rejects.toThrow(/invalid_coins/);
    await expect(db.as(admin.id, "select admin_bulk_gift('everyone', 0, 11)")).rejects.toThrow(/invalid_crates/);
    await expect(db.as(admin.id, "select admin_bulk_gift('everyone', 0, 0, 101)")).rejects.toThrow(/invalid_rolls/);
    await expect(db.as(admin.id, "select admin_bulk_gift('martians', 5, 0)")).rejects.toThrow(/invalid_audience/);
    await expect(db.as(me.id, "select admin_bulk_gift('everyone', 5, 0)")).rejects.toThrow(/Commissariat/);
    await expect(db.as(null, "select admin_bulk_gift('everyone', 5, 0)")).rejects.toThrow();
  });
});

describe("event codes", () => {
  const reward = (code: string) =>
    db.admin<{ reward_coins: number; reward_crates: number; reward_rolls: number }>(
      "select reward_coins, reward_crates, reward_rolls from event_codes where code = $1",
      [code],
    );

  it("lets an admin create one, and nobody else", async () => {
    const admin = await commissar();
    const me = await citizen();

    await db.as(
      admin.id,
      "select admin_create_event_code('winter2026', 50, 1, 3, now() + interval '7 days')",
    );
    expect(await reward("WINTER2026")).toEqual([{ reward_coins: 50, reward_crates: 1, reward_rolls: 3 }]);

    await expect(
      db.as(me.id, "select admin_create_event_code('other', 10, 0, 0, now() + interval '1 day')"),
    ).rejects.toThrow(/Commissariat/);
  });

  it("refuses a duplicate code, an empty gift, bad bounds and a past expiry", async () => {
    const admin = await commissar();
    await db.as(admin.id, "select admin_create_event_code('taken', 10, 0, 0, now() + interval '1 day')");

    await expect(
      db.as(admin.id, "select admin_create_event_code('taken', 10, 0, 0, now() + interval '1 day')"),
    ).rejects.toThrow(/code_taken/);
    await expect(
      db.as(admin.id, "select admin_create_event_code('', 10, 0, 0, now() + interval '1 day')"),
    ).rejects.toThrow(/invalid_code/);
    await expect(
      db.as(admin.id, "select admin_create_event_code('empty', 0, 0, 0, now() + interval '1 day')"),
    ).rejects.toThrow(/empty_gift/);
    await expect(
      db.as(admin.id, "select admin_create_event_code('toomuch', 20000, 0, 0, now() + interval '1 day')"),
    ).rejects.toThrow(/invalid_coins/);
    await expect(
      db.as(admin.id, "select admin_create_event_code('toomuch', 0, 11, 0, now() + interval '1 day')"),
    ).rejects.toThrow(/invalid_crates/);
    await expect(
      db.as(admin.id, "select admin_create_event_code('toomuch', 0, 0, 101, now() + interval '1 day')"),
    ).rejects.toThrow(/invalid_rolls/);
    await expect(
      db.as(admin.id, "select admin_create_event_code('stale', 10, 0, 0, now() - interval '1 day')"),
    ).rejects.toThrow(/invalid_expiry/);
  });

  it("redeems coins, crates and rolls, once per citizen, before it expires", async () => {
    const admin = await commissar();
    const me = await citizen();
    await db.as(
      admin.id,
      "select admin_create_event_code('party2026', 30, 2, 5, now() + interval '7 days')",
    );

    const [won] = await db.as<{ reward_coins: number; reward_crates: number; reward_rolls: number }>(
      me.id,
      "select * from redeem_event_code('party2026')",
    );
    expect(won).toEqual({ reward_coins: 30, reward_crates: 2, reward_rolls: 5 });
    expect((await db.profile(me.id)).coins).toBe(80);
    expect((await db.profile(me.id)).extra_rolls).toBe(5);
    expect(
      await db.admin("select count(*)::int as n from lootbox_gifts where recipient = $1 and from_admin", [me.id]),
    ).toEqual([{ n: 2 }]);

    // Lower case and stray spaces still find the same, upper-cased code.
    await expect(db.as(me.id, "select * from redeem_event_code(' party2026 ')")).rejects.toThrow(
      /already_redeemed/,
    );

    const other = await citizen();
    await db.as(other.id, "select * from redeem_event_code('party2026')");
    expect((await db.profile(other.id)).coins).toBe(80);
  });

  it("refuses an unknown code, an expired one, and a visitor", async () => {
    const admin = await commissar();
    const me = await citizen();
    await db.as(admin.id, "select admin_create_event_code('gone', 10, 0, 0, now() + interval '1 second')");

    await expect(db.as(me.id, "select * from redeem_event_code('nope')")).rejects.toThrow(/unknown_code/);
    await db.admin("update event_codes set expires_at = now() - interval '1 second' where code = 'GONE'");
    await expect(db.as(me.id, "select * from redeem_event_code('gone')")).rejects.toThrow(/expired_code/);
    await expect(db.as(null, "select * from redeem_event_code('gone')")).rejects.toThrow();
  });

  it("lets only admins read the codes or the redemptions of others", async () => {
    const admin = await commissar();
    const me = await citizen();
    const other = await citizen();
    await db.as(admin.id, "select admin_create_event_code('secret', 10, 0, 0, now() + interval '1 day')");
    await db.as(me.id, "select * from redeem_event_code('secret')");

    expect(await db.as(me.id, "select code from event_codes where code = 'SECRET'")).toEqual([]);
    expect(await db.as(admin.id, "select code from event_codes where code = 'SECRET'")).toEqual([
      { code: "SECRET" },
    ]);
    expect(
      await db.as(me.id, "select user_id from event_code_redemptions where code = 'SECRET'"),
    ).toEqual([{ user_id: me.id }]);
    expect(
      await db.as(other.id, "select user_id from event_code_redemptions where code = 'SECRET'"),
    ).toEqual([]);
    expect(
      await db.as(admin.id, "select user_id from event_code_redemptions where code = 'SECRET'"),
    ).toEqual([{ user_id: me.id }]);
  });
});

describe("admin_statistics", () => {
  it("adds up the Republic for an admin, with one entry per day", async () => {
    const admin = await commissar();
    const [{ admin_statistics: stats }] = await db.as<{ admin_statistics: Record<string, any> }>(
      admin.id,
      "select admin_statistics(14)",
    );
    const [{ n }] = await db.admin<{ n: number }>("select count(*)::int as n from profiles");
    expect(stats.window_days).toBe(14);
    expect(stats.totals.citizens).toBe(n);
    expect(stats.totals.admins).toBeGreaterThanOrEqual(1);
    expect(stats.daily).toHaveLength(14);
    expect(stats.daily.at(-1).new_citizens).toBeGreaterThanOrEqual(1);
    expect(stats.coins_by_reason.map((r: { reason: string }) => r.reason)).toContain("signup_bonus");
    expect(stats.hats_by_rarity.length).toBeGreaterThan(0);
    expect(stats.richest.length).toBeLessThanOrEqual(5);
  });

  it("is for admins only", async () => {
    const me = await citizen();
    await expect(db.as(me.id, "select admin_statistics(30)")).rejects.toThrow(/Commissariat/);
    await expect(db.as(null, "select admin_statistics(30)")).rejects.toThrow();
  });
});

describe("the stock market", () => {
  type Company = { symbol: string; price: string; liquidity: string };

  async function company(symbol: string) {
    const [row] = await db.admin<Company>(
      "select symbol, price, depth::numeric / listing_price as liquidity from market_companies where symbol = $1",
      [symbol],
    );
    return { ...row, price: Number(row.price), liquidity: Number(row.liquidity) };
  }

  /** A citizen with `coins` coins to invest. */
  async function investor(coins = 5000) {
    const me = await citizen("investor");
    await db.admin("update profiles set coins = $2 where id = $1", [me.id, coins]);
    return me;
  }

  /** Puts the market clock `minutes` minutes back, as if nothing had moved it since. */
  async function rewind(minutes: number) {
    await db.admin(
      `update market_state set last_tick = date_trunc('minute', now()) - make_interval(mins => $1) where id`,
      [minutes],
    );
  }

  it("opens with every company, three days of prices and some news, for anyone to read", async () => {
    const companies = await db.as<{ symbol: string }>(null, "select symbol from market_companies order by position");
    expect(companies.map((c) => c.symbol)).toEqual([...SYMBOLS]);

    const [{ hours }] = await db.as<{ hours: number }>(
      null,
      "select extract(epoch from max(recorded_at) - min(recorded_at)) / 3600 as hours from market_prices",
    );
    expect(Number(hours)).toBeGreaterThanOrEqual(71);

    const kinds = await db.as<{ id: string; reference: string }>(null, "select id, reference from market_event_kinds");
    expect(kinds.length).toBeGreaterThan(50);
    expect(kinds.every((k) => k.reference.startsWith("https://"))).toBe(true);
    await db.as(null, "select * from market_news limit 1");
  });

  it("moves one step a minute, and never twice in the same minute", async () => {
    await db.as(null, "select market_advance()");
    expect(await db.as(null, "select market_advance() as steps")).toEqual([{ steps: 0 }]);

    await rewind(5);
    expect(await db.as(null, "select market_advance() as steps")).toEqual([{ steps: 5 }]);
    const [state] = await db.admin<{ current: boolean }>(
      "select last_tick = date_trunc('minute', now()) as current from market_state",
    );
    expect(state.current).toBe(true);
  });

  it("fills a long pause an hour at a time, at most a week back", async () => {
    await rewind(30 * 24 * 60);
    const [{ steps }] = await db.as<{ steps: number }>(null, "select market_advance() as steps");
    // A week of hours, plus the minutes since the last full hour.
    expect(steps).toBeGreaterThanOrEqual(7 * 24 - 1);
    expect(steps).toBeLessThanOrEqual(7 * 24 + 61);

    const prices = await db.admin<{ low: string }>("select min(price) as low from market_companies");
    expect(Number(prices[0].low)).toBeGreaterThan(0);
  });

  it("thins out old prices to one an hour", async () => {
    await db.admin(
      `insert into market_prices (symbol, recorded_at, price) values
         ('LOTT', date_trunc('hour', now()) - interval '3 days' + interval '17 minutes', 12),
         ('LOTT', date_trunc('hour', now()) - interval '3 days' - interval '1 hour', 12)
       on conflict do nothing`,
    );
    await rewind(1);
    await db.as(null, "select market_advance()");
    const rows = await db.admin<{ minute: number }>(
      `select extract(minute from recorded_at)::int as minute from market_prices
       where symbol = 'LOTT' and recorded_at < now() - interval '2 days 1 hour'`,
    );
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.minute === 0)).toBe(true);
  });

  it("lets citizens buy shares, pushing the price up, for what the site quoted", async () => {
    const me = await investor();
    await db.as(null, "select market_advance()");
    const before = await company("LOTT");
    const quote = buyQuote(before.price, before.liquidity, 40)!;

    const [bought] = await db.as<{ bought: number; paid: number; price: string }>(
      me.id,
      "select * from market_buy('lott', 40)",
    );
    expect(bought.bought).toBe(40);
    expect(Math.abs(bought.paid - quote.coins)).toBeLessThanOrEqual(1);
    expect(Number(bought.price)).toBeCloseTo(quote.after, 2);
    expect((await company("LOTT")).price).toBeGreaterThan(before.price);

    expect((await db.profile(me.id)).coins).toBe(5000 - bought.paid);
    expect(await db.ledger(me.id)).toContainEqual([-bought.paid, "stock_purchase"]);
    expect(
      await db.as(me.id, "select symbol, shares, cost::int as cost from market_holdings where user_id = $1", [me.id]),
    ).toEqual([{ symbol: "LOTT", shares: 40, cost: bought.paid }]);
  });

  it("lets citizens sell, pushing the price down; buying and selling at once loses the levy", async () => {
    const me = await investor();
    const [bought] = await db.as<{ paid: number }>(me.id, "select * from market_buy('PLTY', 30)");
    const high = await company("PLTY");
    const quote = sellQuote(high.price, high.liquidity, 30)!;

    const [sold] = await db.as<{ sold: number; received: number }>(me.id, "select * from market_sell('PLTY', 30)");
    expect(Math.abs(sold.received - quote.coins)).toBeLessThanOrEqual(1);
    expect((await company("PLTY")).price).toBeLessThan(high.price);
    // The levy on both sides, and the rounding.
    expect(sold.received).toBeLessThan(bought.paid);
    expect(sold.received).toBeGreaterThan(bought.paid * 0.98 - 2);

    expect(await db.as(me.id, "select * from market_holdings where user_id = $1", [me.id])).toEqual([]);
    expect(await db.ledger(me.id)).toContainEqual([sold.received, "stock_sale"]);
    const trades = await db.as<{ shares: number }>(
      me.id,
      "select shares from market_trades where user_id = $1 order by id",
      [me.id],
    );
    expect(trades.map((t) => t.shares)).toEqual([30, -30]);
  });

  it("keeps what is left of the cost when part of a holding is sold", async () => {
    const me = await investor();
    const [bought] = await db.as<{ paid: number }>(me.id, "select * from market_buy('MHOL', 20)");
    await db.as(me.id, "select * from market_sell('MHOL', 5)");
    const [held] = await db.as<{ shares: number; cost: string }>(
      me.id,
      "select shares, cost from market_holdings where user_id = $1",
      [me.id],
    );
    expect(held.shares).toBe(15);
    expect(Number(held.cost)).toBeCloseTo((bought.paid * 15) / 20, 1);
  });

  it("refuses orders it cannot fill", async () => {
    const me = await investor(10);
    await expect(db.as(me.id, "select * from market_buy('FORT', 5)")).rejects.toThrow(/insufficient_coins/);
    await expect(db.as(me.id, "select * from market_buy('NOPE', 1)")).rejects.toThrow(/unknown_company/);
    await expect(db.as(me.id, "select * from market_buy('LOTT', 0)")).rejects.toThrow(/invalid_shares/);
    await expect(db.as(me.id, "select * from market_buy('LOTT', 1000000)")).rejects.toThrow(/too_large/);
    await expect(db.as(me.id, "select * from market_sell('LOTT', 1)")).rejects.toThrow(/not_enough_shares/);
    expect((await db.profile(me.id)).coins).toBe(10);
  });

  it("is for citizens only, and nobody else sees their shares", async () => {
    const me = await investor();
    const other = await citizen();
    await db.as(me.id, "select * from market_buy('VGIN', 3)");
    await expect(db.as(null, "select * from market_buy('VGIN', 1)")).rejects.toThrow();
    await expect(db.as(null, "select * from market_sell('VGIN', 1)")).rejects.toThrow();
    expect(await db.as(other.id, "select * from market_holdings where user_id = $1", [me.id])).toEqual([]);
    expect(await db.as(other.id, "select * from market_trades where user_id = $1", [me.id])).toEqual([]);
    await expect(db.as(me.id, "select market_step(now(), 1)")).rejects.toThrow();
    await expect(db.as(me.id, "update market_companies set price = 1 where symbol = 'VGIN'")).resolves.toEqual([]);
    expect((await company("VGIN")).price).not.toBe(1);
  });

  it("closes trading with its switch, while prices keep moving", async () => {
    const admin = await commissar();
    const me = await investor();
    await db.as(me.id, "select * from market_buy('CHOC', 2)");
    await db.as(admin.id, "select set_feature('market', false)");
    try {
      await expect(db.as(me.id, "select * from market_buy('CHOC', 1)")).rejects.toThrow(/feature_disabled/);
      await expect(db.as(me.id, "select * from market_sell('CHOC', 1)")).rejects.toThrow(/feature_disabled/);
      await rewind(2);
      expect(await db.as(null, "select market_advance() as steps")).toEqual([{ steps: 2 }]);
    } finally {
      await db.as(admin.id, "select set_feature('market', true)");
    }
  });

  it("ranks traders by what they made, without showing their balances", async () => {
    const me = await investor(100_000);
    const [{ paid }] = await db.as<{ paid: number }>(me.id, "select * from market_buy('TWO2', 100)");
    const rows = await db.as<{ username: string; profit: number; holdings: number; trades: number }>(
      null,
      "select * from market_leaderboard(50)",
    );
    const mine = rows.find((row) => row.username === me.username)!;
    expect(mine.trades).toBe(1);
    expect(mine.holdings).toBeGreaterThan(0);
    // Valued at what selling would bring: a fresh purchase is down by the levy
    // on both sides, not up by the price it pushed.
    expect(mine.profit).toBeLessThan(0);
    expect(mine.profit).toBeGreaterThan(-paid * 0.03);
    expect(Object.keys(mine)).not.toContain("coins");
    expect(mine).toMatchObject({ user_id: me.id, avatar_url: null });
  });

  it("gives the pages a day of each company, and a company's history in at most ~480 points", async () => {
    const overview = await db.as<{ symbol: string; day_ago: string; spark: string[] }>(
      null,
      "select symbol, day_ago, spark from market_overview()",
    );
    expect(overview.map((row) => row.symbol)).toEqual([...SYMBOLS]);
    expect(overview.every((row) => Number(row.day_ago) > 0 && row.spark.length >= 2)).toBe(true);

    const history = await db.as<{ recorded_at: string }>(null, "select * from market_history('lott', 24 * 30)");
    expect(history.length).toBeGreaterThan(10);
    expect(history.length).toBeLessThanOrEqual(481);
  });

  async function stickersOf(userId: string) {
    const rows = await db.admin<{ sticker: string }>(
      "select sticker from citizen_stickers where user_id = $1 order by sticker",
      [userId],
    );
    return rows.map((r) => r.sticker);
  }

  it("awards profit milestones as they're crossed, trade by trade", async () => {
    const me = await investor();
    // A trade's own coins and shares are not otherwise checked here: only
    // their running total, same as market_leaderboard's profit.
    const trade = (coins: number) =>
      db.admin("insert into market_trades (user_id, symbol, shares, coins, price) values ($1, 'LOTT', -1, $2, 10)", [
        me.id,
        coins,
      ]);

    await trade(-50); // profit so far: +50
    expect(await stickersOf(me.id)).toEqual([]);
    await trade(-60); // +110
    expect(await stickersOf(me.id)).toEqual(["market-profit-100"]);
    await trade(-1000); // +1110
    expect(await stickersOf(me.id)).toEqual(["market-profit-100", "market-profit-1000"]);
    await trade(-1000000); // well past a million
    expect(await stickersOf(me.id)).toEqual(["market-profit-100", "market-profit-1000", "market-profit-1000000"]);
  });

  it("awards diversified for holding a share of every company", async () => {
    const me = await investor(1_000_000);
    for (const symbol of SYMBOLS) await db.as(me.id, "select * from market_buy($1, 1)", [symbol]);
    expect(await stickersOf(me.id)).toContain("market-all-companies");
  });
});

describe("practice wins", () => {
  it("counts each practice puzzle once per game, for the server only", async () => {
    const me = await citizen();
    const win = async (game: string, puzzle: string) =>
      (await db.admin<{ wins: number }>("select record_practice_win($1, $2, $3) as wins", [me.id, game, puzzle]))[0]
        .wins;
    expect(await win("quota", ":en:aaaaaaaa")).toBe(1);
    expect(await win("quota", ":en:aaaaaaaa")).toBe(1);
    expect(await win("quota", "extra:en:aaaaaaaa")).toBe(2);
    expect(await win("newspeak", ":en:aaaaaaaa")).toBe(1);
    await expect(db.as(me.id, "select record_practice_win($1, 'quota', 'x')", [me.id])).rejects.toThrow();
    await expect(
      db.as(me.id, "insert into practice_wins (user_id, game, puzzle) values ($1, 'quota', 'y')", [me.id]),
    ).rejects.toThrow();
    expect(await db.as(me.id, "select count(*)::int as n from practice_wins")).toEqual([{ n: 3 }]);
    const other = await citizen();
    expect(await db.as(other.id, "select * from practice_wins")).toEqual([]);
  });
});

describe("the hat exchange", () => {
  type Hat = { hat: string; copies: number; equipped: boolean };
  const COMMONS = ["billed-cap", "winter-hat", "party-hat"];

  async function hats(userId: string) {
    return db.admin<Hat>("select hat, copies, equipped from citizen_hats where user_id = $1 order by hat", [userId]);
  }

  async function give(userId: string, hat: string, copies = 1) {
    await db.admin(
      `insert into citizen_hats (user_id, hat, copies) values ($1, $2, $3)
       on conflict (user_id, hat) do update set copies = excluded.copies`,
      [userId, hat, copies],
    );
  }

  async function coins(userId: string) {
    return (await db.profile(userId)).coins;
  }

  async function stickers(userId: string) {
    const rows = await db.admin<{ sticker: string }>(
      "select sticker from citizen_stickers where user_id = $1 order by sticker",
      [userId],
    );
    return rows.map((r) => r.sticker);
  }

  async function withExchangeClosed(run: () => Promise<void>) {
    const admin = await commissar();
    await db.as(admin.id, "select set_feature('hat_exchange', false)");
    try {
      await run();
    } finally {
      await db.as(admin.id, "select set_feature('hat_exchange', true)");
    }
  }

  describe("crafting", () => {
    const craft = (userId: string, ids: string[]) =>
      db.as<{ crafted_hat: string; crafted_rarity: string; upgraded: boolean }>(
        userId,
        "select * from craft_hats($1)",
        [ids],
      );

    it("burns three spare copies of one rarity for a hat of it or the next one up", async () => {
      const me = await citizen();
      await give(me.id, "billed-cap", 3);
      await give(me.id, "winter-hat", 2);
      const [row] = await craft(me.id, ["billed-cap", "billed-cap", "winter-hat"]);
      expect(["common", "rare"]).toContain(row.crafted_rarity);
      expect(row.upgraded).toBe(row.crafted_rarity === "rare");
      const [{ rarity }] = await db.admin<{ rarity: string }>("select rarity from hats where id = $1", [row.crafted_hat]);
      expect(rarity).toBe(row.crafted_rarity);

      const after = new Map((await hats(me.id)).map((h) => [h.hat, h.copies]));
      const plus = (hat: string) => (row.crafted_hat === hat ? 1 : 0);
      expect(after.get("billed-cap")).toBe(1 + plus("billed-cap"));
      expect(after.get("winter-hat")).toBe(1 + plus("winter-hat"));
      expect([...after.values()].reduce((a, b) => a + b, 0)).toBe(3);

      expect(await stickers(me.id)).toEqual(["hat-craft", `hat-${row.crafted_rarity}`].sort());
    });

    it("goes up a rarity some of the time, and not every time", async () => {
      const me = await citizen();
      const results: boolean[] = [];
      for (let i = 0; i < 40; i++) {
        await give(me.id, "billed-cap", 4);
        const [row] = await craft(me.id, ["billed-cap", "billed-cap", "billed-cap"]);
        results.push(row.upgraded);
      }
      expect(results).toContain(true);
      expect(results).toContain(false);
    });

    it("never burns the last copy, and needs three hats of one rarity below legendary", async () => {
      const me = await citizen();
      for (const hat of COMMONS) await give(me.id, hat, 1);
      await expect(craft(me.id, COMMONS)).rejects.toThrow(/craft_no_spares/);
      expect((await hats(me.id)).map((h) => h.copies)).toEqual([1, 1, 1]);

      await give(me.id, "billed-cap", 5);
      await give(me.id, "ushanka", 2);
      await expect(craft(me.id, ["billed-cap", "billed-cap"])).rejects.toThrow(/craft_needs_three/);
      await expect(craft(me.id, ["billed-cap", "billed-cap", "ushanka"])).rejects.toThrow(/craft_same_rarity/);
      await expect(craft(me.id, ["billed-cap", "billed-cap", "nope"])).rejects.toThrow(/craft_same_rarity/);

      const { HATS } = await import("@/lib/cosmetics/hats");
      const legendary = HATS.find((h) => h.rarity === "legendary")!.id;
      await give(me.id, legendary, 4);
      await expect(craft(me.id, [legendary, legendary, legendary])).rejects.toThrow(/craft_top_rarity/);
      await expect(db.as(null, "select * from craft_hats(array['billed-cap','billed-cap','billed-cap'])")).rejects.toThrow();
    });

    it("is closed with the exchange", async () => {
      const me = await citizen();
      await give(me.id, "billed-cap", 4);
      await withExchangeClosed(async () => {
        await expect(craft(me.id, ["billed-cap", "billed-cap", "billed-cap"])).rejects.toThrow(/feature_disabled/);
      });
    });
  });

  describe("the market", () => {
    const list = async (userId: string, hat: string, price: number) =>
      (await db.as<{ id: string }>(userId, "select list_hat($1, $2) as id", [hat, price]))[0].id;
    const buy = (userId: string, listing: string) => db.as(userId, "select buy_hat($1) as hat", [listing]);
    const withdraw = (userId: string, listing: string) =>
      db.as(userId, "select withdraw_hat_listing($1)", [listing]);

    it("sells a hat for coins: the copy and the coins change hands", async () => {
      const seller = await citizen();
      const buyer = await citizen();
      await give(seller.id, "ushanka", 2);
      await db.admin("update profiles set coins = 100 where id = $1", [buyer.id]);

      const listing = await list(seller.id, "ushanka", 60);
      expect(await hats(seller.id)).toEqual([{ hat: "ushanka", copies: 1, equipped: false }]);
      expect(await db.as(buyer.id, "select hat, price from hat_listings where id = $1", [listing])).toEqual([
        { hat: "ushanka", price: 60 },
      ]);

      expect(await buy(buyer.id, listing)).toEqual([{ hat: "ushanka" }]);
      expect(await coins(buyer.id)).toBe(40);
      expect(await coins(seller.id)).toBe(110);
      expect(await hats(buyer.id)).toEqual([{ hat: "ushanka", copies: 1, equipped: false }]);
      expect(await db.ledger(buyer.id)).toContainEqual([-60, "hat_purchase"]);
      expect(await db.ledger(seller.id)).toContainEqual([60, "hat_sale"]);
      expect(await db.admin("select * from hat_listings where id = $1", [listing])).toEqual([]);
      await expect(buy(buyer.id, listing)).rejects.toThrow(/unknown_listing/);

      expect(await stickers(buyer.id)).toEqual(["hat-buy", "hat-rare"]);
      expect(await stickers(seller.id)).toEqual(["hat-sell"]);
    });

    it("takes a negative price from the seller when listing, and pays it to the buyer", async () => {
      const seller = await citizen();
      const buyer = await citizen();
      await give(seller.id, "billed-cap", 1);
      await db.admin("update profiles set coins = 30 where id = $1", [seller.id]);
      await expect(list(seller.id, "billed-cap", -40)).rejects.toThrow(/insufficient_coins/);
      expect(await hats(seller.id)).toHaveLength(1);

      const listing = await list(seller.id, "billed-cap", -20);
      expect(await coins(seller.id)).toBe(10);
      expect(await hats(seller.id)).toEqual([]);

      await buy(buyer.id, listing);
      expect(await coins(buyer.id)).toBe(70);
      expect(await coins(seller.id)).toBe(10);
      expect(await db.ledger(seller.id)).toContainEqual([-20, "hat_listing"]);
      expect(await db.ledger(buyer.id)).toContainEqual([20, "hat_purchase"]);
      expect(await hats(buyer.id)).toEqual([{ hat: "billed-cap", copies: 1, equipped: false }]);
    });

    it("gives a hat away for nothing", async () => {
      const seller = await citizen();
      const buyer = await citizen();
      await give(seller.id, "fedora", 1);
      const listing = await list(seller.id, "fedora", 0);
      await buy(buyer.id, listing);
      expect(await coins(buyer.id)).toBe(50);
      expect(await coins(seller.id)).toBe(50);
      expect(await hats(buyer.id)).toEqual([{ hat: "fedora", copies: 1, equipped: false }]);
    });

    it("takes the last copy off the seller's head, and gives the copy and the coins back on withdrawal", async () => {
      const seller = await citizen();
      await give(seller.id, "sombrero", 1);
      await db.as(seller.id, "select equip_hat('sombrero')");
      const listing = await list(seller.id, "sombrero", -30);
      expect(await hats(seller.id)).toEqual([]);
      expect(await coins(seller.id)).toBe(20);

      const other = await citizen();
      await expect(withdraw(other.id, listing)).rejects.toThrow(/unknown_listing/);
      await withdraw(seller.id, listing);
      expect(await hats(seller.id)).toEqual([{ hat: "sombrero", copies: 1, equipped: false }]);
      expect(await coins(seller.id)).toBe(50);
    });

    it("lets an admin withdraw any listing, back to its seller", async () => {
      const seller = await citizen();
      const admin = await commissar();
      await give(seller.id, "fedora", 1);
      const listing = await list(seller.id, "fedora", 500);
      await withdraw(admin.id, listing);
      expect(await hats(seller.id)).toEqual([{ hat: "fedora", copies: 1, equipped: false }]);
      expect(await hats(admin.id)).toEqual([]);
    });

    it("refuses what cannot be sold or bought", async () => {
      const seller = await citizen();
      const buyer = await citizen();
      await expect(list(seller.id, "fedora", 10)).rejects.toThrow(/not_owned/);
      await give(seller.id, "fedora", 20);
      await expect(list(seller.id, "fedora", 10001)).rejects.toThrow(/invalid_price/);
      await expect(list(seller.id, "fedora", -1001)).rejects.toThrow(/invalid_price/);
      const listing = await list(seller.id, "fedora", 51);
      await expect(buy(seller.id, listing)).rejects.toThrow(/own_listing/);
      await expect(buy(buyer.id, listing)).rejects.toThrow(/insufficient_coins/);
      expect(await db.admin("select 1 from hat_listings where id = $1", [listing])).toHaveLength(1);
      for (let i = 1; i < 10; i++) await list(seller.id, "fedora", 1);
      await expect(list(seller.id, "fedora", 1)).rejects.toThrow(/too_many_listings/);
      await expect(db.as(null, "select list_hat('fedora', 1)")).rejects.toThrow();
      await expect(
        db.as(seller.id, "insert into hat_listings (seller, hat, price) values ($1, 'fedora', 1)", [seller.id]),
      ).rejects.toThrow();
    });

    it("closes buying and listing with the exchange, but still lets sellers withdraw", async () => {
      const seller = await citizen();
      const buyer = await citizen();
      await give(seller.id, "fedora", 2);
      const listing = await list(seller.id, "fedora", 0);
      await withExchangeClosed(async () => {
        await expect(list(seller.id, "fedora", 0)).rejects.toThrow(/feature_disabled/);
        await expect(buy(buyer.id, listing)).rejects.toThrow(/feature_disabled/);
        await withdraw(seller.id, listing);
      });
      expect(await hats(seller.id)).toEqual([{ hat: "fedora", copies: 2, equipped: false }]);
    });
  });
});

describe("hat finishes", () => {
  type Opened = { hat: string; rarity: string; duplicate: boolean; refund: number; finish: string | null };

  async function openCrates(userId: string, n: number) {
    await db.admin("update profiles set coins = $2 where id = $1", [userId, n * 100]);
    const opened: Opened[] = [];
    for (let i = 0; i < n; i++) opened.push((await db.as<Opened>(userId, "select * from open_crate()"))[0]);
    return opened;
  }

  /** Makes every crate hold a finish, for the length of `run`. */
  async function alwaysFinished(run: () => Promise<void>) {
    await db.admin("update hat_finishes set weight = weight * 100");
    try {
      await run();
    } finally {
      await db.admin("update hat_finishes set weight = weight / 100");
    }
  }

  /** Makes every crate hold a legendary hat, for the length of `run`. */
  async function alwaysLegendary(run: () => Promise<void>) {
    await db.admin("update hat_rarities set weight = weight * 1000 where rarity = 'legendary'");
    try {
      await run();
    } finally {
      await db.admin("update hat_rarities set weight = weight / 1000 where rarity = 'legendary'");
    }
  }

  it("has the site's finishes and odds, about one crate in a hundred together", async () => {
    const { FINISHES, FINISH_ORDER } = await import("@/lib/cosmetics/hats");
    const rows = await db.as<{ id: string; weight: number; dupe_multiplier: number }>(
      null,
      "select id, weight, dupe_multiplier from hat_finishes order by weight desc",
    );
    expect(rows).toEqual(
      FINISH_ORDER.map((id) => ({ id, weight: FINISHES[id].weight, dupe_multiplier: FINISHES[id].dupeMultiplier })),
    );
    expect(rows.reduce((sum, r) => sum + r.weight, 0)).toBeCloseTo(1);
  });

  it("opens mostly plain hats", async () => {
    const me = await citizen();
    const opened = await openCrates(me.id, 20);
    expect(opened.filter((o) => o.finish === null).length).toBeGreaterThanOrEqual(17);
    expect(await db.ledger(me.id)).toContainEqual([-100, "lootbox_purchase"]);
  });

  it("records a new finish, never as a duplicate, and pays more for a repeated one", async () => {
    const me = await citizen();
    await alwaysFinished(async () => {
      // The finishes now reach 100 together: every hat has one.
      const opened = await openCrates(me.id, 30);
      for (const o of opened) expect(o.finish).not.toBeNull();

      const finishes = await db.admin<{ hat: string; finish: string }>(
        "select hat, finish from citizen_hat_finishes where user_id = $1",
        [me.id],
      );
      const seen = new Set<string>();
      for (const o of opened) {
        const key = `${o.hat}/${o.finish}`;
        expect(o.duplicate, key).toBe(seen.has(key));
        if (o.duplicate) {
          const [{ dupe_coins }] = await db.admin<{ dupe_coins: number }>(
            "select dupe_coins from hat_rarities where rarity = $1",
            [o.rarity],
          );
          const [{ dupe_multiplier }] = await db.admin<{ dupe_multiplier: number }>(
            "select dupe_multiplier from hat_finishes where id = $1",
            [o.finish],
          );
          expect(o.refund).toBe(dupe_coins * dupe_multiplier);
        }
        seen.add(key);
      }
      expect(new Set(finishes.map((f) => `${f.hat}/${f.finish}`))).toEqual(seen);
    });
  });

  it("awards a special hat, and doubly so for a legendary one", async () => {
    const me = await citizen();
    await alwaysFinished(async () => {
      await alwaysLegendary(async () => {
        const [opened] = await openCrates(me.id, 1);
        expect(opened.rarity).toBe("legendary");
        expect(opened.finish).not.toBeNull();
      });
    });
    const stickers = (
      await db.admin<{ sticker: string }>("select sticker from citizen_stickers where user_id = $1 order by sticker", [
        me.id,
      ])
    ).map((r) => r.sticker);
    expect(stickers).toEqual(["hat-legendary", "hat-special", "hat-special-legendary"].sort());
  });

  it("opens gifted crates with finishes too", async () => {
    const me = await citizen();
    const admin = await commissar();
    await db.as(admin.id, "select admin_gift_lootboxes($1, 1)", [me.id]);
    const [opened] = await db.as<Opened>(me.id, "select * from open_gift_crate()");
    expect(opened).toHaveProperty("finish");
    await expect(db.as(me.id, "select * from open_gift_crate()")).rejects.toThrow(/no_gift/);
  });

  it("wears a hat with a finish the citizen found for it, and shows others only the worn one", async () => {
    const me = await citizen();
    const other = await citizen();
    await db.admin("insert into citizen_hats (user_id, hat) values ($1, 'fedora'), ($1, 'ushanka')", [me.id]);
    await db.admin("insert into citizen_hat_finishes (user_id, hat, finish) values ($1, 'fedora', 'golden')", [me.id]);

    await expect(db.as(me.id, "select wear_hat('ushanka', 'golden')")).rejects.toThrow(/finish_not_owned/);
    await expect(db.as(me.id, "select wear_hat('fedora', 'official')")).rejects.toThrow(/finish_not_owned/);
    await db.as(me.id, "select wear_hat('fedora', 'golden')");
    expect(await db.as(other.id, "select hat, finish from citizen_hats where user_id = $1", [me.id])).toEqual([
      { hat: "fedora", finish: "golden" },
    ]);
    expect(await db.as(other.id, "select * from citizen_hat_finishes where user_id = $1", [me.id])).toEqual([]);

    await db.as(me.id, "select wear_hat('ushanka')");
    expect(
      await db.admin("select hat, equipped, finish from citizen_hats where user_id = $1 order by hat", [me.id]),
    ).toEqual([
      { hat: "fedora", equipped: false, finish: null },
      { hat: "ushanka", equipped: true, finish: null },
    ]);
    await db.as(me.id, "select wear_hat(null)");
    expect(await db.admin("select 1 from citizen_hats where user_id = $1 and equipped", [me.id])).toEqual([]);
    await expect(
      db.as(me.id, "insert into citizen_hat_finishes (user_id, hat, finish) values ($1, 'ushanka', 'shiny')", [me.id]),
    ).rejects.toThrow();
  });
});

describe("more coins (0033)", () => {
  it("pays 2 coins per new practice puzzle solved, up to 10 a day", async () => {
    const me = await citizen();
    const win = (puzzle: string) =>
      db.admin("select record_practice_win($1, 'quota', $2)", [me.id, puzzle]);
    await win(":en:aaaaaaaa");
    await win(":en:aaaaaaaa");
    expect((await db.profile(me.id)).coins).toBe(52);
    for (let i = 0; i < 8; i++) await win(`:en:bbbbbbb${i}`);
    expect((await db.profile(me.id)).coins).toBe(60);
    const ledger = await db.ledger(me.id);
    expect(ledger.filter(([, reason]) => reason === "practice_reward")).toHaveLength(5);
  });

  it("pays a prize for an ATZAR roll by its tier, on the server only", async () => {
    const me = await citizen();
    const prizes = await db.as<{ tier: string; coins: number }>(null, "select tier, coins from roll_prizes");
    expect(Object.fromEntries(prizes.map((p) => [p.tier, p.coins]))).toEqual({
      trash: 0,
      common: 5,
      uncommon: 10,
      rare: 20,
      epic: 40,
      anomaly: 80,
      mythic: 300,
    });

    expect(await db.admin("select pay_roll_prize($1, 'rare') as paid", [me.id])).toEqual([{ paid: 20 }]);
    expect(await db.admin("select pay_roll_prize($1, 'trash') as paid", [me.id])).toEqual([{ paid: 0 }]);
    expect(await db.ledger(me.id)).toEqual([
      [20, "roll_prize"],
      [50, "signup_bonus"],
    ]);
    await expect(db.admin("select pay_roll_prize($1, 'nonsense')", [me.id])).rejects.toThrow(/unknown_tier/);
    await expect(db.as(me.id, "select pay_roll_prize($1, 'mythic')", [me.id])).rejects.toThrow();
  });

  it("pays less for a roll on average than an extra roll costs", async () => {
    const { ROLL_PRIZES, ROLL_TIER_SHARE } = await import("@/lib/atzar/prizes");
    const average = Object.entries(ROLL_TIER_SHARE).reduce(
      (sum, [tier, share]) => sum + share * ROLL_PRIZES[tier as keyof typeof ROLL_PRIZES],
      0,
    );
    expect(average).toBeGreaterThan(10);
    expect(average).toBeLessThan(20);
    const rows = await db.as<{ tier: string; coins: number }>(null, "select tier, coins from roll_prizes");
    expect(Object.fromEntries(rows.map((r) => [r.tier, r.coins]))).toEqual(ROLL_PRIZES);
  });
});

describe("roll champions (0034)", () => {
  // Every test here settles from a clean slate, since settling remembers the last period paid.
  beforeEach(async () => {
    await db.admin("delete from roll_champions");
  });

  /** A roll at noon in Barcelona, `daysAgo` days ago. */
  async function rollAgo(userId: string, daysAgo: number, score: number) {
    await db.admin(
      `insert into rng_sessions (user_id, score, payload, played_at)
       values ($1, $2, jsonb_build_object('number', $2::int * 7),
               (((now() at time zone 'Europe/Madrid')::date - $3::int)::timestamp + interval '12 hours')
                 at time zone 'Europe/Madrid')`,
      [userId, score, daysAgo],
    );
  }

  const settle = async (userId: string) =>
    (await db.as<{ n: number }>(userId, "select settle_roll_champions() as n"))[0].n;

  it("pays yesterday's best roll 100 coins and last week's 500, once", async () => {
    // Scores far above any other test's rolls, so these citizens win.
    const champion = await citizen();
    const second = await citizen();
    await rollAgo(champion.id, 1, 9_000_000);
    await rollAgo(second.id, 1, 8_000_000);
    await rollAgo(second.id, 0, 9_500_000);

    expect(await settle(second.id)).toBe(2);
    expect(await settle(second.id)).toBe(0);
    const [{ day }] = await db.admin<{ day: string }>(
      "select ((now() at time zone 'Europe/Madrid')::date - 1)::text as day",
    );
    expect(
      await db.admin(
        "select user_id, score, roll, prize from roll_champions where period = 'day' and period_start = $1",
        [day],
      ),
    ).toEqual([{ user_id: champion.id, score: 9_000_000, roll: 63_000_000, prize: 100 }]);
    expect(await db.ledger(champion.id)).toContainEqual([100, "roll_champion"]);
    // Today's roll is not settled until today ends.
    expect(await db.ledger(second.id)).not.toContainEqual([100, "roll_champion"]);

    const [week] = await db.admin<{ user_id: string | null; prize: number }>(
      "select user_id, prize from roll_champions where period = 'week'",
    );
    const lastWeekWinner = await db.admin<{ user_id: string }>(
      `select user_id from rng_sessions
       where played_at >= (date_trunc('week', now() at time zone 'Europe/Madrid') - interval '7 days') at time zone 'Europe/Madrid'
         and played_at < date_trunc('week', now() at time zone 'Europe/Madrid') at time zone 'Europe/Madrid'
         and score is not null
       order by score desc, played_at limit 1`,
    );
    expect(week.user_id).toBe(lastWeekWinner[0]?.user_id ?? null);
    expect(week.prize).toBe(week.user_id ? 500 : 0);
  });

  it("gives a tie to whoever rolled first, and settles the days it missed, a week back at most", async () => {
    const early = await citizen();
    const late = await citizen();
    await rollAgo(early.id, 3, 9_900_000);
    await db.admin(
      `insert into rng_sessions (user_id, score, played_at)
       values ($1, 9900000, (((now() at time zone 'Europe/Madrid')::date - 3)::timestamp + interval '13 hours') at time zone 'Europe/Madrid')`,
      [late.id],
    );
    // As if the days up to five days ago were settled already.
    await db.admin(
      "insert into roll_champions (period, period_start) values ('day', (now() at time zone 'Europe/Madrid')::date - 5)",
    );
    await settle(early.id);

    const days = await db.admin<{ ago: number; user_id: string | null }>(
      `select (now() at time zone 'Europe/Madrid')::date - period_start as ago, user_id
       from roll_champions where period = 'day' order by period_start`,
    );
    expect(days.map((d) => d.ago)).toEqual([5, 4, 3, 2, 1]);
    expect(days.find((d) => d.ago === 3)!.user_id).toBe(early.id);
    expect(await db.ledger(late.id)).not.toContainEqual([100, "roll_champion"]);
  });

  it("lets citizens see the champions, but not write them", async () => {
    const me = await citizen();
    await settle(me.id);
    expect((await db.as(me.id, "select * from roll_champions")).length).toBeGreaterThan(0);
    await expect(
      db.as(me.id, "insert into roll_champions (period, period_start) values ('day', '2000-01-01')"),
    ).rejects.toThrow();
    await expect(db.as(null, "select settle_roll_champions()")).rejects.toThrow();
  });
});

describe("rigged rolls (0035)", () => {
  const take = (userId: string) =>
    db.admin<{ roll_number: number; message: string }>("select * from take_rigged_roll($1)", [userId]);

  it("lets an admin set a citizen's next roll and message, used once", async () => {
    const admin = await commissar();
    const me = await citizen();
    await db.as(admin.id, "select admin_rig_roll($1, 777777, '  The Party smiles on you.  ')", [me.id]);
    // A second one replaces the first.
    await db.as(admin.id, "select admin_rig_roll($1, 123, 'Better luck next time.')", [me.id]);

    expect(await take(me.id)).toEqual([{ roll_number: 123, message: "Better luck next time." }]);
    expect(await take(me.id)).toEqual([]);
    expect(await db.as(admin.id, "select roll_number, used_at is not null as used from rigged_rolls where user_id = $1", [me.id])).toEqual([
      { roll_number: 123, used: true },
    ]);
    // Nothing reaches the rolls, the ledger or the streak.
    expect(await db.admin("select 1 from rng_sessions where user_id = $1", [me.id])).toEqual([]);
    expect(await db.ledger(me.id)).toEqual([[50, "signup_bonus"]]);
    expect(await db.admin("select 1 from activity_days where user_id = $1", [me.id])).toEqual([]);
  });

  it("can be called off before it is rolled", async () => {
    const admin = await commissar();
    const me = await citizen();
    await db.as(admin.id, "select admin_rig_roll($1, 5, 'Hm.')", [me.id]);
    await db.as(admin.id, "select admin_cancel_rigged_roll($1)", [me.id]);
    expect(await take(me.id)).toEqual([]);
  });

  it("is for admins only, kept from the citizen, and checks the number and message", async () => {
    const admin = await commissar();
    const me = await citizen();
    await expect(db.as(me.id, "select admin_rig_roll($1, 5, 'Mine')", [me.id])).rejects.toThrow(/Commissariat/);
    await expect(db.as(me.id, "select admin_cancel_rigged_roll($1)", [me.id])).rejects.toThrow(/Commissariat/);
    await expect(db.as(me.id, "select * from take_rigged_roll($1)", [me.id])).rejects.toThrow();
    await expect(db.as(admin.id, "select admin_rig_roll($1, 1000000, 'x')", [me.id])).rejects.toThrow(/invalid_number/);
    await expect(db.as(admin.id, "select admin_rig_roll($1, -1, 'x')", [me.id])).rejects.toThrow(/invalid_number/);
    await expect(db.as(admin.id, "select admin_rig_roll($1, 5, '   ')", [me.id])).rejects.toThrow(/invalid_message/);
    await expect(
      db.as(admin.id, "select admin_rig_roll($1, 5, $2)", [me.id, "x".repeat(281)]),
    ).rejects.toThrow(/invalid_message/);
    await expect(db.as(admin.id, "select admin_rig_roll($1, 5, 'x')", [crypto.randomUUID()])).rejects.toThrow(
      /unknown_citizen/,
    );

    await db.as(admin.id, "select admin_rig_roll($1, 5, 'Surprise')", [me.id]);
    expect(await db.as(me.id, "select * from rigged_rolls")).toEqual([]);
  });
});

describe("market api keys (0036)", () => {
  const sha256 = async (token: string) => {
    const { createHash } = await import("node:crypto");
    return createHash("sha256").update(token).digest("hex");
  };
  const use = (hash: string) =>
    db.admin<{ key_id: string; user_id: string; can_trade: boolean; rate_limited: boolean }>(
      "select * from api_key_use($1)",
      [hash],
    );

  it("makes a key shown once, keeps only its hash, and finds its owner by it", async () => {
    const me = await citizen();
    const [made] = await db.as<{ id: string; token: string }>(me.id, "select * from create_api_key('  My bot ', true)");
    expect(made.token).toMatch(/^dpra_[0-9a-f]{64}$/);

    const [row] = await db.as<Record<string, unknown>>(me.id, "select * from api_keys");
    expect(row).toMatchObject({ id: made.id, name: "My bot", prefix: made.token.slice(0, 11), can_trade: true });
    expect(row.key_hash).toBe(await sha256(made.token));
    expect(JSON.stringify(row)).not.toContain(made.token);

    expect(await use(await sha256(made.token))).toEqual([
      { key_id: made.id, user_id: me.id, can_trade: true, rate_limited: false },
    ]);
    expect(await use(await sha256("dpra_nope"))).toEqual([]);
  });

  it("allows 60 requests a minute for each key", async () => {
    const me = await citizen();
    const [made] = await db.as<{ token: string }>(me.id, "select * from create_api_key('Busy', false)");
    const hash = await sha256(made.token);
    for (let i = 0; i < 59; i += 1) await use(hash);
    expect((await use(hash))[0].rate_limited).toBe(false);
    expect((await use(hash))[0].rate_limited).toBe(true);
    await db.admin("update api_keys set window_start = window_start - interval '1 minute'");
    expect((await use(hash))[0].rate_limited).toBe(false);
  });

  it("keeps keys to their owner, five at most, and deletes them", async () => {
    const me = await citizen();
    const other = await citizen();
    for (let i = 0; i < 5; i += 1) await db.as(me.id, "select * from create_api_key($1)", [`Bot ${i}`]);
    await expect(db.as(me.id, "select * from create_api_key('Sixth')")).rejects.toThrow(/too_many_keys/);
    await expect(db.as(me.id, "select * from create_api_key('   ')")).rejects.toThrow(/invalid_name/);
    await expect(db.as(null, "select * from create_api_key('Anon')")).rejects.toThrow();
    await expect(db.as(me.id, "select * from api_key_use('x')")).rejects.toThrow();
    expect(await db.as(other.id, "select * from api_keys")).toEqual([]);

    const [first] = await db.as<{ id: string }>(me.id, "select id from api_keys order by created_at limit 1");
    await db.as(other.id, "select delete_api_key($1)", [first.id]);
    expect(await db.as(me.id, "select count(*)::int as n from api_keys")).toEqual([{ n: 5 }]);
    await db.as(me.id, "select delete_api_key($1)", [first.id]);
    expect(await db.as(me.id, "select count(*)::int as n from api_keys")).toEqual([{ n: 4 }]);
  });

  it("trades for a key's owner with the same rules, from the server only", async () => {
    const me = await citizen();
    await db.admin("update profiles set coins = 5000 where id = $1", [me.id]);
    const [bought] = await db.admin<{ bought: number; paid: number }>("select * from market_buy_for($1, 'plty', 10)", [me.id]);
    expect(bought.bought).toBe(10);
    const [sold] = await db.admin<{ sold: number }>("select * from market_sell_for($1, 'PLTY', 4)", [me.id]);
    expect(sold.sold).toBe(4);
    expect(await db.admin("select shares from market_holdings where user_id = $1", [me.id])).toEqual([{ shares: 6 }]);
    await expect(db.admin("select * from market_sell_for($1, 'PLTY', 7)", [me.id])).rejects.toThrow(/not_enough_shares/);
    await expect(db.as(me.id, "select * from market_buy_for($1, 'PLTY', 1)", [me.id])).rejects.toThrow();
    await expect(db.as(me.id, "select * from market_sell_for($1, 'PLTY', 1)", [me.id])).rejects.toThrow();

    await db.admin("update feature_switches set enabled = false where feature = 'market'");
    await expect(db.admin("select * from market_buy_for($1, 'PLTY', 1)", [me.id])).rejects.toThrow(/feature_disabled/);
    await db.admin("update feature_switches set enabled = true where feature = 'market'");
  });
});

describe("general proposals (0037)", () => {
  async function propose(userId: string, category = "game", title = "Chess with dice") {
    const [row] = await db.as<{ id: string; status: string }>(
      userId,
      "insert into proposals (user_id, category, title, description) values ($1, $2, $3, 'Roll to see which piece moves.') returning id, status",
      [userId, category, title],
    );
    return row;
  }

  it("lets a citizen propose anything, which waits for review", async () => {
    const me = await citizen();
    expect((await propose(me.id)).status).toBe("pending");
    expect(await db.as(me.id, "select category, title, status, reward from proposals")).toEqual([
      { category: "game", title: "Chess with dice", status: "pending", reward: null },
    ]);
  });

  it("refuses proposals in someone else's name, reviewed, rewarded, of an unknown kind, or too many", async () => {
    const me = await citizen();
    const other = await citizen();
    const insert = (sql: string, params: unknown[]) => db.as(me.id, sql, params);
    await expect(
      insert("insert into proposals (user_id, category, title, description) values ($1, 'game', 'x', 'y')", [other.id]),
    ).rejects.toThrow();
    await expect(
      insert("insert into proposals (user_id, category, title, description, status) values ($1, 'game', 'x', 'y', 'accepted')", [me.id]),
    ).rejects.toThrow();
    await expect(
      insert(
        "insert into proposals (user_id, category, title, description, reward, rewarded_at) values ($1, 'game', 'x', 'y', 100, now())",
        [me.id],
      ),
    ).rejects.toThrow();
    await expect(propose(me.id, "weather")).rejects.toThrow();
    await expect(
      insert("insert into proposals (user_id, category, title, description) values ($1, 'game', '  ', 'y')", [me.id]),
    ).rejects.toThrow();
    for (let i = 0; i < 5; i += 1) await propose(me.id, "other", `Idea ${i}`);
    await expect(propose(me.id)).rejects.toThrow(/too_many_pending/);
  });

  it("keeps proposals to their citizen and the admins, and lets a citizen withdraw only a pending one", async () => {
    const admin = await commissar();
    const me = await citizen();
    const other = await citizen();
    const mine = await propose(me.id);
    const reviewed = await propose(me.id, "feature", "Dark mode");
    expect(await db.as(other.id, "select * from proposals")).toEqual([]);
    expect(await db.as(admin.id, "select id from proposals where user_id = $1", [me.id])).toHaveLength(2);

    await db.as(admin.id, "select review_proposal($1, 'accepted')", [reviewed.id]);
    await db.as(other.id, "delete from proposals where id = $1", [mine.id]);
    await db.as(me.id, "delete from proposals where id = $1", [reviewed.id]);
    expect(await db.as<{ id: string }>(me.id, "select id from proposals order by created_at")).toHaveLength(2);
    await db.as(me.id, "delete from proposals where id = $1", [mine.id]);
    expect(await db.as<{ id: string }>(me.id, "select id from proposals")).toEqual([{ id: reviewed.id }]);
    await expect(db.as(me.id, "update proposals set status = 'implemented'")).resolves.toBeDefined();
    expect(await db.as(me.id, "select status from proposals")).toEqual([{ status: "accepted" }]);
  });

  it("lets admins approve, reject, reopen and mark implemented, and no one else", async () => {
    const admin = await commissar();
    const me = await citizen();
    const { id } = await propose(me.id);
    await expect(db.as(me.id, "select review_proposal($1, 'accepted')", [id])).rejects.toThrow(/Commissariat/);
    for (const verdict of ["accepted", "rejected", "implemented"]) {
      await db.as(admin.id, "select review_proposal($1, $2)", [id, verdict]);
      expect(await db.admin("select status, reviewed_by from proposals where id = $1", [id])).toEqual([
        { status: verdict, reviewed_by: admin.id },
      ]);
    }
    await db.as(admin.id, "select review_proposal($1, 'pending')", [id]);
    expect(await db.admin("select status, reviewed_by, reviewed_at from proposals where id = $1", [id])).toEqual([
      { status: "pending", reviewed_by: null, reviewed_at: null },
    ]);
    await expect(db.as(admin.id, "select review_proposal($1, 'maybe')", [id])).rejects.toThrow(/invalid_verdict/);
    await expect(db.as(admin.id, "select review_proposal($1, 'accepted')", [crypto.randomUUID()])).rejects.toThrow(
      /unknown_proposal/,
    );
  });

  it("rewards an implemented proposal with coins, once", async () => {
    const admin = await commissar();
    const me = await citizen();
    const { id } = await propose(me.id);
    const before = (await db.profile(me.id)).coins;

    await db.as(admin.id, "select reward_proposal($1, 250)", [id]);
    expect((await db.profile(me.id)).coins).toBe(before + 250);
    expect(await db.ledger(me.id)).toContainEqual([250, "proposal_reward"]);
    expect(await db.admin("select note, created_by from coin_transactions where reason = 'proposal_reward'")).toEqual([
      { note: "Chess with dice", created_by: admin.id },
    ]);
    expect(await db.as(me.id, "select status, reward, rewarded_by from proposals")).toEqual([
      { status: "implemented", reward: 250, rewarded_by: admin.id },
    ]);

    await expect(db.as(admin.id, "select reward_proposal($1, 250)", [id])).rejects.toThrow(/already_rewarded/);
    for (const verdict of ["pending", "accepted", "rejected"]) {
      await expect(db.as(admin.id, "select review_proposal($1, $2)", [id, verdict])).rejects.toThrow(/already_rewarded/);
    }
    expect((await db.profile(me.id)).coins).toBe(before + 250);
  });

  it("refuses a reward from a citizen, of a bad amount, or for an admin's own proposal", async () => {
    const admin = await commissar();
    const me = await citizen();
    const { id } = await propose(me.id);
    await expect(db.as(me.id, "select reward_proposal($1, 100)", [id])).rejects.toThrow(/Commissariat/);
    for (const coins of [0, -5, 10001]) {
      await expect(db.as(admin.id, "select reward_proposal($1, $2)", [id, coins])).rejects.toThrow(/invalid_reward/);
    }
    const own = await propose(admin.id);
    await expect(db.as(admin.id, "select reward_proposal($1, 100)", [own.id])).rejects.toThrow(/own_proposal/);
  });
});
