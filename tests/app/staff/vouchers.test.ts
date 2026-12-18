// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const getSessionUserIdMock = vi.fn();
vi.mock("@/lib/auth/session", () => ({
  getSessionUserId: getSessionUserIdMock,
}));

const documentFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { document: { findMany: documentFindManyMock } },
}));

const { default: Page } = await import("@/app/(portal)/staff/vouchers/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("shows the empty state when there are no documents", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  documentFindManyMock.mockResolvedValue([]);

  render(await Page());

  expect(screen.getByText("No tickets or vouchers yet")).toBeInTheDocument();
});

test("renders one link per document with its customer and destination", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  documentFindManyMock.mockResolvedValue([
    {
      id: "d1",
      type: "hotel",
      title: "Baur au Lac Hotel Voucher",
      fileUrl: "https://example.com/dummy.pdf",
      booking: {
        destination: "Zurich, Switzerland",
        customer: { name: "Sarah Jenkins" },
      },
    },
  ]);

  render(await Page());

  const link = screen.getByRole("link", { name: /Baur au Lac Hotel Voucher/ });
  expect(link).toHaveAttribute("href", "https://example.com/dummy.pdf");
  expect(screen.getByText(/Sarah Jenkins/)).toBeInTheDocument();
});
