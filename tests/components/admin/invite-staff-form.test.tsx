// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { InviteStaffForm } from "@/components/admin/invite-staff-form";

test("submits name/email with role=staff to /api/users/invite and shows a success message", async () => {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    status: 201,
    json: async () => ({ id: "new-id" }),
  });
  render(<InviteStaffForm />);
  await userEvent.type(screen.getByLabelText("Name"), "Jamie Lee");
  await userEvent.type(screen.getByLabelText("Email"), "jamie@example.com");
  await userEvent.click(screen.getByText("Invite"));
  expect(global.fetch).toHaveBeenCalledWith(
    "/api/users/invite",
    expect.objectContaining({
      method: "POST",
      body: JSON.stringify({ email: "jamie@example.com", name: "Jamie Lee", role: "staff" }),
    }),
  );
  expect(await screen.findByText(/invited/i)).toBeInTheDocument();
});

test("shows the server's error message when the invite fails", async () => {
  global.fetch = vi.fn().mockResolvedValue({
    ok: false,
    status: 403,
    json: async () => ({ error: "Forbidden" }),
  });
  render(<InviteStaffForm />);
  await userEvent.type(screen.getByLabelText("Name"), "Jamie Lee");
  await userEvent.type(screen.getByLabelText("Email"), "jamie@example.com");
  await userEvent.click(screen.getByText("Invite"));
  expect(await screen.findByText("Forbidden")).toBeInTheDocument();
});
