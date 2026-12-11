import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/** The hat each of these citizens is wearing, by their id. */
export async function wornHats(supabase: SupabaseClient<Database>, userIds: string[]) {
  const worn = new Map<string, string>();
  if (userIds.length === 0) return worn;
  const { data } = await supabase
    .from("citizen_hats")
    .select("user_id, hat")
    .eq("equipped", true)
    .in("user_id", userIds);
  for (const row of data ?? []) worn.set(row.user_id, row.hat);
  return worn;
}
