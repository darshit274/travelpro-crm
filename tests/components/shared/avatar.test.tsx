// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { Avatar } from "@/components/shared/avatar";

test("renders an img when avatarUrl is set", () => {
  const { container } = render(
    <Avatar
      name="Sarah Jenkins"
      avatarUrl="https://example.com/a.png"
      sizeClassName="w-10 h-10"
    />,
  );
  expect(container.querySelector("img")?.getAttribute("src")).toBe(
    "https://example.com/a.png",
  );
});

test("renders the first-letter initial when avatarUrl is null", () => {
  render(<Avatar name="Sarah Jenkins" avatarUrl={null} sizeClassName="w-10 h-10" />);
  expect(screen.getByText("S")).not.toBeNull();
});

test("renders the first-letter initial when avatarUrl is undefined", () => {
  render(<Avatar name="Sarah Jenkins" sizeClassName="w-10 h-10" />);
  expect(screen.getByText("S")).not.toBeNull();
});

test("renders the first-letter initial when avatarUrl is an empty string", () => {
  render(<Avatar name="Sarah Jenkins" avatarUrl="" sizeClassName="w-10 h-10" />);
  expect(screen.getByText("S")).not.toBeNull();
});

test("applies default roundedClassName and colorClassName when omitted", () => {
  render(<Avatar name="Sarah Jenkins" sizeClassName="w-10 h-10" />);
  const div = screen.getByText("S");
  expect(div.className).toContain("rounded-full");
  expect(div.className).toContain("bg-sky-100");
  expect(div.className).toContain("text-sky-700");
});

test("applies custom roundedClassName and colorClassName when provided", () => {
  render(
    <Avatar
      name="Sarah Jenkins"
      sizeClassName="w-10 h-10"
      roundedClassName="rounded-md"
      colorClassName="bg-rose-100 text-rose-700"
    />,
  );
  const div = screen.getByText("S");
  expect(div.className).toContain("rounded-md");
  expect(div.className).toContain("bg-rose-100");
  expect(div.className).toContain("text-rose-700");
});
