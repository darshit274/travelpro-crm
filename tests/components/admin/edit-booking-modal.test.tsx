// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EditBookingModal } from "@/components/admin/edit-booking-modal";

const getBookingEditValuesMock = vi.fn();
const updateBookingMock = vi.fn();
vi.mock("@/app/(portal)/admin/actions", () => ({
  getBookingEditValues: (...args: unknown[]) => getBookingEditValuesMock(...args),
  updateBooking: (...args: unknown[]) => updateBookingMock(...args),
}));

const sampleValues = {
  destination: "Bali", packageName: "Luxury Escape", startDate: "2026-01-10T00:00:00.000Z",
  endDate: "2026-01-17T00:00:00.000Z", guests: "2 Adults", totalPrice: 7987,
  paymentStatus: "Paid in Full", tripStatus: "Upcoming", managerId: "manager-1",
};

test("renders nothing when bookingId is null", () => {
  const { container } = render(
    <EditBookingModal bookingId={null} onClose={vi.fn()} managers={[]} onUpdated={vi.fn()} />
  );
  expect(container).toBeEmptyDOMElement();
});

test("fetches and prefills the booking's current values", async () => {
  getBookingEditValuesMock.mockResolvedValue(sampleValues);
  render(
    <EditBookingModal bookingId="b1" onClose={vi.fn()} managers={[{ id: "manager-1", name: "Elena" }]} onUpdated={vi.fn()} />
  );
  await waitFor(() => expect(getBookingEditValuesMock).toHaveBeenCalledWith("b1"));
  expect(await screen.findByDisplayValue("Bali")).toBeInTheDocument();
});

test("submits the edited fields via updateBooking and calls onUpdated/onClose", async () => {
  getBookingEditValuesMock.mockResolvedValue(sampleValues);
  updateBookingMock.mockResolvedValue({ success: true });
  const onUpdated = vi.fn();
  const onClose = vi.fn();
  render(
    <EditBookingModal bookingId="b1" onClose={onClose} managers={[{ id: "manager-1", name: "Elena" }]} onUpdated={onUpdated} />
  );
  await screen.findByDisplayValue("Bali");
  await userEvent.click(screen.getByRole("button", { name: /save/i }));
  await waitFor(() => expect(updateBookingMock).toHaveBeenCalledWith("b1", expect.objectContaining({ destination: "Bali" })));
  expect(onUpdated).toHaveBeenCalled();
  expect(onClose).toHaveBeenCalled();
});

test("shows the error returned by updateBooking and does not close", async () => {
  getBookingEditValuesMock.mockResolvedValue(sampleValues);
  updateBookingMock.mockResolvedValue({ error: "That manager doesn't exist." });
  const onClose = vi.fn();
  render(
    <EditBookingModal bookingId="b1" onClose={onClose} managers={[{ id: "manager-1", name: "Elena" }]} onUpdated={vi.fn()} />
  );
  await screen.findByDisplayValue("Bali");
  await userEvent.click(screen.getByRole("button", { name: /save/i }));
  expect(await screen.findByRole("alert")).toHaveTextContent("That manager doesn't exist.");
  expect(onClose).not.toHaveBeenCalled();
});
