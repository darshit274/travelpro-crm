import {
  BarChart3,
  BellRing,
  Briefcase,
  CalendarCheck,
  CalendarDays,
  Compass,
  CreditCard,
  DollarSign,
  Download,
  Eye,
  FileText,
  Headphones,
  LayoutDashboard,
  LogOut,
  Mail,
  Map,
  MapPin,
  MessageSquare,
  Phone,
  Pencil,
  Plane,
  PlaneTakeoff,
  Plus,
  Repeat,
  Search,
  Sparkles,
  Ticket,
  Trash2,
  UserCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";

/**
 * Explicit map of every kebab-case icon name actually used across the
 * codebase (matching the `data-lucide` attribute names used in the
 * prototype, e.g. "bar-chart-3") to its real `lucide-react` named export.
 *
 * Deliberately not a runtime string-key lookup over `import * as icons from
 * "lucide-react"` — that namespace import prevents tree-shaking and ships
 * the whole icon set (~948KB) to every portal route. Importing only the
 * icons actually used lets the bundler tree-shake the rest away. When a new
 * icon name is needed, add its named import above and an entry below.
 */
const ICONS = {
  "bar-chart-3": BarChart3,
  "bell-ring": BellRing,
  briefcase: Briefcase,
  "calendar-check": CalendarCheck,
  "calendar-days": CalendarDays,
  compass: Compass,
  "credit-card": CreditCard,
  "dollar-sign": DollarSign,
  download: Download,
  eye: Eye,
  "file-text": FileText,
  headphones: Headphones,
  "layout-dashboard": LayoutDashboard,
  "log-out": LogOut,
  mail: Mail,
  map: Map,
  "map-pin": MapPin,
  "message-square": MessageSquare,
  pencil: Pencil,
  phone: Phone,
  plane: Plane,
  "plane-takeoff": PlaneTakeoff,
  plus: Plus,
  repeat: Repeat,
  search: Search,
  sparkles: Sparkles,
  ticket: Ticket,
  "trash-2": Trash2,
  "user-check": UserCheck,
  users: Users,
  wallet: Wallet,
  x: X,
} as const;

/**
 * The exact union of kebab-case icon names `Icon` recognizes. Exported so
 * other components that accept/forward an icon name (e.g. `NavPage.icon`,
 * `KpiCard`'s `icon` prop) can type it precisely instead of a bare
 * `string`, keeping the typo-is-a-compile-error guarantee end to end.
 */
export type IconName = keyof typeof ICONS;

/**
 * Renders a Lucide icon by its kebab-case name (matching the `data-lucide`
 * attribute names used in the prototype, e.g. "bar-chart-3"). The `name`
 * prop is typed as the exact union of keys in `ICONS`, so a typo'd icon
 * name is a TypeScript compile error rather than a silent null render —
 * the runtime fallback below is kept only for defense-in-depth (e.g. a
 * value that bypassed the type system).
 */
export function Icon(props: {
  name: IconName;
  className?: string;
}): JSX.Element | null {
  const { name, className } = props;

  const LucideIcon = ICONS[name];

  if (!LucideIcon) {
    return null;
  }

  return <LucideIcon className={className} />;
}
