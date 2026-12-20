// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const getSessionUserIdMock = vi.fn();
vi.mock("@/lib/auth/session", () => ({
  getSessionUserId: getSessionUserIdMock,
}));

const checkpointFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { checkpoint: { findMany: checkpointFindManyMock } },
}));

vi.mock("@/app/(portal)/staff/actions", () => ({
  markCheckpointComplete: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

const { default: Page } = await import("@/app/(portal)/staff/checkpoints/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("shows the all-caught-up state with no pending checkpoints", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  checkpointFindManyMock.mockResolvedValue([]);

  render(await Page());

  expect(screen.getByText("All caught up")).toBeInTheDocument();
});

test("marks a checkpoint overdue when its scheduled time has passed", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  checkpointFindManyMock.mockResolvedValue([
    {
      id: "cp-1",
      taskDescription: "Zurich airport pickup",
      scheduledTime: new Date(Date.now() - 10 * 60 * 1000),
      booking: {
        destination: "Zurich, Switzerland",
        customer: { name: "Sarah Jenkins" },
      },
    },
  ]);

  render(await Page());

  expect(screen.getByText("Zurich airport pickup")).toBeInTheDocument();
  expect(screen.getByText(/Overdue/)).toBeInTheDocument();
});

test("queries checkpoints scoped to the caller's staffId and not completed", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  checkpointFindManyMock.mockResolvedValue([]);

  await Page();

  expect(checkpointFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { staffId: "staff-1", isCompleted: false, booking: { deletedAt: null } },
    })
  );
});
