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

test("renders one row per booking and calls onSelectBooking with the clicked row's id", async () => {
  const onSelectBooking = vi.fn();
  render(
    <BookingTable
      bookings={[baseBooking]}
      onSelectBooking={onSelectBooking}
      onEditBooking={vi.fn()}
      onDeleteBooking={vi.fn()}
    />
  );
  await userEvent.click(screen.getByText("Sarah Jenkins"));
  expect(onSelectBooking).toHaveBeenCalledWith("b1");
});

test("shows a Pending account setup badge when pendingAccountSetup is true", () => {
  render(
    <BookingTable
      bookings={[{ ...baseBooking, pendingAccountSetup: true }]}
      onSelectBooking={vi.fn()}
      onEditBooking={vi.fn()}
      onDeleteBooking={vi.fn()}
    />
  );
  expect(screen.getByText("Pending account setup")).toBeInTheDocument();
});

test("renders a customer avatar and an Inspect button per row", () => {
  render(
    <BookingTable
      bookings={[baseBooking]}
      onSelectBooking={vi.fn()}
      onEditBooking={vi.fn()}
      onDeleteBooking={vi.fn()}
    />
  );
  expect(screen.getByText("Inspect")).not.toBeNull();
  expect(screen.getAllByText("S")).not.toHaveLength(0);
});

test("Inspect button calls onSelectBooking without double-firing the row click", async () => {
  const onSelectBooking = vi.fn();
  render(
    <BookingTable
      bookings={[baseBooking]}
      onSelectBooking={onSelectBooking}
      onEditBooking={vi.fn()}
      onDeleteBooking={vi.fn()}
    />
  );
  await userEvent.click(screen.getByText("Inspect"));
  expect(onSelectBooking).toHaveBeenCalledTimes(1);
  expect(onSelectBooking).toHaveBeenCalledWith("b1");
});

test('renders without throwing when managerName is "Unassigned" and managerAvatarUrl is null', () => {
  render(
    <BookingTable
      bookings={[
        {
          ...baseBooking,
          managerName: "Unassigned",
          customerAvatarUrl: null,
          managerAvatarUrl: null,
        },
      ]}
      onSelectBooking={vi.fn()}
      onEditBooking={vi.fn()}
      onDeleteBooking={vi.fn()}
    />
  );
  expect(screen.getByText("Unassigned")).not.toBeNull();
});

test("clicking Edit calls onEditBooking with the row's id and does not call onSelectBooking", async () => {
  const onSelectBooking = vi.fn();
  const onEditBooking = vi.fn();
  render(
    <BookingTable bookings={[baseBooking]} onSelectBooking={onSelectBooking} onEditBooking={onEditBooking} onDeleteBooking={vi.fn()} />
  );
  await userEvent.click(screen.getByRole("button", { name: /edit/i }));
  expect(onEditBooking).toHaveBeenCalledWith("b1");
  expect(onSelectBooking).not.toHaveBeenCalled();
});

test("clicking Delete calls onDeleteBooking with the row's id and does not call onSelectBooking", async () => {
  const onSelectBooking = vi.fn();
  const onDeleteBooking = vi.fn();
  render(
    <BookingTable bookings={[baseBooking]} onSelectBooking={onSelectBooking} onEditBooking={vi.fn()} onDeleteBooking={onDeleteBooking} />
  );
  await userEvent.click(screen.getByRole("button", { name: /delete/i }));
  expect(onDeleteBooking).toHaveBeenCalledWith("b1");
  expect(onSelectBooking).not.toHaveBeenCalled();
});
