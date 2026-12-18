// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { EditStaffModal } from "@/components/admin/edit-staff-modal";

const getUserEditValuesMock = vi.fn();
const updateUserMock = vi.fn();
vi.mock("@/app/(portal)/admin/user-actions", () => ({
  getUserEditValues: (...args: unknown[]) => getUserEditValuesMock(...args),
  updateUser: (...args: unknown[]) => updateUserMock(...args),
}));

const sampleValues = {
  id: "s1",
  role: "staff" as const,
  name: "Elena Rostova",
  email: "elena@example.com",
  phone: "555-1234",
  region: "Europe",
  status: "Online",
  capacity: 5,
  staffRank: "junior" as const,
};

test("renders nothing when staffId is null", () => {
  const { container } = render(
    <EditStaffModal staffId={null} onClose={vi.fn()} onUpdated={vi.fn()} />
  );
  expect(container).toBeEmptyDOMElement();
});

test("fetches and prefills the staff member's current values", async () => {
  getUserEditValuesMock.mockResolvedValue(sampleValues);
  render(
    <EditStaffModal staffId="s1" onClose={vi.fn()} onUpdated={vi.fn()} />
  );
  await waitFor(() => expect(getUserEditValuesMock).toHaveBeenCalledWith("s1"));
  expect(await screen.findByDisplayValue("Elena Rostova")).toBeInTheDocument();
  expect(screen.getByLabelText(/region/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/status/i)).toBeInTheDocument();
  expect(screen.getByLabelText(/capacity/i)).toBeInTheDocument();
});

test("submits the edited fields via updateUser and calls onUpdated/onClose", async () => {
  getUserEditValuesMock.mockResolvedValue(sampleValues);
  updateUserMock.mockResolvedValue({ success: true });
  const onUpdated = vi.fn();
  const onClose = vi.fn();
  render(
    <EditStaffModal staffId="s1" onClose={onClose} onUpdated={onUpdated} />
  );
  await screen.findByDisplayValue("Elena Rostova");
  await userEvent.click(screen.getByRole("button", { name: /save/i }));
  await waitFor(() =>
    expect(updateUserMock).toHaveBeenCalledWith(
      "s1",
      expect.objectContaining({ name: "Elena Rostova", staffRank: "junior" })
    )
  );
  expect(onUpdated).toHaveBeenCalled();
  expect(onClose).toHaveBeenCalled();
});

test("shows a rank select with the current value for a staff account", async () => {
  getUserEditValuesMock.mockResolvedValue(sampleValues);
  render(
    <EditStaffModal staffId="s1" onClose={vi.fn()} onUpdated={vi.fn()} />
  );
  expect(await screen.findByDisplayValue("Junior")).toBeInTheDocument();
});

test("shows the error returned by updateUser and does not close", async () => {
  getUserEditValuesMock.mockResolvedValue(sampleValues);
  updateUserMock.mockResolvedValue({ error: "That email is already in use." });
  const onClose = vi.fn();
  render(
    <EditStaffModal staffId="s1" onClose={onClose} onUpdated={vi.fn()} />
  );
  await screen.findByDisplayValue("Elena Rostova");
  await userEvent.click(screen.getByRole("button", { name: /save/i }));
  expect(await screen.findByRole("alert")).toHaveTextContent(
    "That email is already in use."
  );
  expect(onClose).not.toHaveBeenCalled();
});
