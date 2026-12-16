"use server";

import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionRole, ROLE_HOME_PATH } from "@/lib/auth/roles";
import { markAccountActive } from "@/lib/auth/account-status";

/**
 * Completes the invite-accept flow: sets the password on the session
 * established by `/auth/callback`'s code exchange, then flips
 * `accountStatus` to `"active"` — this is that flip's primary trigger
 * point (see `signIn`'s defensive backstop for the only other caller).
 *
 * On success this redirects and never returns (redirect() throws). On
 * failure it returns an error for the caller to display, without
 * redirecting.
 */
export async function setPassword(
  formData: FormData
): Promise<{ error: string } | never> {
  const password = String(formData.get("password") ?? "");

  const supabase = await createServerSupabaseClient();

  const { error } = await supabase.auth.updateUser({ password });

  if (error) {
    return { error: "Could not set password. Try again." };
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();
  const role = await getSessionRole(supabase);

  if (!role) {
    // A session exists (the password update above succeeded) but no
    // resolvable role — shouldn't normally happen, but must not crash.
    return { error: "Something went wrong. Contact support." };
  }

  if (user) {
    await markAccountActive(user.id);
  }

  redirect(ROLE_HOME_PATH[role]);
}
