/**
 * Renders a person's avatar: an `<img>` when `avatarUrl` is a non-empty
 * string, otherwise a colored circle (or other shape, via `roundedClassName`)
 * containing the uppercased first letter of `name`.
 */
export function Avatar(props: {
  name: string;
  avatarUrl?: string | null;
  sizeClassName: string;
  roundedClassName?: string;
  colorClassName?: string;
}): JSX.Element {
  const {
    name,
    avatarUrl,
    sizeClassName,
    roundedClassName = "rounded-full",
    colorClassName = "bg-sky-100 text-sky-700",
  } = props;

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt={name}
        className={`${sizeClassName} ${roundedClassName} object-cover`}
      />
    );
  }

  return (
    <div
      className={`${sizeClassName} ${roundedClassName} ${colorClassName} flex items-center justify-center font-medium`}
    >
      {name.charAt(0).toUpperCase()}
    </div>
  );
}
