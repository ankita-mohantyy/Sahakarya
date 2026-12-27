import Link from "next/link";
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

  const steps = [
    ["List", "A neighbour adds an item they can share."],
    ["Find", "Choose an item and dates that work for you."],
    ["Request", "Send the lender a booking request."],
    ["Confirm", "Pay the rental fee and refundable deposit."],
    ["Handover", "Both neighbours record the item’s condition."],
    ["Return", "Log the return and rate the exchange."],
  ];

  return (
    <div className="space-y-12">
      <section className="border-y border-indigo/15 py-9 sm:py-14">
        <div className="max-w-3xl">
          <h1 className="max-w-2xl text-4xl font-bold leading-[1.05] sm:text-6xl">Borrow from a neighbour, not a shop.</h1>
          <p className="mt-5 max-w-xl text-base leading-7 text-ink-soft">
            Find useful things nearby, share what you own, and keep each loan clear from handover to return.
          </p>
        </div>
        <Link aria-label="Search items by area and dates" className="mt-8 grid min-h-16 gap-3 border border-indigo/20 bg-paper p-3 sm:grid-cols-[1.2fr_1fr_auto] sm:items-center sm:p-2 sm:pl-4" href="/search">
          <span className="text-sm">
            <span className="block font-semibold text-indigo">Area</span>
            <span className="text-ink-soft">Choose a neighbourhood</span>
          </span>
          <span className="border-t border-indigo/15 pt-2 text-sm sm:border-l sm:border-t-0 sm:pl-4 sm:pt-0">
            <span className="block font-semibold text-indigo">Dates</span>
            <span className="text-ink-soft">When do you need it?</span>
          </span>
          <span className="flex min-h-11 items-center justify-center rounded bg-indigo px-5 text-sm font-semibold text-paper">Search items</span>
        </Link>
        <div className="mt-4 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold">
          <Link className="min-h-11 content-center text-neem underline underline-offset-4" href="/items/new">List an item</Link>
          <Link className="min-h-11 content-center text-indigo underline underline-offset-4" href="/movers?mode=out">Moving out?</Link>
          <Link className="min-h-11 content-center text-indigo underline underline-offset-4" href="/movers?mode=in">New to the area?</Link>
        </div>
      </section>

      <section aria-label="How a neighbourhood loan works">
        <h2 className="text-2xl font-bold">A clear trail for every loan</h2>
        <ol className="mt-5 grid gap-0 sm:grid-cols-2 lg:grid-cols-3">
          {steps.map(([title, description], index) => (
            <li className="flex gap-4 border-t border-indigo/15 py-4 sm:pr-5" key={title}>
              <span className="font-heading text-2xl font-bold text-neem">{String(index + 1).padStart(2, "0")}</span>
              <div>
                <h3 className="font-semibold">{title}</h3>
                <p className="mt-1 text-sm leading-6 text-ink-soft">{description}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      <section aria-label="Live community impact">
        <h2 className="text-2xl font-bold">What neighbours have shared</h2>
        {summary ? (
          <div className="mt-5 grid grid-cols-2 gap-x-5 sm:grid-cols-3 lg:grid-cols-5">
          {[
            ["Shared transactions", summary.sharedTransactions],
            ["Repeat use", summary.repeatUse],
            ["Purchases avoided", summary.potentialPurchasesAvoided],
            ["Est. savings", formatRs(summary.estimatedSavingsPaise)],
            ["Est. CO2e", `${summary.estimatedCo2eKg.toLocaleString("en-IN", { maximumFractionDigits: 1 })} kg`],
          ].map(([label, value]) => (
            <div className="border-t border-indigo/15 py-4" key={String(label)}>
              <p className="text-sm text-ink-soft">{label}</p>
              <p className="mt-2 font-heading text-2xl font-bold text-indigo">{value}</p>
            </div>
          ))}
          <p className="col-span-full text-xs text-ink-soft">Estimates based on borrower self-reports and category assumptions.</p>
          </div>
        ) : <p className="mt-4 text-sm text-madder" role="alert">{impactError}</p>}
      </section>
    </div>
  );
}
