// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CustomerRow } from "@/components/admin/customer-row";

const baseCustomer = { id: "c1", name: "Sarah Jenkins", email: "sarah@example.com", avatarUrl: null, accountStatus: "active" as const, bookingCount: 3 };

test("renders the customer's name, email, and booking count", () => {
  render(<CustomerRow customer={baseCustomer} onView={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />);
  expect(screen.getByText("Sarah Jenkins")).toBeInTheDocument();
  expect(screen.getByText("sarah@example.com")).toBeInTheDocument();
  expect(screen.getByText(/3/)).toBeInTheDocument();
});

test("pluralizes the booking count chip for counts other than 1", () => {
  render(<CustomerRow customer={{ ...baseCustomer, bookingCount: 3 }} onView={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />);
  expect(screen.getByText("3 bookings")).toBeInTheDocument();
});

test("uses the singular form of the booking count chip when bookingCount is 1", () => {
  render(<CustomerRow customer={{ ...baseCustomer, bookingCount: 1 }} onView={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />);
  expect(screen.getByText("1 booking")).toBeInTheDocument();
  expect(screen.queryByText("1 bookings")).not.toBeInTheDocument();
});

test("uses the plural form of the booking count chip when bookingCount is 0", () => {
  render(<CustomerRow customer={{ ...baseCustomer, bookingCount: 0 }} onView={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />);
  expect(screen.getByText("0 bookings")).toBeInTheDocument();
});

test("shows a Pending account setup badge when accountStatus is invited", () => {
  render(<CustomerRow customer={{ ...baseCustomer, accountStatus: "invited" }} onView={vi.fn()} onEdit={vi.fn()} onDelete={vi.fn()} />);
  expect(screen.getByText("Pending account setup")).toBeInTheDocument();
});

test("calls onView/onEdit/onDelete from their respective controls", async () => {
  const onView = vi.fn();
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  render(<CustomerRow customer={baseCustomer} onView={onView} onEdit={onEdit} onDelete={onDelete} />);
  await userEvent.click(screen.getByRole("button", { name: /view/i }));
  expect(onView).toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: /edit/i }));
  expect(onEdit).toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: /delete/i }));
  expect(onDelete).toHaveBeenCalled();
});
