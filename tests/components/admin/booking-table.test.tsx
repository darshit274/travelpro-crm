// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import {
  BookingTable,
  type BookingRowData,
} from "@/components/admin/booking-table";

const baseBooking: BookingRowData = {
  id: "b1",
  bookingCode: "TP-1",
  customerName: "Sarah Jenkins",
  destination: "Bali",
  packageName: "Luxury Escape",
  dates: "Jan 10 - Jan 17",
  managerName: "Elena Rostova",
  tripStatus: "In Progress",
  paymentStatus: "Paid in Full",
  pendingAccountSetup: false,
};

test("renders one row per booking and calls onSelectBooking with the clicked row's id", async () => {
  const onSelectBooking = vi.fn();
  render(
    <BookingTable bookings={[baseBooking]} onSelectBooking={onSelectBooking} />
  );
  await userEvent.click(screen.getByText("Sarah Jenkins"));
  expect(onSelectBooking).toHaveBeenCalledWith("b1");
});

test("shows a Pending account setup badge when pendingAccountSetup is true", () => {
  render(
    <BookingTable
      bookings={[{ ...baseBooking, pendingAccountSetup: true }]}
      onSelectBooking={vi.fn()}
    />
  );
  expect(screen.getByText("Pending account setup")).toBeInTheDocument();
});
