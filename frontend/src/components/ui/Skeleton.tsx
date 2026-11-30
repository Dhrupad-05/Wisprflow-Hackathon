/**
 * A real layout reservation, never decoration.
 *
 * Every skeleton used by the app mirrors the final component's box so the
 * transition does not move the surrounding layout.
 */
export function Skeleton({
  height,
  width = "100%",
  rounded = 8,
  lines = 1,
  gap = 8,
  label,
}: {
  height: number;
  width?: number | string;
  rounded?: number;
  lines?: number;
  gap?: number;
  label?: string;
}) {
  return (
    <div
      className="skeleton"
      data-testid="skeleton"
      role="status"
      aria-live="polite"
      aria-busy="true"
      aria-label={label ?? "Loading"}
    >
      {Array.from({ length: lines }).map((_, index) => (
        <div
          key={index}
          className="skeleton__line"
          style={{
            height: `${height}px`,
            width: index === lines - 1 && lines > 1 ? "72%" : width,
            borderRadius: `${rounded}px`,
            marginBottom: index === lines - 1 ? 0 : `${gap}px`,
          }}
        />
      ))}
    </div>
  );
}
