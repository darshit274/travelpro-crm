"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * Always returns a generic success message, never revealing whether the
 * email matched an account — Supabase's own `resetPasswordForEmail`
 * behaves the same way, so this mirrors it rather than introducing a new
 * enumeration vector.
 */
export async function requestPasswordReset(
  email: string
): Promise<{ success: true }> {
  const supabase = await createServerSupabaseClient();

  await supabase.auth.resetPasswordForEmail(email, {
    // Routed through /auth/callback, not straight to /reset-password:
    // Supabase's recovery link uses the PKCE `code` flow, and
    // /auth/callback is the only route that exchanges it for a session
    // (via exchangeCodeForSession) before handing off to `next`.
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback?next=${encodeURIComponent("/reset-password")}`,
  });

  return { success: true };
}
