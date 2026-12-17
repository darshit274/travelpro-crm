// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CustomersPageClient } from "@/components/admin/customers-page-client";

const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

const deleteUserMock = vi.fn();
const getCustomerProfileMock = vi.fn();
vi.mock("@/app/(portal)/admin/user-actions", () => ({
  deleteUser: (...args: unknown[]) => deleteUserMock(...args),
  getCustomerProfile: (...args: unknown[]) => getCustomerProfileMock(...args),
  getUserEditValues: vi.fn().mockResolvedValue({ error: "unused" }),
  updateUser: vi.fn(),
}));

vi.mock("@/app/(portal)/admin/actions", () => ({
  createBooking: vi.fn(),
  getBookingDetail: vi.fn().mockResolvedValue({ error: "unused" }),
  reassignBookingManager: vi.fn(),
}));

const baseCustomer = {
  id: "c1",
  name: "Sarah Jenkins",
  email: "sarah@example.com",
  avatarUrl: null,
  accountStatus: "active" as const,
  bookingCount: 2,
};

const sampleProfile = {
  id: "c1",
  name: "Sarah Jenkins",
  email: "sarah@example.com",
  phone: null,
  avatarUrl: null,
  accountStatus: "active" as const,
  bookings: [],
};

afterEach(() => {
  vi.clearAllMocks();
});

test("clicking View opens CustomerProfileModal and fetches the customer's profile", async () => {
  getCustomerProfileMock.mockResolvedValue(sampleProfile);
  render(<CustomersPageClient customers={[baseCustomer]} managers={[]} />);

  await userEvent.click(screen.getByRole("button", { name: "View" }));

  await waitFor(() => expect(getCustomerProfileMock).toHaveBeenCalledWith("c1"));
  expect(await screen.findAllByText("Sarah Jenkins")).not.toHaveLength(0);
});

test("deleting a customer calls deleteUser with that customer's id and refreshes", async () => {
  deleteUserMock.mockResolvedValue({ success: true });
  render(<CustomersPageClient customers={[baseCustomer]} managers={[]} />);

  await userEvent.click(screen.getByRole("button", { name: "Delete" }));

  const confirmButtons = screen.getAllByRole("button", { name: "Delete" });
  await userEvent.click(confirmButtons[confirmButtons.length - 1]);

  await waitFor(() => expect(deleteUserMock).toHaveBeenCalledWith("c1"));
  await waitFor(() => expect(refreshMock).toHaveBeenCalled());
});

test("shows a generic error when deleteUser rejects outright (network/server failure)", async () => {
  deleteUserMock.mockRejectedValue(new Error("network down"));
  render(<CustomersPageClient customers={[baseCustomer]} managers={[]} />);

  await userEvent.click(screen.getByRole("button", { name: "Delete" }));

  const confirmButtons = screen.getAllByRole("button", { name: "Delete" });
  await userEvent.click(confirmButtons[confirmButtons.length - 1]);

  expect(await screen.findByText("Something went wrong. Try again.")).toBeInTheDocument();
  expect(refreshMock).not.toHaveBeenCalled();
});
