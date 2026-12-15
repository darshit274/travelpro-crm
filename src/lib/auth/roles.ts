import type { SupabaseClient } from "@supabase/supabase-js";

export type UserRole = "admin" | "staff" | "customer";

export const ROLE_HOME_PATH: Record<UserRole, string> = {
  admin: "/admin/overview",
  staff: "/staff/my-trips",
  customer: "/customer/my-trip",
};

const VALID_ROLES = new Set<string>(["admin", "staff", "customer"]);

/**
 * Reads the signed-in user's role from `app_metadata.role`.
 *
 * `app_metadata` is server-controlled and cannot be edited by the user
 * themselves, unlike `user_metadata`. Reading from `user_metadata` here
 * would let a customer grant themselves staff/admin access, so this must
 * never fall back to it.
 */
export async function getSessionRole(
  supabase: SupabaseClient
): Promise<UserRole | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  const role = user.app_metadata?.role;
  if (typeof role === "string" && VALID_ROLES.has(role)) {
    return role as UserRole;
  }

  return null;
}
