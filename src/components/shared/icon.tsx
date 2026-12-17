import * as icons from "lucide-react";

/**
 * Renders a Lucide icon by its kebab-case name (matching the `data-lucide`
 * attribute names used in the prototype, e.g. "bar-chart-3"). Converts the
 * name to the PascalCase key `lucide-react` exports under (e.g.
 * "bar-chart-3" -> "BarChart3") and renders that component. Returns `null`
 * if no matching icon exists, instead of throwing.
 */
export function Icon(props: {
  name: string;
  className?: string;
}): JSX.Element | null {
  const { name, className } = props;

  const pascalName = name
    .split("-")
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join("");

  const LucideIcon = (icons as unknown as Record<string, icons.LucideIcon>)[
    pascalName
  ];

  if (!LucideIcon) {
    return null;
  }

  return <LucideIcon className={className} />;
}
