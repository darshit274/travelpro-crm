import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * Resolves the signed-in customer's user id for a customer portal page.
 * `src/app/(portal)/layout.tsx` already guarantees a session exists before
 * any portal page renders, so the `null` case here is a defensive
 * fallback (mirroring that layout's own framing), not this function's
 * real auth boundary.
 */
export async function getCustomerUserId(): Promise<string | null> {
  const supabase = await createServerSupabaseClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}
