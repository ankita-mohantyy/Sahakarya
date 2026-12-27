import type { InputHTMLAttributes } from "react";

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`min-h-11 w-full rounded border border-indigo/25 bg-paper px-3 py-2 text-indigo placeholder:text-ink-soft/80 disabled:bg-limewash ${className}`}
      {...props}
    />
  );
}
