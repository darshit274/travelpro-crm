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

const { default: Page } = await import("@/app/(portal)/admin/customers/page");

const sarah = {
  id: "c1",
  name: "Sarah Jenkins",
  email: "sarah@example.com",
  avatarUrl: null,
  accountStatus: "active",
  _count: { bookingsAsCustomer: 2 },
};

const marcus = {
  id: "c2",
  name: "Marcus Lee",
  email: "marcus@example.com",
  avatarUrl: null,
  accountStatus: "invited",
  _count: { bookingsAsCustomer: 0 },
};

const staffMember = { id: "s1", name: "Elena Rostova" };

afterEach(() => {
  vi.clearAllMocks();
  cleanup();
});

test("shows one row per customer when q is empty, whitespace-only, or absent", async () => {
  userFindManyMock.mockImplementation((args: { where?: { role?: string } }) =>
    Promise.resolve(args?.where?.role === "staff" ? [staffMember] : [sarah, marcus])
  );

  const page = await Page({ searchParams: { q: "   " } });
  const result = render(page);

  expect(result.getByText("Sarah Jenkins")).toBeInTheDocument();
  expect(result.getByText("Marcus Lee")).toBeInTheDocument();
  expect(result.getByText("2 bookings")).toBeInTheDocument();
  expect(result.getByText("0 bookings")).toBeInTheDocument();
  expect(userFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: { role: "customer" } })
  );
});

test("excludes a soft-deleted booking from a customer's bookingsAsCustomer count", async () => {
  userFindManyMock.mockImplementation((args: { where?: { role?: string } }) =>
    Promise.resolve(args?.where?.role === "staff" ? [staffMember] : [sarah, marcus])
  );

  await Page({ searchParams: {} });

  expect(userFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      include: expect.objectContaining({
        _count: {
          select: { bookingsAsCustomer: { where: { deletedAt: null } } },
        },
      }),
    })
  );
});

test("a q matching one customer's name returns only that customer", async () => {
  userFindManyMock.mockImplementation((args: { where?: { role?: string } }) =>
    Promise.resolve(args?.where?.role === "staff" ? [staffMember] : [sarah])
  );

  const page = await Page({ searchParams: { q: "Sarah" } });
  const result = render(page);

  expect(result.getByText("Sarah Jenkins")).toBeInTheDocument();
  expect(result.queryByText("Marcus Lee")).not.toBeInTheDocument();
  expect(userFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        role: "customer",
        OR: [
          { name: { contains: "Sarah", mode: "insensitive" } },
          { email: { contains: "Sarah", mode: "insensitive" } },
        ],
      },
    })
  );
});

test("a q matching no customers shows a customer-specific empty state, not a crash", async () => {
  userFindManyMock.mockImplementation((args: { where?: { role?: string } }) =>
    Promise.resolve(args?.where?.role === "staff" ? [staffMember] : [])
  );

  const page = await Page({ searchParams: { q: "nonexistent" } });
  const result = render(page);

  expect(
    result.getByText("No customers match your search.")
  ).toBeInTheDocument();
});
