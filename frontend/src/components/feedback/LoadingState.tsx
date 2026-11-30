import { Skeleton } from "../ui/Skeleton";

/** Matches the height of the answer-tools block it replaces. */
export function LoadingState({ label, height = 56 }: { label: string; height?: number }) {
  return (
    <div className="loading-state">
      <Skeleton height={height} rounded={12} label={label} />
      <p className="loading-state__text">{label}</p>
    </div>
  );
}
