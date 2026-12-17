// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";

test("renders nothing when open is false", () => {
  const { container } = render(
    <ConfirmDialog open={false} title="Delete trip?" message="This can't be undone." onConfirm={vi.fn()} onCancel={vi.fn()} />
  );
  expect(container).toBeEmptyDOMElement();
});

test("renders the title and message, and calls onConfirm/onCancel", async () => {
  const onConfirm = vi.fn();
  const onCancel = vi.fn();
  render(
    <ConfirmDialog open title="Delete trip?" message="This can't be undone." onConfirm={onConfirm} onCancel={onCancel} />
  );
  expect(screen.getByText("Delete trip?")).toBeInTheDocument();
  expect(screen.getByText("This can't be undone.")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Delete" }));
  expect(onConfirm).toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
  expect(onCancel).toHaveBeenCalled();
});

test("uses a custom confirmLabel and shows an error message", () => {
  render(
    <ConfirmDialog open title="t" message="m" confirmLabel="Remove" error="Something went wrong." onConfirm={vi.fn()} onCancel={vi.fn()} />
  );
  expect(screen.getByRole("button", { name: "Remove" })).toBeInTheDocument();
  expect(screen.getByRole("alert")).toHaveTextContent("Something went wrong.");
});

test("disables the confirm button while isSubmitting", () => {
  render(
    <ConfirmDialog open title="t" message="m" isSubmitting onConfirm={vi.fn()} onCancel={vi.fn()} />
  );
  expect(screen.getByRole("button", { name: "Delete" })).toBeDisabled();
});
