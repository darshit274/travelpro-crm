// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { RevenueChart } from "@/components/admin/revenue-chart";

test("renders one bar per month with its label and formatted amount", () => {
  render(
    <RevenueChart
      months={[
        { label: "Jan", amount: 62000 },
        { label: "Feb", amount: 78000 },
      ]}
    />
  );
  expect(screen.getByText("Jan")).toBeInTheDocument();
  expect(screen.getByText("Feb")).toBeInTheDocument();
  expect(screen.getByText("$62,000")).toBeInTheDocument();
  expect(screen.getByText("$78,000")).toBeInTheDocument();
});

test("renders headerExtra next to the heading when provided", () => {
  render(
    <RevenueChart
      months={[{ label: "Jan", amount: 62000 }]}
      headerExtra={<button>Export CSV</button>}
    />
  );
  expect(screen.getByText("Export CSV")).toBeInTheDocument();
  expect(screen.getByText("Monthly Booking Revenue")).toBeInTheDocument();
});

test("omits headerExtra output when not provided", () => {
  render(<RevenueChart months={[{ label: "Jan", amount: 62000 }]} />);
  expect(screen.queryByText("Export CSV")).not.toBeInTheDocument();
  expect(screen.getByText("Monthly Booking Revenue")).toBeInTheDocument();
});

test("renders no bars and does not throw with an empty months array", () => {
  render(<RevenueChart months={[]} />);
  expect(document.body.textContent).not.toMatch(/NaN|Infinity/);
});
