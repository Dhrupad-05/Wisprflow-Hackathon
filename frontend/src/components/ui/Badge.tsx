import type { ReactNode } from "react";

export function Badge({
  children,
  tone = "neutral",
  className = "",
}: {
  children: ReactNode;
  tone?: "neutral" | "sage" | "cream" | "coral" | "burgundy";
  className?: string;
}) {
  return (
    <span className={`badge badge--${tone} ${className}`.trim()}>{children}</span>
  );
}
