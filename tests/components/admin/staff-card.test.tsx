// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StaffCard } from "@/components/admin/staff-card";

test("renders staff name, region, status, rating, capacity usage, and assigned trips", () => {
  render(
    <StaffCard
      staff={{
        id: "s1",
        name: "Elena Rostova",
        region: "Europe",
        status: "Online",
        rating: 4.9,
        capacity: 5,
        avatarUrl: null,
      }}
      assignedBookings={[
        { id: "b1", bookingCode: "TP-00001", customerName: "Sarah Jenkins", destination: "Bali" },
      ]}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
    />,
  );
  expect(screen.getByText("Elena Rostova")).toBeInTheDocument();
  expect(screen.getByText("Online")).toBeInTheDocument();
  expect(screen.getByText("Europe")).toBeInTheDocument();
  expect(screen.getByText(/4\.9/)).toBeInTheDocument();
  expect(screen.getByText("1/5 trips")).toBeInTheDocument();
  expect(screen.getByText(/Sarah Jenkins/)).toBeInTheDocument();
  expect(screen.getByText(/Bali/)).toBeInTheDocument();
});

test("renders 'Unassigned' for a null region and 'Not yet rated' for a null rating", () => {
  render(
    <StaffCard
      staff={{
        id: "s2",
        name: "New Hire",
        region: null,
        status: "Online",
        rating: null,
        capacity: 5,
        avatarUrl: null,
      }}
      assignedBookings={[]}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
    />,
  );
  expect(screen.getByText("Unassigned")).toBeInTheDocument();
  expect(screen.getByText("Not yet rated")).toBeInTheDocument();
  expect(screen.getByText("Available for new trip assignments")).toBeInTheDocument();
});

test("prefers a real avatar photo over the initial when avatarUrl is set", () => {
  const staff = {
    id: "s1",
    name: "Elena Rostova",
    region: null,
    status: null,
    rating: null,
    capacity: null,
    avatarUrl: "https://example.com/e.png",
  };
  const { container } = render(
    <StaffCard staff={staff} assignedBookings={[]} onEdit={vi.fn()} onDelete={vi.fn()} />
  );
  expect(container.querySelector("img")?.getAttribute("src")).toBe("https://example.com/e.png");
});

test("shows the booking id tag on each managed-trip row", () => {
  const staff = {
    id: "s1",
    name: "Elena Rostova",
    region: null,
    status: null,
    rating: null,
    capacity: null,
    avatarUrl: null,
  };
  render(
    <StaffCard
      staff={staff}
      assignedBookings={[
        { id: "b1", bookingCode: "TP-00001", customerName: "Sarah Jenkins", destination: "Bali" },
      ]}
      onEdit={vi.fn()}
      onDelete={vi.fn()}
    />,
  );
  expect(screen.getByText("#TP-00001")).not.toBeNull();
});

test("clicking Edit calls onEdit, clicking Delete calls onDelete", async () => {
  const onEdit = vi.fn();
  const onDelete = vi.fn();
  render(
    <StaffCard staff={{ id: "s1", name: "Elena", region: null, status: null, rating: null, capacity: null, avatarUrl: null }} assignedBookings={[]} onEdit={onEdit} onDelete={onDelete} />
  );
  await userEvent.click(screen.getByRole("button", { name: /edit/i }));
  expect(onEdit).toHaveBeenCalled();
  await userEvent.click(screen.getByRole("button", { name: /delete/i }));
  expect(onDelete).toHaveBeenCalled();
});
