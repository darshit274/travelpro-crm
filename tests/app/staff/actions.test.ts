import { afterEach, expect, test, vi } from "vitest";

const getUserMock = vi.fn();
const createServerSupabaseClientMock = vi.fn(async () => ({
  auth: { getUser: getUserMock },
}));
vi.mock("@/lib/supabase/server", () => ({
  createServerSupabaseClient: createServerSupabaseClientMock,
}));

const getSessionUserMock = vi.fn();
vi.mock("@/lib/auth/roles", () => ({
  getSessionUser: getSessionUserMock,
}));

function mockCaller(
  role: "admin" | "staff" | "customer" | null,
  user: { id: string; email?: string } = { id: "staff-1" }
) {
  getSessionUserMock.mockResolvedValue(role ? { user, role } : null);
}

const checkpointFindUniqueMock = vi.fn();
const checkpointUpdateMock = vi.fn();
const auditLogCreateMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    checkpoint: { findUnique: checkpointFindUniqueMock, update: checkpointUpdateMock },
    auditLog: { create: auditLogCreateMock },
  },
}));

const { markCheckpointComplete } = await import("@/app/(portal)/staff/actions");

afterEach(() => {
  vi.clearAllMocks();
});

test("markCheckpointComplete returns Forbidden for a non-staff caller", async () => {
  mockCaller("customer");

  const result = await markCheckpointComplete("cp-1");

  expect(result).toEqual({ error: "Forbidden" });
  expect(checkpointFindUniqueMock).not.toHaveBeenCalled();
});

test("markCheckpointComplete returns not-found when the checkpoint belongs to another staff member", async () => {
  mockCaller("staff");
  checkpointFindUniqueMock.mockResolvedValue({ id: "cp-1", staffId: "staff-2" });

  const result = await markCheckpointComplete("cp-1");

  expect(result).toEqual({ error: "Checkpoint not found." });
  expect(checkpointUpdateMock).not.toHaveBeenCalled();
});

test("markCheckpointComplete returns not-found when the checkpoint does not exist", async () => {
  mockCaller("staff");
  checkpointFindUniqueMock.mockResolvedValue(null);

  const result = await markCheckpointComplete("cp-missing");

  expect(result).toEqual({ error: "Checkpoint not found." });
});

test("markCheckpointComplete updates isCompleted when the caller owns the checkpoint", async () => {
  mockCaller("staff");
  checkpointFindUniqueMock.mockResolvedValue({ id: "cp-1", staffId: "staff-1" });
  checkpointUpdateMock.mockResolvedValue({ id: "cp-1" });

  const result = await markCheckpointComplete("cp-1");

  expect(result).toEqual({ success: true });
  expect(checkpointUpdateMock).toHaveBeenCalledWith({
    where: { id: "cp-1" },
    data: { isCompleted: true },
  });
  expect(auditLogCreateMock).toHaveBeenCalledWith({
    data: expect.objectContaining({
      actorId: "staff-1",
      action: "checkpoint.complete",
      entityType: "checkpoint",
      entityId: "cp-1",
    }),
  });
});
