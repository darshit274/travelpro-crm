"use server";

import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionRole, ROLE_HOME_PATH } from "@/lib/auth/roles";
import { markAccountActive } from "@/lib/auth/account-status";

/**
 * Plain email+password sign-in. No role selector is accepted here — the
 * role is never client-supplied; it comes only from `app_metadata.role` on
 * the authenticated Supabase user, via `getSessionRole`.
 *
 * On success this redirects and never returns (redirect() throws). On
 * failure it returns an error for the caller to display, without
 * redirecting.
 */
export async function signIn(
  formData: FormData
): Promise<{ error: string } | never> {
  const email = String(formData.get("email") ?? "");
  const password = String(formData.get("password") ?? "");

  const supabase = await createServerSupabaseClient();

  const { data: signInData, error: signInError } =
    await supabase.auth.signInWithPassword({
      email,
      password,
    });

  if (signInError) {
    return { error: "Invalid email or password." };
  }

  const role = await getSessionRole(supabase);

  if (!role) {
    // signInWithPassword succeeded (a live session cookie is now set) but
    // the account has no valid app_metadata.role — a role-less or
    // corrupted account. Sign out before returning the error so no
    // authenticated-but-roleless session is left dangling.
    await supabase.auth.signOut();
    return { error: "Invalid email or password." };
  }

  // Defensive backstop: an invited user can't normally reach here (they have
  // no password until Task 2's /set-password flow, which is the primary
  // place this flip fires). This only covers an edge case, e.g. an operator
  // manually setting a password through the Supabase dashboard.
  if (signInData.user) {
    await markAccountActive(signInData.user.id);
  }

  redirect(ROLE_HOME_PATH[role]);
}
