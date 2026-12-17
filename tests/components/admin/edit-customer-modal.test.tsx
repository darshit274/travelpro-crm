// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EditCustomerModal } from "@/components/admin/edit-customer-modal";

const getUserEditValuesMock = vi.fn();
const updateUserMock = vi.fn();
vi.mock("@/app/(portal)/admin/user-actions", () => ({
  getUserEditValues: (...args: unknown[]) => getUserEditValuesMock(...args),
  updateUser: (...args: unknown[]) => updateUserMock(...args),
}));

const sampleValues = {
  id: "c1",
  role: "customer" as const,
  name: "Sarah Jenkins",
  email: "sarah@example.com",
  phone: "555-6789",
  region: null,
  status: null,
  capacity: null,
};

test("renders nothing when customerId is null", () => {
  const { container } = render(
    <EditCustomerModal customerId={null} onClose={vi.fn()} onUpdated={vi.fn()} />
  );
  expect(container).toBeEmptyDOMElement();
});

test("fetches and prefills the customer's current values", async () => {
  getUserEditValuesMock.mockResolvedValue(sampleValues);
  render(
    <EditCustomerModal customerId="c1" onClose={vi.fn()} onUpdated={vi.fn()} />
  );
  await waitFor(() => expect(getUserEditValuesMock).toHaveBeenCalledWith("c1"));
  expect(await screen.findByDisplayValue("Sarah Jenkins")).toBeInTheDocument();
  expect(screen.getByDisplayValue("sarah@example.com")).toBeInTheDocument();
  expect(screen.getByDisplayValue("555-6789")).toBeInTheDocument();
  expect(screen.queryByLabelText(/region/i)).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/status/i)).not.toBeInTheDocument();
  expect(screen.queryByLabelText(/capacity/i)).not.toBeInTheDocument();
});

test("submits the edited fields via updateUser and calls onUpdated/onClose", async () => {
  getUserEditValuesMock.mockResolvedValue(sampleValues);
  updateUserMock.mockResolvedValue({ success: true });
  const onUpdated = vi.fn();
  const onClose = vi.fn();
  render(
    <EditCustomerModal customerId="c1" onClose={onClose} onUpdated={onUpdated} />
  );
  await screen.findByDisplayValue("Sarah Jenkins");
  await userEvent.click(screen.getByRole("button", { name: /save/i }));
  await waitFor(() =>
    expect(updateUserMock).toHaveBeenCalledWith(
      "c1",
      expect.objectContaining({ name: "Sarah Jenkins" })
    )
  );
  expect(onUpdated).toHaveBeenCalled();
  expect(onClose).toHaveBeenCalled();
});

test("shows the error returned by updateUser and does not close", async () => {
  getUserEditValuesMock.mockResolvedValue(sampleValues);
  updateUserMock.mockResolvedValue({ error: "That email is already in use." });
  const onClose = vi.fn();
  render(
    <EditCustomerModal customerId="c1" onClose={onClose} onUpdated={vi.fn()} />
  );
  await screen.findByDisplayValue("Sarah Jenkins");
  await userEvent.click(screen.getByRole("button", { name: /save/i }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "That email is already in use."
  );
  expect(onClose).not.toHaveBeenCalled();
});
