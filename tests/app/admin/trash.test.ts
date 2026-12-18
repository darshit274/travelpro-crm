// @vitest-environment jsdom
import { createElement } from "react";
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const prismaWithDeletedBookingFindManyMock = vi.fn();
const prismaWithDeletedUserFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prismaWithDeleted: {
    booking: { findMany: prismaWithDeletedBookingFindManyMock },
    user: { findMany: prismaWithDeletedUserFindManyMock },
  },
}));

vi.mock("@/components/admin/trash-page-client", () => ({
  TrashPageClient: (props: {
    bookings: Array<{ id: string; label: string }>;
    users: Array<{ id: string; label: string }>;
  }) =>
    createElement(
      "div",
      null,
      ...props.bookings.map((b) => createElement("div", { key: b.id }, b.label)),
      ...props.users.map((u) => createElement("div", { key: u.id }, u.label))
    ),
}));

const { default: Page } = await import("@/app/(portal)/admin/trash/page");

afterEach(() => vi.clearAllMocks());

test("lists soft-deleted bookings and users", async () => {
  prismaWithDeletedBookingFindManyMock.mockResolvedValue([
    { id: "b1", bookingCode: "TP-1", destination: "Bali", deletedAt: new Date() },
  ]);
  prismaWithDeletedUserFindManyMock.mockResolvedValue([
    { id: "u1", name: "Marco Dias", role: "staff", deletedAt: new Date() },
  ]);

  render(await Page());

  expect(screen.getByText(/Bali/)).toBeInTheDocument();
  expect(screen.getByText(/Marco Dias/)).toBeInTheDocument();
});

test("queries only rows with a non-null deletedAt", async () => {
  prismaWithDeletedBookingFindManyMock.mockResolvedValue([]);
  prismaWithDeletedUserFindManyMock.mockResolvedValue([]);

  await Page();

  expect(prismaWithDeletedBookingFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: { deletedAt: { not: null } } })
  );
  expect(prismaWithDeletedUserFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: { deletedAt: { not: null } } })
  );
});
