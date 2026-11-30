import type { HTMLAttributes, ReactNode } from "react";

interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: "section" | "div" | "article" | "aside";
  children: ReactNode;
}

/** A restrained surface: one border, one radius, no shadow stack. */
export function Card({ as: Tag = "section", className = "", children, ...rest }: CardProps) {
  return (
    <Tag className={`card ${className}`.trim()} {...rest}>
      {children}
    </Tag>
  );
}
