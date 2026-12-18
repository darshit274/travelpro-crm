// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";

const auditLogFindManyMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: { auditLog: { findMany: auditLogFindManyMock } },
}));

const { default: Page } = await import("@/app/(portal)/admin/activity/page");

afterEach(() => vi.clearAllMocks());

test("renders one row per audit log entry, newest first (as queried)", async () => {
  auditLogFindManyMock.mockResolvedValue([
    {
      id: "a1",
      actorName: "David Chen",
      action: "booking.update",
      entityType: "booking",
      summary: "Changed trip status",
      createdAt: new Date("2026-12-18T10:00:00Z"),
    },
  ]);

  render(await Page({ searchParams: {} }));

  expect(screen.getByText("Changed trip status")).toBeInTheDocument();
  expect(screen.getByText("David Chen")).toBeInTheDocument();
});

test("filters by entityType when ?entityType= is present", async () => {
  auditLogFindManyMock.mockResolvedValue([]);

  await Page({ searchParams: { entityType: "booking" } });

  expect(auditLogFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: { entityType: "booking" } })
  );
});

test("ignores an entityType value outside the fixed set", async () => {
  auditLogFindManyMock.mockResolvedValue([]);

  await Page({ searchParams: { entityType: "not-a-real-type" } });

  expect(auditLogFindManyMock).toHaveBeenCalledWith(
    expect.objectContaining({ where: undefined })
  );
});
