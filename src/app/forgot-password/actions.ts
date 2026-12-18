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
    redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/reset-password`,
  });

  return { success: true };
}
