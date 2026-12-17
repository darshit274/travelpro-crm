// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StaffPageClient } from "@/components/admin/staff-page-client";

const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

const deleteUserMock = vi.fn();
vi.mock("@/app/(portal)/admin/user-actions", () => ({
  deleteUser: (...args: unknown[]) => deleteUserMock(...args),
  getUserEditValues: vi.fn().mockResolvedValue({ error: "unused" }),
  updateUser: vi.fn(),
}));

const baseStaff = {
  id: "s1",
  name: "Elena Rostova",
  region: "Europe",
  status: "Online",
  rating: 4.9,
  capacity: 5,
  avatarUrl: null,
};

test("deleting a staff member calls deleteUser with that staff member's id and refreshes", async () => {
  deleteUserMock.mockResolvedValue({ success: true });
  render(
    <StaffPageClient staff={[baseStaff]} assignedBookingsByStaffId={{}} />
  );

  await userEvent.click(screen.getByRole("button", { name: /delete/i }));

  const confirmButtons = screen.getAllByRole("button", { name: "Delete" });
  await userEvent.click(confirmButtons[confirmButtons.length - 1]);

  await waitFor(() => expect(deleteUserMock).toHaveBeenCalledWith("s1"));
  await waitFor(() => expect(refreshMock).toHaveBeenCalled());
});

test("shows a generic error when deleteUser rejects outright (network/server failure)", async () => {
  deleteUserMock.mockRejectedValue(new Error("network down"));
  render(
    <StaffPageClient staff={[baseStaff]} assignedBookingsByStaffId={{}} />
  );

  await userEvent.click(screen.getByRole("button", { name: /delete/i }));

  const confirmButtons = screen.getAllByRole("button", { name: "Delete" });
  await userEvent.click(confirmButtons[confirmButtons.length - 1]);

  expect(await screen.findByText("Something went wrong. Try again.")).toBeInTheDocument();
});
