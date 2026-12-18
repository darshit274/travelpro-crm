"use server";

import { redirect } from "next/navigation";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { setUserRole, deleteUserAccount } from "@/lib/auth/admin";
import { ROLE_HOME_PATH } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";

/**
 * Customer self-registration, step 1: collects name/phone/email/password
 * and starts Supabase's own email-OTP signup flow (`auth.signUp`). No
 * `User` row and no `app_metadata.role` are written yet — those only
 * happen once `verifyRegistrationOtp` confirms the 6-digit code, so an
 * email that's never verified never becomes a real account. `name`/`phone`
 * are carried through as `user_metadata` on the (still-unconfirmed) Auth
 * user and read back in step 2 — there is nowhere else to stash them
 * between the two steps.
 *
 * Staff/admin accounts are never created this way — this module only ever
 * writes `role: "customer"`; invite-only account creation for staff/admin
 * stays in `src/lib/auth/admin.ts`'s `createUserWithRole`.
 */
export async function startRegistration(
  formData: FormData
): Promise<{ error: string } | { success: true }> {
  const name = String(formData.get("name") ?? "").trim();
  const phone = String(formData.get("phone") ?? "").trim();
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");

  if (!name || !email || !password) {
    return { error: "Name, email, and password are required." };
  }

  if (password.length < 8) {
    return { error: "Password must be at least 8 characters." };
  }

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return {
      error: "An account with this email already exists. Try signing in instead.",
    };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: { data: { name, phone: phone || null } },
  });

  if (error) {
    return { error: error.message || "Something went wrong. Try again." };
  }

  // Supabase signals "this email is already a confirmed Auth user" by
  // returning a user with an empty `identities` array and no error
  // (its anti-enumeration behavior for signUp), rather than an error — the
  // Prisma check above only catches emails that already have a profile
  // row, so this covers the gap between the two systems.
  if (data.user && data.user.identities && data.user.identities.length === 0) {
    return {
      error: "An account with this email already exists. Try signing in instead.",
    };
  }

  return { success: true };
}

/**
 * Customer self-registration, step 2: verifies the 6-digit code Supabase
 * emailed for the signup, then (only on success) stamps `app_metadata.role`
 * and creates the `User` row — the same "confirm first, write the role
 * after" shape `createUserWithRole`'s invite path uses, just triggered by
 * the customer instead of an admin. `verifyOtp` also returns a live
 * session, which the cookie-bound `createServerSupabaseClient` persists,
 * so a successful verification leaves the customer already signed in.
 */
export async function verifyRegistrationOtp(
  formData: FormData
): Promise<{ error: string } | never> {
  const email = String(formData.get("email") ?? "").trim();
  const token = String(formData.get("token") ?? "").trim();

  if (!email || !token) {
    return { error: "Enter the 6-digit code from your email." };
  }

  const supabase = await createServerSupabaseClient();
  const { data, error } = await supabase.auth.verifyOtp({
    email,
    token,
    type: "signup",
  });

  if (error || !data.user) {
    return { error: "That code is incorrect or has expired." };
  }

  const authUserId = data.user.id;
  const name = String(data.user.user_metadata?.name ?? "");
  const phone = data.user.user_metadata?.phone
    ? String(data.user.user_metadata.phone)
    : null;

  try {
    await setUserRole(authUserId, "customer");
  } catch {
    await supabase.auth.signOut();
    return { error: "Something went wrong creating your account. Try again." };
  }

  try {
    await prisma.user.create({
      data: {
        id: authUserId,
        name,
        email,
        phone,
        role: "customer",
        accountStatus: "active",
      },
    });
  } catch {
    await deleteUserAccount(authUserId);
    await supabase.auth.signOut();
    return { error: "Something went wrong creating your account. Try again." };
  }

  redirect(ROLE_HOME_PATH.customer);
}

/**
 * Resends the signup OTP for an email already in the middle of step 1 —
 * for when the first code expires (Supabase's default OTP lifetime) or
 * never arrives.
 */
export async function resendRegistrationOtp(
  formData: FormData
): Promise<{ error: string } | { success: true }> {
  const email = String(formData.get("email") ?? "").trim();

  const supabase = await createServerSupabaseClient();
  const { error } = await supabase.auth.resend({ type: "signup", email });

  if (error) {
    return { error: error.message || "Could not resend the code. Try again." };
  }

  return { success: true };
}
