"use server";

import { createServerSupabaseClient } from "@/lib/supabase/server";
import { getSessionRole } from "@/lib/auth/roles";
import { prisma } from "@/lib/prisma";
import { recordAudit } from "@/lib/audit/log";

/**
 * Resolves the signed-in caller, but only if their role is staff. Every
 * mutation in this file calls this first and bails out before touching the
 * database otherwise — mirrors the admin portal's `getAdminCaller` in
 * `src/app/(portal)/admin/actions.ts`.
 */
async function requireStaffCaller(): Promise<{ id: string; email: string } | null> {
  const supabase = await createServerSupabaseClient();
  const role = await getSessionRole(supabase);
  if (role !== "staff") {
    return null;
  }
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) {
    return null;
  }
  return { id: user.id, email: user.email ?? "unknown" };
}

/**
 * Marks a checkpoint complete. Scoped to the caller: a staff member can
 * only complete a checkpoint assigned to them (`checkpoint.staffId`), not
 * one belonging to a colleague's trip.
 */
export async function markCheckpointComplete(
  checkpointId: string
): Promise<{ error: string } | { success: true }> {
  const caller = await requireStaffCaller();
  if (!caller) {
    return { error: "Forbidden" };
  }

  const checkpoint = await prisma.checkpoint.findUnique({
    where: { id: checkpointId },
  });

  if (!checkpoint || checkpoint.staffId !== caller.id) {
    return { error: "Checkpoint not found." };
  }

  await prisma.checkpoint.update({
    where: { id: checkpointId },
    data: { isCompleted: true },
  });

  await recordAudit({
    actorId: caller.id,
    actorName: caller.email,
    action: "checkpoint.complete",
    entityType: "checkpoint",
    entityId: checkpointId,
    summary: `Marked checkpoint complete`,
  });

  return { success: true };
}
