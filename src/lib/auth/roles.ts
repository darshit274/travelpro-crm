import type { SupabaseClient, User } from "@supabase/supabase-js";

export type UserRole = "admin" | "staff" | "customer";

export const ROLE_HOME_PATH: Record<UserRole, string> = {
  admin: "/admin/overview",
  staff: "/staff/my-trips",
  customer: "/customer/my-trip",
};

const VALID_ROLES = new Set<string>(["admin", "staff", "customer"]);

function resolveRole(user: User): UserRole | null {
  const role = user.app_metadata?.role;
  return typeof role === "string" && VALID_ROLES.has(role) ? (role as UserRole) : null;
}

/**
 * Resolves the signed-in user and their role from a single `auth.getUser()`
 * call. Callers that need both (every action's "caller" resolver — they
 * check the role, then need the user's id/email for the mutation and audit
 * log) should use this instead of calling `getSessionRole` and then
 * `auth.getUser()` separately, which paid for the same network round trip
 * to Supabase's Auth server twice.
 */
export async function getSessionUser(
  supabase: SupabaseClient
): Promise<{ user: User; role: UserRole | null } | null> {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) return null;

  return { user, role: resolveRole(user) };
}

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
  const session = await getSessionUser(supabase);
  return session?.role ?? null;
}
