// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const getSessionUserIdMock = vi.fn();
vi.mock("@/lib/auth/session", () => ({
  getSessionUserId: getSessionUserIdMock,
}));

const userFindUniqueMock = vi.fn();
const userFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findUnique: userFindUniqueMock, findMany: userFindManyMock },
  },
}));

const { default: Page } = await import("@/app/(portal)/staff/team-overview/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("team-overview lists every staff member's assigned trips and pending checkpoints", async () => {
  getSessionUserIdMock.mockResolvedValue("senior-1");
  userFindUniqueMock.mockResolvedValue({ staffRank: "senior" });
  userFindManyMock.mockResolvedValue([
    {
      id: "s2",
      name: "Marco Dias",
      bookingsAsManager: [
        {
          id: "b1",
          destination: "Bali",
          checkpoints: [{ id: "c1" }],
        },
      ],
    },
  ]);

  render(await Page());

  expect(screen.getByText(/Marco Dias/)).toBeInTheDocument();
  expect(screen.getByText(/Bali/)).toBeInTheDocument();
});

test("excludes a soft-deleted booking from a staff member's bookingsAsManager relation", async () => {
  getSessionUserIdMock.mockResolvedValue("senior-1");
  userFindUniqueMock.mockResolvedValue({ staffRank: "senior" });
  userFindManyMock.mockResolvedValue([]);

  await Page();

  expect(userFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      include: expect.objectContaining({
        bookingsAsManager: expect.objectContaining({
          where: { deletedAt: null },
        }),
      }),
    })
  );
});

test("shows a senior-staff-only message to a junior caller", async () => {
  getSessionUserIdMock.mockResolvedValue("junior-1");
  userFindUniqueMock.mockResolvedValue({ staffRank: "junior" });

  render(await Page());

  expect(screen.getByText("Senior staff only")).toBeInTheDocument();
  expect(userFindManyMock).not.toHaveBeenCalled();
});
