// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { TrashPageClient } from "@/components/admin/trash-page-client";

const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

const restoreBookingMock = vi.fn();
const restoreUserMock = vi.fn();
vi.mock("@/app/(portal)/admin/user-actions", () => ({
  restoreBooking: (...args: unknown[]) => restoreBookingMock(...args),
  restoreUser: (...args: unknown[]) => restoreUserMock(...args),
}));

afterEach(() => vi.clearAllMocks());

test("clicking Restore on a booking row calls restoreBooking and refreshes", async () => {
  restoreBookingMock.mockResolvedValue({ success: true });
  render(<TrashPageClient bookings={[{ id: "b1", label: "Bali · TP-1" }]} users={[]} />);

  await userEvent.click(screen.getByRole("button", { name: /restore/i }));

  expect(restoreBookingMock).toHaveBeenCalledWith("b1");
  expect(refreshMock).toHaveBeenCalled();
});

test("clicking Restore on a user row calls restoreUser and refreshes", async () => {
  restoreUserMock.mockResolvedValue({ success: true });
  render(<TrashPageClient bookings={[]} users={[{ id: "u1", label: "Marco Dias" }]} />);

  await userEvent.click(screen.getByRole("button", { name: /restore/i }));

  expect(restoreUserMock).toHaveBeenCalledWith("u1");
  expect(refreshMock).toHaveBeenCalled();
});

test("shows an empty state when there is nothing in the trash", () => {
  render(<TrashPageClient bookings={[]} users={[]} />);
  expect(screen.getByText(/nothing in the trash/i)).toBeInTheDocument();
});

test("shows a generic error when restoreBooking rejects outright", async () => {
  restoreBookingMock.mockRejectedValue(new Error("network down"));
  render(<TrashPageClient bookings={[{ id: "b1", label: "Bali · TP-1" }]} users={[]} />);

  await userEvent.click(screen.getByRole("button", { name: /restore/i }));

  expect(await screen.findByText("Something went wrong. Try again.")).toBeInTheDocument();
});
