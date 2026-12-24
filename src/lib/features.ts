import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Feature } from "@/types/database";

/** The parts of the site the Commissariat can close, in the order the admin page lists them. */
export const FEATURES = [
  "newspeak",
  "interrogation",
  "quota",
  "shop",
  "lootboxes",
  "gifting",
  "daily_bonus",
  "market",
  "hat_exchange",
  "api",
] as const satisfies readonly Feature[];

/** The message a database function raises when its feature is closed. */
export const FEATURE_DISABLED = "feature_disabled";

/**
 * Whether a feature is open. Only an explicit "closed" closes it: if the
 * switch cannot be read, the feature stays open rather than breaking.
 */
export async function featureOpen(supabase: SupabaseClient<Database>, feature: Feature) {
  const { data } = await supabase.rpc("feature_enabled", { feature_name: feature });
  return data !== false;
}

/** Every feature that is closed right now. */
export async function closedFeatures(supabase: SupabaseClient<Database>): Promise<Set<Feature>> {
  const { data } = await supabase.from("feature_switches").select("feature, enabled");
  return new Set((data ?? []).filter((row) => !row.enabled).map((row) => row.feature));
}
