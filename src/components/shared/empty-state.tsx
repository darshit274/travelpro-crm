import { Icon, type IconName } from "@/components/shared/icon";

/**
 * Shared "nothing here yet" panel for the customer and staff portal
 * pages — same card shape as the admin portal's content cards
 * (rounded-3xl, white, slate border), just centered with an icon and a
 * short explanation.
 */
export function PortalEmptyState(props: {
  icon: IconName;
  title: string;
  message: string;
}): JSX.Element {
  const { icon, title, message } = props;

  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center shadow-sm">
      <Icon name={icon} className="mx-auto h-8 w-8 text-slate-300" />
      <h2 className="mt-3 text-lg font-bold text-slate-900">{title}</h2>
      <p className="mt-1 text-sm text-slate-500">{message}</p>
    </div>
  );
}
