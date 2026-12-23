import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { cache } from "react";
import type { Database } from "@/types/database";

export async function createClient() {
  const cookieStore = await cookies();

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // Called from a Server Component without a mutable response —
            // middleware already refreshes the session, so this is safe to ignore.
          }
        },
      },
    }
  );
}

/**
 * auth.getUser() re-validates the session against Supabase's own Auth
 * server — a real network round trip, not just a cookie read. The header
 * and most pages each ask for the current user independently, which used to
 * mean paying for that round trip twice (or more) on a single navigation.
 * `cache()` memoizes this per request, so only the first call anywhere in
 * the render actually hits the network; everything after it in the same
 * request reads the already-settled result.
 */
export const getAuthUser = cache(async () => (await createClient()).auth.getUser());
