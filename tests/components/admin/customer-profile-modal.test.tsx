// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CustomerProfileModal } from "@/components/admin/customer-profile-modal";

const getCustomerProfileMock = vi.fn();
vi.mock("@/app/(portal)/admin/user-actions", () => ({
  getCustomerProfile: (...args: unknown[]) => getCustomerProfileMock(...args),
}));

const sampleProfile = {
  id: "c1", name: "Sarah Jenkins", email: "sarah@example.com", phone: null,
  avatarUrl: null, accountStatus: "active" as const,
  bookings: [{ id: "b1", bookingCode: "TP-1", destination: "Bali", dates: "Jan 10 - Jan 17", tripStatus: "Upcoming" }],
};

test("renders nothing when customerId is null", () => {
  const { container } = render(<CustomerProfileModal customerId={null} onClose={vi.fn()} onSelectBooking={vi.fn()} />);
  expect(container).toBeEmptyDOMElement();
});

test("fetches and shows the customer's account fields and bookings", async () => {
  getCustomerProfileMock.mockResolvedValue(sampleProfile);
  render(<CustomerProfileModal customerId="c1" onClose={vi.fn()} onSelectBooking={vi.fn()} />);
  expect(await screen.findByText("Sarah Jenkins")).toBeInTheDocument();
  expect(screen.getByText("sarah@example.com")).toBeInTheDocument();
  expect(screen.getByText(/Bali/)).toBeInTheDocument();
});

test("clicking a booking calls onSelectBooking with its id", async () => {
  getCustomerProfileMock.mockResolvedValue(sampleProfile);
  const onSelectBooking = vi.fn();
  render(<CustomerProfileModal customerId="c1" onClose={vi.fn()} onSelectBooking={onSelectBooking} />);
  await userEvent.click(await screen.findByText(/Bali/));
  expect(onSelectBooking).toHaveBeenCalledWith("b1");
});
