"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";

/**
 * Resolves the signed-in caller's id, but only if their role is staff.
 * Every mutation in this file calls this first and bails out before
 * touching the database otherwise — mirrors the admin portal's
 * `isAdminCaller` in `src/app/(portal)/admin/actions.ts`.
 */
async function requireStaffCallerId(): Promise<string | null> {
  const supabase = await createServerSupabaseClient();
  const role = await getSessionRole(supabase);
  if (role !== "staff") {
    return null;
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  return user?.id ?? null;
}

/**
 * Marks a checkpoint complete. Scoped to the caller: a staff member can
 * only complete a checkpoint assigned to them (`checkpoint.staffId`), not
 * one belonging to a colleague's trip.
 */
export async function markCheckpointComplete(
  checkpointId: string
): Promise<{ error: string } | { success: true }> {
  const staffId = await requireStaffCallerId();
  if (!staffId) {
    return { error: "Forbidden" };
  }

  const checkpoint = await prisma.checkpoint.findUnique({
    where: { id: checkpointId },
  });

  if (!checkpoint || checkpoint.staffId !== staffId) {
    return { error: "Checkpoint not found." };
  }

  await prisma.checkpoint.update({
    where: { id: checkpointId },
    data: { isCompleted: true },
  });

  return { success: true };
}
