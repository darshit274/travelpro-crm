// @vitest-environment jsdom
import { expect, test } from "vitest";
import { render, screen } from "@testing-library/react";
import { MonthCalendar } from "@/components/shared/month-calendar";

test("renders a dot/label for each event on its day", () => {
  render(
    <MonthCalendar
      month={new Date("2026-01-01")}
      events={[{ date: "2026-01-15", label: "Bali departs" }]}
    />
  );

  expect(screen.getByText("Bali departs")).toBeInTheDocument();
});

test("renders every event on the same day, not just the last one", () => {
  render(
    <MonthCalendar
      month={new Date("2026-01-01")}
      events={[
        { date: "2026-01-15", label: "Bali departs" },
        { date: "2026-01-15", label: "Pickup" },
      ]}
    />
  );

  expect(screen.getByText("Bali departs")).toBeInTheDocument();
  expect(screen.getByText("Pickup")).toBeInTheDocument();
});
