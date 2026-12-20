// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { cleanup, render } from "@testing-library/react";

const routerRefreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: routerRefreshMock }),
}));

const userFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    user: { findMany: userFindManyMock },
  },
}));

const { default: Page } = await import("@/app/(portal)/admin/staff/page");

const elena = {
  id: "s1",
  name: "Elena Rostova",
  region: "Europe",
  status: "Online",
  rating: 4.9,
  capacity: 5,
  avatarUrl: null,
  bookingsAsManager: [],
};

afterEach(() => {
  vi.clearAllMocks();
  cleanup();
});

test("shows one row per staff member when q is absent", async () => {
  userFindManyMock.mockResolvedValue([elena]);

  const page = await Page({ searchParams: {} });
  const result = render(page);

  expect(result.getByText("Elena Rostova")).toBeInTheDocument();
  expect(userFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: { role: "staff" } })
  );
});

test("excludes a soft-deleted booking from a staff member's bookingsAsManager relation", async () => {
  userFindManyMock.mockResolvedValue([elena]);

  await Page({ searchParams: {} });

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

test("staff page filters by ?q= against name/email", async () => {
  userFindManyMock.mockResolvedValue([elena]);

  await Page({ searchParams: { q: "elena" } });

  expect(userFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        role: "staff",
        OR: [
          { name: { contains: "elena", mode: "insensitive" } },
          { email: { contains: "elena", mode: "insensitive" } },
        ],
      },
    })
  );
});
