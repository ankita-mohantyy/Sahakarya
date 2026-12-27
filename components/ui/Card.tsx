import type { HTMLAttributes } from "react";

export function Card({ className = "", ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={`border border-indigo/15 bg-paper p-4 ${className}`}
      {...props}
    />
  );
}
