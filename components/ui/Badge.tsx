import type { HTMLAttributes } from "react";

export function Badge({ className = "", ...props }: HTMLAttributes<HTMLSpanElement>) {
  return (
    <span
      className={`inline-flex rounded border border-neem/20 bg-neem/10 px-2 py-1 text-xs font-semibold text-neem ${className}`}
      {...props}
    />
  );
}
