// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { Icon } from "@/components/shared/icon";

test("renders the matching lucide icon for a known kebab-case name", () => {
  const { container } = render(<Icon name="compass" className="w-5 h-5" />);
  expect(container.querySelector("svg")).not.toBeNull();
});

test("renders nothing for an unknown icon name", () => {
  // `name` is typed as the exact union of recognized icon names, so a
  // bad value only reaches `Icon` by bypassing the type system (e.g. data
  // from an untyped source) — simulate that here with a type assertion,
  // while still confirming the runtime fallback doesn't crash.
  const { container } = render(
    <Icon name={"not-a-real-icon" as unknown as Parameters<typeof Icon>[0]["name"]} />,
  );
  expect(container.firstChild).toBeNull();
});

test("renders icon names with embedded digits (bar-chart-3 -> BarChart3)", () => {
  const { container } = render(<Icon name="bar-chart-3" />);
  expect(container.querySelector("svg")).not.toBeNull();
});

test("renders the pencil and trash-2 icons", () => {
  const { container: pencil } = render(<Icon name="pencil" />);
  expect(pencil.querySelector("svg")).toBeInTheDocument();
  const { container: trash } = render(<Icon name="trash-2" />);
  expect(trash.querySelector("svg")).toBeInTheDocument();
});

test("renders the icons added for the landing/auth pages", () => {
  const names = [
    "arrow-right",
    "calendar-clock",
    "check",
    "check-circle-2",
    "globe",
    "log-in",
    "message-square-heart",
    "mountain",
    "palmtree",
    "trending-up",
  ] as const;
  for (const name of names) {
    const { container } = render(<Icon name={name} />);
    expect(container.querySelector("svg")).toBeInTheDocument();
  }
});
