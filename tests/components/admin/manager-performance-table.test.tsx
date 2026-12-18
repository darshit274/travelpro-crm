// @vitest-environment jsdom
import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { ManagerPerformanceTable } from "@/components/admin/manager-performance-table";

test("renders one row per manager with booking count and revenue total", () => {
  render(
    <ManagerPerformanceTable
      rows={[{ managerName: "Elena Rostova", bookingCount: 3, revenueTotal: "$12,000" }]}
    />
  );

  expect(screen.getByText("Elena Rostova")).toBeInTheDocument();
  expect(screen.getByText("$12,000")).toBeInTheDocument();
});

test("shows a placeholder when there are no managers to report on", () => {
  render(<ManagerPerformanceTable rows={[]} />);

  expect(screen.getByText(/no bookings yet/i)).toBeInTheDocument();
});
