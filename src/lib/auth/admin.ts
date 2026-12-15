import { createClient } from "@supabase/supabase-js";
import { prisma } from "@/lib/prisma";
import type { UserRole } from "@/lib/auth/roles";

/**
 * Service-role Supabase client for admin-only operations (creating/deleting
 * auth users). Must never be exposed to the browser — this module is
 * server-only and relies on `SUPABASE_SERVICE_ROLE_KEY`.
 */
function createAdminClient() {
  return createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}

/**
 * Creates a Supabase Auth user and the matching `users` profile row.
 *
 * The role is set via `app_metadata.role` on the Auth user (never
 * `user_metadata`, which the user could edit themselves) so that
 * `getSessionRole` sees the correct, server-controlled role.
 *
 * The two writes (Auth user, then Prisma `users` row) are not a single
 * database transaction — they're two different systems — so this throws if
 * either step fails. If the `users` row insert fails after the Auth user
 * was already created, the just-created Auth user is deleted so no
 * orphaned, profile-less auth account is left behind.
 */
export async function createUserWithRole(params: {
  email: string;
  name: string;
  role: UserRole;
}): Promise<{ id: string }> {
  const supabaseAdmin = createAdminClient();

  const { data, error } = await supabaseAdmin.auth.admin.createUser({
    email: params.email,
    email_confirm: false,
    app_metadata: { role: params.role },
  });

  if (error || !data.user) {
    throw new Error(
      `Failed to create auth user: ${error?.message ?? "unknown error"}`
    );
  }

  const authUserId = data.user.id;

  try {
    await prisma.user.create({
      data: {
        id: authUserId,
        name: params.name,
        email: params.email,
        role: params.role,
      },
    });
  } catch (profileError) {
    // Roll back the orphaned auth user so a failed profile insert never
    // leaves a half-created account behind.
    await supabaseAdmin.auth.admin.deleteUser(authUserId);
    throw profileError;
  }

  return { id: authUserId };
}
