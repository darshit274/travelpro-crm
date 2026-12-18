import { prisma } from "@/lib/prisma";

export interface RecordAuditInput {
  actorId: string;
  actorName: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
}

/**
 * Inserts one audit log entry. Called at the end of every admin/staff
 * mutation's success path, after the mutating write has already
 * committed — never speculatively, and never on a failure path.
 */
export async function recordAudit(input: RecordAuditInput): Promise<void> {
  await prisma.auditLog.create({ data: input });
}
