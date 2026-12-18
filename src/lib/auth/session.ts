import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * Resolves the signed-in user's id for a portal page (customer or staff).
 * `src/app/(portal)/layout.tsx` and `src/middleware.ts` already guarantee
 * a session exists, with the right role, before any portal page renders —
 * this is a thin convenience wrapper for Prisma queries scoped to "my own
 * data", not an auth boundary of its own, so the `null` case below is a
 * defensive fallback rather than this function's real gate.
 */
export async function getSessionUserId(): Promise<string | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}
