"use server";

import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * Completes the forgot-password flow: sets the new password on the
 * session established by the emailed reset link, then sends the user
 * back to sign in with it. Unlike `set-password`'s invite-accept flow,
 * this never auto-routes into a portal — the reset link's session is
 * meant only to authorize the password change, not a full sign-in.
 *
 * On success this redirects and never returns (redirect() throws). On
 * failure it returns an error for the caller to display, without
 * redirecting.
 */
export async function submitNewPassword(
  password: string
): Promise<{ error: string } | never> {
  const supabase = await createServerSupabaseClient();

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    return { error: "Could not reset password. Try again." };
  }

  redirect("/login");
}
