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

const getSignedDocumentUrlMock = vi.fn();
vi.mock("@/lib/documents/signed-url", () => ({
  getSignedDocumentUrl: (...args: unknown[]) => getSignedDocumentUrlMock(...args),
}));

const { default: Page } = await import("@/app/(portal)/staff/vouchers/page");

afterEach(() => {
  vi.clearAllMocks();
});

test("excludes documents attached to a soft-deleted booking", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  documentFindManyMock.mockResolvedValue([]);

  await Page();

  expect(documentFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { booking: { managerId: "staff-1", deletedAt: null } },
    })
  );
});

test("shows the empty state when there are no documents", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  documentFindManyMock.mockResolvedValue([]);

  render(await Page());

  expect(screen.getByText("No tickets or vouchers yet")).toBeInTheDocument();
});

test("vouchers links to a signed URL, not the raw storage path", async () => {
  getSessionUserIdMock.mockResolvedValue("staff-1");
  documentFindManyMock.mockResolvedValue([
    {
      id: "d1",
      type: "hotel",
      title: "Baur au Lac Hotel Voucher",
      fileUrl: "bookings/b1/x.pdf",
      booking: {
        destination: "Zurich, Switzerland",
        customer: { name: "Sarah Jenkins" },
      },
    },
  ]);
  getSignedDocumentUrlMock.mockResolvedValue("https://signed.example/x");

  render(await Page());

  const link = await screen.findByRole("link", { name: /Baur au Lac Hotel Voucher/ });
  expect(link).toHaveAttribute("href", "https://signed.example/x");
  expect(screen.getByText(/Sarah Jenkins/)).toBeInTheDocument();
});
