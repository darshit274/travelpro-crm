// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { KpiCard } from "@/components/admin/kpi-card";

test("renders the title, value, and subtitle text", () => {
  render(
    <KpiCard
      title="Live Ongoing Trips"
      value="3"
      subtitle="Active travelers right now"
      icon="plane-takeoff"
      colorClassName="text-sky-600 bg-sky-50"
    />
  );
  expect(screen.getByText("Live Ongoing Trips")).toBeInTheDocument();
  expect(screen.getByText("3")).toBeInTheDocument();
  expect(screen.getByText("Active travelers right now")).toBeInTheDocument();
});
