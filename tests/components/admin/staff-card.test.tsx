// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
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
      }}
      assignedBookings={[{ id: "b1", customerName: "Sarah Jenkins", destination: "Bali" }]}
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
      }}
      assignedBookings={[]}
    />,
  );
  expect(screen.getByText("Unassigned")).toBeInTheDocument();
  expect(screen.getByText("Not yet rated")).toBeInTheDocument();
  expect(screen.getByText("Available for new trip assignments")).toBeInTheDocument();
});
