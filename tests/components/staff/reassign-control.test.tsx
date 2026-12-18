// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ReassignControl } from "@/components/staff/reassign-control";

const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

const reassignBookingManagerMock = vi.fn();
vi.mock("@/app/(portal)/admin/actions", () => ({
  reassignBookingManager: (...args: unknown[]) => reassignBookingManagerMock(...args),
}));

afterEach(() => vi.clearAllMocks());

test("selecting a new manager and clicking Reassign calls reassignBookingManager and refreshes", async () => {
  reassignBookingManagerMock.mockResolvedValue({ success: true });
  render(
    <ReassignControl
      bookingId="b1"
      currentManagerId="staff-1"
      staffOptions={[
        { id: "staff-1", name: "Elena Rostova" },
        { id: "staff-2", name: "Marco Dias" },
      ]}
    />
  );

  await userEvent.selectOptions(screen.getByRole("combobox"), "staff-2");
  await userEvent.click(screen.getByRole("button", { name: /reassign/i }));

  expect(reassignBookingManagerMock).toHaveBeenCalledWith("b1", "staff-2");
  expect(refreshMock).toHaveBeenCalled();
});

test("shows an error message when reassignBookingManager fails", async () => {
  reassignBookingManagerMock.mockResolvedValue({ error: "That manager doesn't exist." });
  render(
    <ReassignControl
      bookingId="b1"
      currentManagerId="staff-1"
      staffOptions={[
        { id: "staff-1", name: "Elena Rostova" },
        { id: "staff-2", name: "Marco Dias" },
      ]}
    />
  );

  await userEvent.selectOptions(screen.getByRole("combobox"), "staff-2");
  await userEvent.click(screen.getByRole("button", { name: /reassign/i }));

  expect(await screen.findByText("That manager doesn't exist.")).toBeInTheDocument();
  expect(refreshMock).not.toHaveBeenCalled();
});
