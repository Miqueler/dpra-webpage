import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { isFinish, type WornHat } from "./hats";

/** The hat each of these citizens is wearing, with its finish, by their id. */
export async function wornHats(supabase: SupabaseClient<Database>, userIds: string[]) {
  const worn = new Map<string, WornHat>();
  if (userIds.length === 0) return worn;
  const { data } = await supabase
    .from("citizen_hats")
    .select("user_id, hat, finish")
    .eq("equipped", true)
    .in("user_id", userIds);
  for (const row of data ?? []) worn.set(row.user_id, { hat: row.hat, finish: isFinish(row.finish) ? row.finish : null });
  return worn;
}
