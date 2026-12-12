import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";

/** Event kind → the address of the real case it is based on. */
export async function eventReferences(supabase: SupabaseClient<Database>) {
  const { data } = await supabase.from("market_event_kinds").select("id, reference");
  return Object.fromEntries((data ?? []).map((row) => [row.id, row.reference]));
}

/** The citizen's coins and shares, or null for a visitor. */
export async function citizenAccount(supabase: SupabaseClient<Database>, userId: string | undefined) {
  if (!userId) return null;
  const [{ data: profile }, { data: holdings }] = await Promise.all([
    supabase.from("profiles").select("coins").eq("id", userId).single(),
    supabase.from("market_holdings").select("symbol, shares, cost").eq("user_id", userId),
  ]);
  return {
    coins: profile?.coins ?? 0,
    holdings: (holdings ?? []).map((row) => ({ symbol: row.symbol, shares: row.shares, cost: Number(row.cost) })),
  };
}
