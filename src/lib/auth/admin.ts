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
 * Two paths, chosen by whether `password` is given:
 * - `password` provided: `auth.admin.createUser` sets a real,
 *   immediately-usable password and sends no email. Used by test/seed
 *   callers that need to sign in deterministically.
 * - `password` omitted: `auth.admin.inviteUserByEmail` sends Supabase's
 *   real invite/set-password email and leaves the recipient to set their
 *   own password. `inviteUserByEmail`'s own `data` option only writes
 *   `user_metadata` (confirmed from `@supabase/auth-js`'s
 *   `GoTrueAdminApi.d.ts`), so the role is applied afterward via a
 *   separate `updateUserById({ app_metadata })` call — never via `data`.
 *   Used by the real staff/admin invite flow (Task 9).
 *
 * The Auth-side write(s) and the Prisma `users` row are not a single
 * database transaction — they're two different systems — so this throws if
 * any step fails. If the `users` row insert fails after the Auth user was
 * already created (or if setting `app_metadata` after an invite fails),
 * the just-created Auth user is deleted so no orphaned, profile-less auth
 * account is left behind.
 */
export async function createUserWithRole(params: {
  email: string;
  name: string;
  role: UserRole;
  password?: string;
}): Promise<{ id: string }> {
  const supabaseAdmin = createAdminClient();

  let authUserId: string;

  if (params.password) {
    const { data, error } = await supabaseAdmin.auth.admin.createUser({
      email: params.email,
      password: params.password,
      email_confirm: true,
      app_metadata: { role: params.role },
    });

    if (error || !data.user) {
      throw new Error(
        `Failed to create auth user: ${error?.message ?? "unknown error"}`
      );
    }

    authUserId = data.user.id;
  } else {
    const { data, error } = await supabaseAdmin.auth.admin.inviteUserByEmail(
      params.email,
      {
        redirectTo: `${process.env.NEXT_PUBLIC_SITE_URL}/auth/callback`,
      }
    );

    if (error || !data.user) {
      throw new Error(
        `Failed to invite auth user: ${error?.message ?? "unknown error"}`
      );
    }

    authUserId = data.user.id;

    // inviteUserByEmail's `data` option only sets user_metadata, so the
    // role must be set separately on app_metadata.
    const { error: updateError } = await supabaseAdmin.auth.admin.updateUserById(
      authUserId,
      { app_metadata: { role: params.role } }
    );

    if (updateError) {
      await supabaseAdmin.auth.admin.deleteUser(authUserId);
      throw new Error(
        `Failed to set role metadata on invited user: ${updateError.message}`
      );
    }
  }

  try {
    await prisma.user.create({
      data: {
        id: authUserId,
        name: params.name,
        email: params.email,
        role: params.role,
        accountStatus: params.password ? "active" : "invited",
        // Staff need a populated Trip Managers card from the moment they're
        // invited — `region`/`rating` are left `null` (unchanged) since
        // those are genuinely unknown until the staff member sets them,
        // but `capacity`/`status` have sensible real-invite defaults.
        ...(params.role === "staff" ? { capacity: 5, status: "Online" } : {}),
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

/**
 * Deletes a Supabase Auth user by id. Throws if Supabase returns an error —
 * except when the error means the Auth user is already gone (`status === 404`
 * or `code === "user_not_found"`), which is treated as success rather than
 * failure. This makes the whole `deleteUser` action retryable: if a previous
 * attempt already deleted the Auth user but failed on the later Prisma
 * delete, calling this again for the same id must not itself throw, or the
 * Prisma row could never be retried/deleted.
 */
export async function deleteUserAccount(authUserId: string): Promise<void> {
  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.auth.admin.deleteUser(authUserId);

  if (error && error.status !== 404 && error.code !== "user_not_found") {
    throw new Error(`Failed to delete auth user: ${error.message}`);
  }
}

/**
 * Updates the email of a Supabase Auth user. Throws if Supabase returns an error.
 */
export async function updateUserEmail(
  authUserId: string,
  email: string
): Promise<void> {
  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.auth.admin.updateUserById(authUserId, {
    email,
  });

  if (error) {
    throw new Error(`Failed to update auth user email: ${error.message}`);
  }
}

/**
 * Bans a Supabase Auth user for ~10 years (Supabase has no permanent ban —
 * `"87600h"` is the longest practical duration), used as the login-side
 * half of soft-deleting a user. Throws if Supabase returns an error.
 */
export async function banUserAccount(authUserId: string): Promise<void> {
  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.auth.admin.updateUserById(authUserId, {
    ban_duration: "87600h",
  });

  if (error) {
    throw new Error(`Failed to ban auth user: ${error.message}`);
  }
}

/**
 * Reverses `banUserAccount`, used when restoring a soft-deleted user.
 * Throws if Supabase returns an error.
 */
export async function unbanUserAccount(authUserId: string): Promise<void> {
  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.auth.admin.updateUserById(authUserId, {
    ban_duration: "none",
  });

  if (error) {
    throw new Error(`Failed to unban auth user: ${error.message}`);
  }
}

/**
 * Sets `app_metadata.role` on a Supabase Auth user, using the service-role
 * client (the public client can never write `app_metadata`). Used by the
 * customer self-registration flow: after email-OTP verification confirms
 * the Auth user, this is what makes `getSessionRole` recognize them — the
 * same two-step "create/confirm first, stamp the role after" shape already
 * used by `createUserWithRole`'s invite path above.
 */
export async function setUserRole(
  authUserId: string,
  role: UserRole
): Promise<void> {
  const supabaseAdmin = createAdminClient();
  const { error } = await supabaseAdmin.auth.admin.updateUserById(authUserId, {
    app_metadata: { role },
  });

  if (error) {
    throw new Error(`Failed to set role metadata: ${error.message}`);
  }
}
