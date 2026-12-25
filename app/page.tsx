import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { getImpactSummary } from "@/lib/impact";
import { formatRs } from "@/lib/money";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  let summary;
  let impactError = "";
  try {
    summary = await getImpactSummary();
  } catch (error) {
    impactError = error instanceof Error ? error.message : "Impact numbers are temporarily unavailable.";
  }

  const entries = [
    { label: "Lend an item", href: "/items/new", style: "bg-emerald-700 text-white" },
    { label: "Borrow an item", href: "/search", style: "border border-emerald-700 text-emerald-800" },
    { label: "I'm moving out", href: "/movers?mode=out", style: "border border-slate-300 text-slate-900" },
    { label: "I'm new here", href: "/movers?mode=in", style: "border border-slate-300 text-slate-900" },
  ];
  const steps = [
    "List",
    "Search and book",
    "Pay fee + deposit",
    "Check-out photos",
    "Return check",
    "Rate and ShareScore",
  ];

  return (
    <div className="space-y-8">
      <section className="rounded-2xl bg-emerald-900 px-5 py-10 text-white sm:px-8">
        <p className="text-sm font-semibold text-emerald-200">Share more. Own less.</p>
        <h1 className="mt-2 max-w-xl text-3xl font-bold sm:text-5xl">Sahakarya: borrow what you need, lend what you have.</h1>
        <p className="mt-4 max-w-xl text-sm text-emerald-50">A neighbourhood sharing community for Bengaluru.</p>
        <div className="mt-6 grid grid-cols-2 gap-3">
          {entries.map((entry) => (
            <Link className={`flex min-h-14 items-center justify-center rounded-lg px-3 text-center text-sm font-semibold ${entry.style}`} href={entry.href} key={entry.label}>
              {entry.label}
            </Link>
          ))}
        </div>
      </section>

      {summary ? (
        <section aria-label="Live community impact" className="grid grid-cols-2 gap-3 rounded-xl border border-emerald-100 bg-emerald-50 p-4 sm:grid-cols-5">
          {[
            ["Shared transactions", summary.sharedTransactions],
            ["Repeat use", summary.repeatUse],
            ["Purchases avoided", summary.potentialPurchasesAvoided],
            ["Est. savings", formatRs(summary.estimatedSavingsPaise)],
            ["Est. CO2e", `${summary.estimatedCo2eKg.toLocaleString("en-IN", { maximumFractionDigits: 1 })} kg`],
          ].map(([label, value]) => (
            <div key={String(label)}>
              <p className="text-xs text-emerald-900">{label}</p>
              <p className="mt-1 font-bold text-emerald-950">{value}</p>
            </div>
          ))}
          <p className="col-span-full text-xs text-emerald-900">Estimates based on borrower self-reports and category assumptions.</p>
        </section>
      ) : (
        <Card><p className="text-sm text-slate-600">{impactError}</p></Card>
      )}

      <section>
        <h2 className="text-xl font-bold">How it works</h2>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
          {steps.map((step, index) => (
            <Card className="p-3" key={step}>
              <span className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-xs font-bold text-emerald-900">{index + 1}</span>
              <p className="mt-2 text-sm font-semibold">{step}</p>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
