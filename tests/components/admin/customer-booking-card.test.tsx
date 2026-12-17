// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CustomerBookingCard } from "@/components/admin/customer-booking-card";
import type { BookingRowData } from "@/components/admin/booking-table";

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

test("renders customer name, booking code, destination, and manager name; calls onOpen when clicked", async () => {
  const onOpen = vi.fn();
  render(<CustomerBookingCard booking={baseBooking} onOpen={onOpen} />);
  expect(screen.getByText("Sarah Jenkins")).toBeInTheDocument();
  expect(screen.getByText("TP-1")).toBeInTheDocument();
  expect(screen.getByText("Bali")).toBeInTheDocument();
  expect(screen.getByText("Elena Rostova")).toBeInTheDocument();
  await userEvent.click(screen.getByText("Open Profile"));
  expect(onOpen).toHaveBeenCalled();
});

test("renders a customer avatar and icon-prefixed detail rows", () => {
  const { container } = render(
    <CustomerBookingCard booking={baseBooking} onOpen={() => {}} />,
  );
  expect(container.querySelectorAll("svg").length).toBeGreaterThan(0);
});

test('renders without throwing when managerName is "Unassigned" and managerAvatarUrl is null', () => {
  const booking: BookingRowData = {
    ...baseBooking,
    managerName: "Unassigned",
    managerAvatarUrl: null,
  };
  render(<CustomerBookingCard booking={booking} onOpen={() => {}} />);
  expect(screen.getByText("Unassigned")).not.toBeNull();
});
