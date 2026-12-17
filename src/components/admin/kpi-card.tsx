import { Icon, type IconName } from "@/components/shared/icon";

/**
 * Small presentational KPI stat card for the admin overview page. Matches
 * the prototype's `kpiCard()` HTML helper (rounded card, icon in a colored
 * circle, title/value/subtitle text). Pure props-in, markup-out — no
 * client-side state, so it does not need "use client".
 */
export function KpiCard(props: {
  title: string;
  value: string;
  subtitle: string;
  icon: IconName;
  colorClassName: string;
}) {
  const { title, value, subtitle, icon, colorClassName } = props;

  return (
    <div className="bg-white p-5 rounded-3xl border border-slate-200 shadow-sm flex items-start justify-between">
      <div>
        <p className="text-xs font-semibold text-slate-500">{title}</p>
        <p className="text-2xl font-extrabold text-slate-900 mt-1.5">{value}</p>
        <p className="text-[11px] text-slate-400 mt-1">{subtitle}</p>
      </div>
      <div className={`p-3 rounded-2xl ${colorClassName}`}>
        <Icon name={icon} className="w-5 h-5" />
      </div>
    </div>
  );
}
