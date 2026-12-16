import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { apiError, withBot } from "@/lib/api/bot";

/** GET /api/v1/me — the key's citizen, their coins, and what the key may do. */
export async function GET(request: NextRequest) {
  return withBot(request, async (bot) => {
    const [{ data: profile }, { data: key }] = await Promise.all([
      bot.admin.from("profiles").select("username, coins").eq("id", bot.userId).single(),
      bot.admin.from("api_keys").select("name, prefix, can_trade").eq("id", bot.keyId).single(),
    ]);
    if (!profile || !key) return apiError("failed");
    return NextResponse.json({
      username: profile.username,
      coins: profile.coins,
      key: { name: key.name, prefix: key.prefix, can_trade: key.can_trade },
    });
  });
}
