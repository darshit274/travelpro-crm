// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { NewBookingModal } from "@/components/admin/new-booking-modal";

const createBookingMock = vi.fn();

vi.mock("@/app/(portal)/admin/actions", () => ({
  createBooking: (...args: unknown[]) => createBookingMock(...args),
}));

test("renders an icon-only close button instead of the word 'Close'", () => {
  const { container } = render(
    <NewBookingModal
      open
      onClose={() => {}}
      managers={[{ id: "m1", name: "Elena Rostova" }]}
      onCreated={() => {}}
    />,
  );

  expect(screen.queryByText("Close")).not.toBeInTheDocument();
  const buttons = Array.from(container.querySelectorAll("button"));
  const iconOnlyClose = buttons.find(
    (button) => button.textContent === "" && button.querySelector("svg"),
  );
  expect(iconOnlyClose).toBeDefined();
});

test("renders nothing when not open", () => {
  const { container } = render(
    <NewBookingModal
      open={false}
      onClose={() => {}}
      managers={[]}
      onCreated={() => {}}
    />,
  );

  expect(container).toBeEmptyDOMElement();
});
