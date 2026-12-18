import type { UserRole } from "@/lib/auth/roles";
import type { IconName } from "@/components/shared/icon";

/**
 * One entry in a portal's sidebar navigation.
 */
export interface NavPage {
  id: string;
  label: string;
  href: string;
  icon: IconName;
}

export interface RoleNav {
  badge: string;
  pages: NavPage[];
}

/**
 * Per-role sidebar navigation, matching the original prototype's confirmed
 * information architecture exactly (labels, ordering).
 *
 * Each role's `pages[0].href` must equal `ROLE_HOME_PATH[role]` from
 * `@/lib/auth/roles` — Task 7's login/middleware redirect there, so the nav
 * must agree that it's "home" too.
 */
export const navConfig: Record<UserRole, RoleNav> = {
  admin: {
    badge: "Admin Portal",
    pages: [
      { id: "overview", label: "Overview", href: "/admin/overview", icon: "layout-dashboard" },
      { id: "trips", label: "All Ongoing Trips", href: "/admin/trips", icon: "map" },
      { id: "customers", label: "Customers & Bookings", href: "/admin/customers", icon: "users" },
      { id: "staff", label: "Trip Managers (Staff)", href: "/admin/staff", icon: "user-check" },
      { id: "reports", label: "Revenue & Reports", href: "/admin/reports", icon: "bar-chart-3" },
      { id: "calendar", label: "Calendar", href: "/admin/calendar", icon: "calendar-days" },
      { id: "activity", label: "Activity Log", href: "/admin/activity", icon: "history" },
      { id: "trash", label: "Trash", href: "/admin/trash", icon: "trash-2" },
    ],
  },
  staff: {
    badge: "Staff Portal",
    pages: [
      { id: "my-trips", label: "My Assigned Trips", href: "/staff/my-trips", icon: "briefcase" },
      { id: "checkpoints", label: "Today's Checkpoints", href: "/staff/checkpoints", icon: "calendar-check" },
      { id: "inbox", label: "Customer Inbox", href: "/staff/inbox", icon: "message-square" },
      { id: "vouchers", label: "Vouchers & Tickets", href: "/staff/vouchers", icon: "file-text" },
      { id: "calendar", label: "Calendar", href: "/staff/calendar", icon: "calendar-days" },
    ],
  },
  customer: {
    badge: "Customer Portal",
    pages: [
      { id: "my-trip", label: "My Active Trip", href: "/customer/my-trip", icon: "plane" },
      { id: "itinerary", label: "Daily Itinerary", href: "/customer/itinerary", icon: "calendar-days" },
      { id: "wallet", label: "Tickets & Vouchers", href: "/customer/wallet", icon: "ticket" },
      { id: "manager", label: "My Trip Manager", href: "/customer/manager", icon: "headphones" },
    ],
  },
};
