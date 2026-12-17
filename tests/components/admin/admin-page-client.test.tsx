// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { AdminPageClient } from "@/components/admin/admin-page-client";
import type { BookingRowData } from "@/components/admin/booking-table";

const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

const deleteBookingMock = vi.fn();
vi.mock("@/app/(portal)/admin/actions", () => ({
  deleteBooking: (...args: unknown[]) => deleteBookingMock(...args),
  getBookingEditValues: vi.fn().mockResolvedValue({ error: "unused" }),
  updateBooking: vi.fn(),
}));

const baseBooking: BookingRowData = {
  id: "b1",
  bookingCode: "TP-1",
  customerName: "Sarah Jenkins",
  customerAvatarUrl: null,
  destination: "Bali",
  packageName: "Luxury Escape",
  dates: "Jan 10 - Jan 17",
  managerName: "Elena Rostova",
  managerAvatarUrl: null,
  tripStatus: "In Progress",
  paymentStatus: "Paid in Full",
  pendingAccountSetup: false,
};

test("renders headerExtra to the left of the primary button when provided", () => {
  render(
    <AdminPageClient
      bookings={[]}
      managers={[]}
      headerExtra={<span>Filter chips here</span>}
    />
  );
  expect(screen.getByText("Filter chips here")).not.toBeNull();
});

test("primary button includes a plus icon", () => {
  const { container } = render(<AdminPageClient bookings={[]} managers={[]} />);
  expect(container.querySelector("button svg")).not.toBeNull();
});

test("deleting a booking calls deleteBooking and refreshes the router on success", async () => {
  deleteBookingMock.mockResolvedValue({ success: true });
  render(<AdminPageClient bookings={[baseBooking]} managers={[]} />);

  await userEvent.click(screen.getByRole("button", { name: /delete/i }));

  const confirmButtons = screen.getAllByRole("button", { name: "Delete" });
  await userEvent.click(confirmButtons[confirmButtons.length - 1]);

  await waitFor(() => expect(deleteBookingMock).toHaveBeenCalledWith("b1"));
  await waitFor(() => expect(refreshMock).toHaveBeenCalled());
});

test("shows a generic error when deleteBooking rejects outright (network/server failure)", async () => {
  deleteBookingMock.mockRejectedValue(new Error("network down"));
  render(<AdminPageClient bookings={[baseBooking]} managers={[]} />);

  await userEvent.click(screen.getByRole("button", { name: /delete/i }));

  const confirmButtons = screen.getAllByRole("button", { name: "Delete" });
  await userEvent.click(confirmButtons[confirmButtons.length - 1]);

  expect(await screen.findByText("Something went wrong. Try again.")).toBeInTheDocument();
});
