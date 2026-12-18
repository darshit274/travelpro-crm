// @vitest-environment jsdom
import { afterEach, expect, test, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CheckpointList, type CheckpointRowData } from "@/components/staff/checkpoint-list";

const refreshMock = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: refreshMock }),
}));

const markCheckpointCompleteMock = vi.fn();
vi.mock("@/app/(portal)/staff/actions", () => ({
  markCheckpointComplete: (...args: unknown[]) => markCheckpointCompleteMock(...args),
}));

const checkpoint: CheckpointRowData = {
  id: "cp-1",
  taskDescription: "Zurich airport pickup",
  scheduledTime: new Date(Date.now() + 40 * 60 * 1000).toISOString(),
  isOverdue: false,
  customerName: "Sarah Jenkins",
  destination: "Zurich, Switzerland",
};

afterEach(() => {
  vi.clearAllMocks();
});

test("shows the all-caught-up state with an empty list", () => {
  render(<CheckpointList checkpoints={[]} />);
  expect(screen.getByText("All caught up")).toBeInTheDocument();
});

test("renders a pending checkpoint with its customer/destination", () => {
  render(<CheckpointList checkpoints={[checkpoint]} />);
  expect(screen.getByText("Zurich airport pickup")).toBeInTheDocument();
  expect(screen.getByText(/Sarah Jenkins/)).toBeInTheDocument();
});

test("marking a checkpoint complete removes it from the list and refreshes", async () => {
  markCheckpointCompleteMock.mockResolvedValue({ success: true });
  const user = userEvent.setup();

  render(<CheckpointList checkpoints={[checkpoint]} />);
  await user.click(screen.getByRole("button", { name: "Mark complete" }));

  await waitFor(() => {
    expect(screen.getByText("All caught up")).toBeInTheDocument();
  });
  expect(markCheckpointCompleteMock).toHaveBeenCalledWith("cp-1");
  expect(refreshMock).toHaveBeenCalled();
});

test("shows the server's error and keeps the row when marking complete fails", async () => {
  markCheckpointCompleteMock.mockResolvedValue({ error: "Checkpoint not found." });
  const user = userEvent.setup();

  render(<CheckpointList checkpoints={[checkpoint]} />);
  await user.click(screen.getByRole("button", { name: "Mark complete" }));

  await waitFor(() => {
    expect(screen.getByText("Checkpoint not found.")).toBeInTheDocument();
  });
  expect(screen.getByText("Zurich airport pickup")).toBeInTheDocument();
});
