// @vitest-environment jsdom
import { expect, test, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { PortalShell } from "@/components/portal-shell";
import { navConfig } from "@/config/nav";

vi.mock("next/navigation", () => ({
  usePathname: () => "/admin/overview",
}));

test("renders an icon and the label for each nav page", () => {
  render(
    <PortalShell badge="Admin Portal" pages={navConfig.admin.pages} userName="Alex Morgan" userRole="admin">
      {null}
    </PortalShell>,
  );
  expect(screen.getByText("All Ongoing Trips")).not.toBeNull();
  expect(document.querySelectorAll("nav svg").length).toBe(navConfig.admin.pages.length);
});

test("renders the user's initial when no avatarUrl is passed", () => {
  render(
    <PortalShell badge="Admin Portal" pages={navConfig.admin.pages} userName="Alex Morgan" userRole="admin">
      {null}
    </PortalShell>,
  );
  expect(screen.getByText("A")).not.toBeNull();
});
