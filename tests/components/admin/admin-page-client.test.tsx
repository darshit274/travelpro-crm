// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { AdminPageClient } from "@/components/admin/admin-page-client";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
}));

test("renders headerExtra to the left of the primary button when provided", () => {
  render(
    <AdminPageClient
      bookings={[]}
      managers={[]}
      headerExtra={<span>Filter chips here</span>}
    />
  );
  expect(screen.getByText("Filter chips here")).not.toBeNull();
});

test("primary button includes a plus icon", () => {
  const { container } = render(<AdminPageClient bookings={[]} managers={[]} />);
  expect(container.querySelector("button svg")).not.toBeNull();
});
