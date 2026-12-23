import "server-only";
import { redirect } from "@/i18n/navigation";
import { createClient, getAuthUser } from "@/lib/supabase/server";

/**
 * The signed-in admin and a client acting as them. Anyone else is sent to the
 * home page. Every admin page calls it: the database functions check too, but
 * nobody else should see the pages at all.
 */
export async function requireAdmin(locale: string) {
  const supabase = await createClient();
  const { data: auth } = await getAuthUser();
  if (!auth.user) redirect({ href: "/", locale });

  const { data: profile } = await supabase.from("profiles").select("*").eq("id", auth.user!.id).single();
  if (!profile || !profile.is_admin) redirect({ href: "/", locale });

  return { supabase, profile: profile! };
}
