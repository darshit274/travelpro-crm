"use server";

import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";

/**
 * Ends the current session and sends the user back to `/login`.
 *
 * Used as a form action from `PortalShell` so every portal has a real
 * sign-out control, not just an importable function.
 */
export async function signOut(): Promise<never> {
  const supabase = await createServerSupabaseClient();
  await supabase.auth.signOut();
  redirect("/login");
}
