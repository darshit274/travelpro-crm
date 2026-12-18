// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BookingDetailModal } from "@/components/admin/booking-detail-modal";

const getBookingDetailMock = vi.fn();
const reassignBookingManagerMock = vi.fn();
const recordPaymentMock = vi.fn();

vi.mock("@/app/(portal)/admin/actions", () => ({
  getBookingDetail: (...args: unknown[]) => getBookingDetailMock(...args),
  reassignBookingManager: (...args: unknown[]) =>
    reassignBookingManagerMock(...args),
}));

vi.mock("@/app/(portal)/admin/payments-actions", () => ({
  recordPayment: (...args: unknown[]) => recordPaymentMock(...args),
}));

const uploadDocumentMock = vi.fn();
vi.mock("@/app/(portal)/admin/documents-actions", () => ({
  uploadDocument: (...args: unknown[]) => uploadDocumentMock(...args),
}));

const baseDetail = {
  id: "b1",
  bookingCode: "TP-12345",
  customer: {
    id: "c1",
    name: "Sarah Jenkins",
    email: "sarah@example.com",
    phone: "555-0100",
    accountStatus: "active" as const,
    avatarUrl: null,
  },
  manager: { id: "m1", name: "Elena Rostova", avatarUrl: null },
  destination: "Bali",
  packageName: "Bali Luxury Escape",
  startDate: "2026-01-10T00:00:00.000Z",
  endDate: "2026-01-17T00:00:00.000Z",
  guests: "2 Adults",
  totalPrice: "$7,987.00",
  paymentStatus: "Paid in Full",
  tripStatus: "In Progress",
  itinerary: [
    {
      id: "i1",
      dayNumber: 1,
      title: "Arrival",
      location: "Bali",
      dateTime: "2026-01-10T12:00:00.000Z",
      state: "active" as const,
    },
  ],
  payments: [] as Array<{ id: string; amount: string; paidAt: string | null }>,
};

beforeEach(() => {
  getBookingDetailMock.mockReset();
  reassignBookingManagerMock.mockReset();
  recordPaymentMock.mockReset();
  uploadDocumentMock.mockReset();
});

test("renders an icon-only close button instead of the word 'Close'", async () => {
  getBookingDetailMock.mockResolvedValue(baseDetail);
  const { container } = render(
    <BookingDetailModal bookingId="b1" onClose={() => {}} managers={[]} />,
  );

  await waitFor(() => screen.getByText("Sarah Jenkins"));

  expect(screen.queryByText("Close")).not.toBeInTheDocument();
  const buttons = Array.from(container.querySelectorAll("button"));
  const iconOnlyClose = buttons.find(
    (button) => button.textContent === "" && button.querySelector("svg"),
  );
  expect(iconOnlyClose).toBeDefined();
});

test("renders a customer avatar next to the customer name", async () => {
  getBookingDetailMock.mockResolvedValue(baseDetail);
  render(
    <BookingDetailModal bookingId="b1" onClose={() => {}} managers={[]} />,
  );

  await waitFor(() => screen.getByText("Sarah Jenkins"));

  // avatarUrl is null, so Avatar renders an initials div with the
  // uppercased first letter of the customer's name.
  expect(screen.getByText("S")).toBeInTheDocument();
});

test("renders 'Unassigned' with an initials avatar when the manager is null, without throwing", async () => {
  getBookingDetailMock.mockResolvedValue({ ...baseDetail, manager: null });
  render(
    <BookingDetailModal bookingId="b1" onClose={() => {}} managers={[]} />,
  );

  await waitFor(() => screen.getByText("Unassigned"));

  expect(screen.getByText("Unassigned")).toBeInTheDocument();
  // Avatar falls back to the first letter of "Unassigned".
  expect(screen.getByText("U")).toBeInTheDocument();
});

test("prefixes each Customer Details row with its matching icon", async () => {
  getBookingDetailMock.mockResolvedValue(baseDetail);
  const { container } = render(
    <BookingDetailModal bookingId="b1" onClose={() => {}} managers={[]} />,
  );

  await waitFor(() => screen.getByText("sarah@example.com"));

  const rows = Array.from(
    container.querySelectorAll(".text-slate-700 > p"),
  );
  expect(rows).toHaveLength(4);
  for (const row of rows) {
    expect(row.querySelector("svg")).not.toBeNull();
  }
});

test("shows past payments and a Record Payment form", async () => {
  getBookingDetailMock.mockResolvedValue({
    ...baseDetail,
    payments: [{ id: "p1", amount: "$500.00", paidAt: "2026-12-01T00:00:00.000Z" }],
  });
  render(<BookingDetailModal bookingId="b1" onClose={() => {}} managers={[]} />);

  expect(await screen.findByText("$500.00")).toBeInTheDocument();
  expect(screen.getByRole("button", { name: /record payment/i })).toBeInTheDocument();
});

test("submitting the Record Payment form calls recordPayment and refetches", async () => {
  getBookingDetailMock.mockResolvedValue(baseDetail);
  recordPaymentMock.mockResolvedValue({ success: true });
  render(<BookingDetailModal bookingId="b1" onClose={() => {}} managers={[]} />);

  await screen.findByText("Sarah Jenkins");
  await userEvent.type(screen.getByLabelText(/amount/i), "500");
  await userEvent.click(screen.getByRole("button", { name: /record payment/i }));

  expect(recordPaymentMock).toHaveBeenCalledWith("b1", 500);
  expect(getBookingDetailMock).toHaveBeenCalledTimes(2);
});

test("uploading a document calls uploadDocument with the selected file", async () => {
  getBookingDetailMock.mockResolvedValue(baseDetail);
  uploadDocumentMock.mockResolvedValue({ success: true });
  render(<BookingDetailModal bookingId="b1" onClose={() => {}} managers={[]} />);

  await screen.findByText("Sarah Jenkins");
  await userEvent.selectOptions(screen.getByLabelText(/document type/i), "flight");
  await userEvent.type(screen.getByLabelText(/title/i), "E-Ticket");
  const file = new File(["x"], "ticket.pdf", { type: "application/pdf" });
  await userEvent.upload(screen.getByLabelText(/file/i), file);
  await userEvent.click(screen.getByRole("button", { name: /upload document/i }));

  expect(uploadDocumentMock).toHaveBeenCalled();
  expect(uploadDocumentMock.mock.calls[0][0]).toBe("b1");
  expect(uploadDocumentMock.mock.calls[0][1]).toBe("flight");
  expect(uploadDocumentMock.mock.calls[0][2]).toBe("E-Ticket");
});
