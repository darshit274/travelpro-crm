// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { Icon } from "@/components/shared/icon";

test("renders the matching lucide icon for a known kebab-case name", () => {
  const { container } = render(<Icon name="compass" className="w-5 h-5" />);
  expect(container.querySelector("svg")).not.toBeNull();
});

test("renders nothing for an unknown icon name", () => {
  const { container } = render(<Icon name="not-a-real-icon" />);
  expect(container.firstChild).toBeNull();
});

test("renders icon names with embedded digits (bar-chart-3 -> BarChart3)", () => {
  const { container } = render(<Icon name="bar-chart-3" />);
  expect(container.querySelector("svg")).not.toBeNull();
});
