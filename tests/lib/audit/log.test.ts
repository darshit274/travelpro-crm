import { afterEach, expect, test, vi } from "vitest";

const auditLogCreateMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { auditLog: { create: auditLogCreateMock } },
}));

const { recordAudit } = await import("@/lib/audit/log");

afterEach(() => vi.clearAllMocks());

test("recordAudit inserts exactly the given fields", async () => {
  await recordAudit({
    actorId: "admin-1",
    actorName: "David Chen",
    action: "booking.update",
    entityType: "booking",
    entityId: "b1",
    summary: "Changed trip status from Upcoming to Boarding Soon",
  });

  expect(auditLogCreateMock).toHaveBeenCalledWith({
    data: {
      actorId: "admin-1",
      actorName: "David Chen",
      action: "booking.update",
      entityType: "booking",
      entityId: "b1",
      summary: "Changed trip status from Upcoming to Boarding Soon",
    },
  });
});
