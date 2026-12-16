/**
 * Thin placeholder rendered by every portal page until Plans 2-4 replace it
 * with real content. Keeps all 13 page files down to a one-line wrapper
 * instead of duplicating this markup.
 */
export function PortalPlaceholder({ title }: { title: string }): JSX.Element {
  return (
    <div className="flex flex-col items-start gap-2">
      <h2 className="text-xl font-semibold text-gray-900">{title}</h2>
      <p className="text-sm text-gray-500">Coming soon.</p>
    </div>
  );
}
