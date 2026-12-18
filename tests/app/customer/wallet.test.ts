// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const getCustomerUserIdMock = vi.fn();
vi.mock("@/lib/customer/session", () => ({
  getCustomerUserId: getCustomerUserIdMock,
}));

const documentFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { document: { findMany: documentFindManyMock } },
}));

const { default: Page } = await import("@/app/(portal)/customer/wallet/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("shows the empty state when there are no documents", async () => {
  getCustomerUserIdMock.mockResolvedValue("user-1");
  documentFindManyMock.mockResolvedValue([]);

  render(await Page());

  expect(screen.getByText("No tickets or vouchers yet")).toBeInTheDocument();
});

test("renders one link per document with its booking context", async () => {
  getCustomerUserIdMock.mockResolvedValue("user-1");
  documentFindManyMock.mockResolvedValue([
    {
      id: "d1",
      type: "flight",
      title: "Flight E-Ticket — ZRH Round Trip",
      fileUrl: "https://example.com/dummy.pdf",
      booking: { destination: "Zurich, Switzerland", packageName: "Alpine Explorer" },
    },
  ]);

  render(await Page());

  const link = screen.getByRole("link", { name: /Flight E-Ticket/ });
  expect(link).toHaveAttribute("href", "https://example.com/dummy.pdf");
  expect(screen.getByText(/Zurich, Switzerland/)).toBeInTheDocument();
});
