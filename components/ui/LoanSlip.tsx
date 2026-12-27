import type { HTMLAttributes, ReactNode } from "react";

type LoanSlipProps = HTMLAttributes<HTMLDivElement> & {
  children: ReactNode;
  stamp?: "returned" | "disputed";
};

export function LoanSlip({ children, className = "", stamp, ...props }: LoanSlipProps) {
  return (
    <section className={`loan-slip ${className}`} {...props}>
      {children}
      {stamp && (
        <span className={`loan-stamp absolute right-4 top-4 max-w-36 rounded border-2 px-2 py-1 text-center text-xs font-bold leading-tight ${stamp === "returned" ? "border-neem text-neem" : "border-madder text-madder"}`}>
          {stamp === "returned" ? "Returned in good condition" : "Disputed"}
        </span>
      )}
    </section>
  );
}
