"use client";

import { useEffect, useState } from "react";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { ImpactChart } from "@/components/impact/ImpactChart";
import { formatRs } from "@/lib/money";
import type { ImpactSummary } from "@/lib/impact";

export default function ImpactPage() {
  const [summary, setSummary] = useState<ImpactSummary | null>(null);
  const [yourImpact, setYourImpact] = useState<ImpactSummary | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [globalResponse, personalResponse] = await Promise.all([
          fetch("/api/impact"),
          fetch("/api/impact?user=me"),
        ]);
        const globalPayload = await globalResponse.json() as ImpactSummary & { error?: string };
        if (!globalResponse.ok) throw new Error(globalPayload.error ?? "Could not load impact.");
        let personalPayload: ImpactSummary | null = null;
        if (personalResponse.ok) personalPayload = await personalResponse.json() as ImpactSummary;
        if (!active) return;
        setSummary(globalPayload);
        setYourImpact(personalPayload);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load impact.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  if (loading) return <div className="space-y-4"><Spinner label="Loading impact estimates" /><EstimateNote /></div>;
  if (error) return <div className="space-y-4"><p className="border-l-2 border-madder py-2 pl-3 text-madder" role="alert">{error}</p><EstimateNote /></div>;
  if (!summary) return <div className="space-y-4"><Card><p>No impact data is available yet.</p></Card><EstimateNote /></div>;

  const cards = [
    ["Shared transactions", summary.sharedTransactions.toLocaleString("en-IN")],
    ["Repeat use", summary.repeatUse.toLocaleString("en-IN")],
    ["Potential purchases avoided", summary.potentialPurchasesAvoided.toLocaleString("en-IN")],
    ["Estimated savings", formatRs(summary.estimatedSavingsPaise)],
    ["Estimated CO2e avoided", `${summary.estimatedCo2eKg.toLocaleString("en-IN", { maximumFractionDigits: 1 })} kg`],
  ];

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold sm:text-4xl">Community impact</h1>
        <p className="mt-1 text-sm text-slate-600">Estimated impact from completed sharing transactions.</p>
      </div>

      <div className="grid grid-cols-2 gap-x-5 sm:grid-cols-3 lg:grid-cols-5">
        {cards.map(([label, value]) => (
          <div className="border-t border-indigo/15 py-4" key={label}>
            <p className="text-sm text-slate-600">{label}</p>
            <p className="mt-2 font-heading text-2xl font-bold text-indigo">{value}</p>
          </div>
        ))}
      </div>

      {yourImpact && (
        <Card>
          <h2 className="text-lg font-semibold">Your impact</h2>
          <p className="mt-2 text-sm text-slate-700">
            <strong>{yourImpact.sharedTransactions}</strong> shared transactions,{" "}
            <strong>{yourImpact.potentialPurchasesAvoided}</strong> potential purchases avoided,{" "}
            <strong>{formatRs(yourImpact.estimatedSavingsPaise)}</strong> estimated savings.
          </p>
        </Card>
      )}

      <Card>
        <h2 className="text-lg font-semibold">Shared transactions by category</h2>
        <div className="mt-4"><ImpactChart data={summary.byCategory} /></div>
      </Card>

      <Card>
        <details>
          <summary className="cursor-pointer font-semibold">Assumptions</summary>
          <div className="mt-3 space-y-3">
            {summary.assumptions.length === 0 ? (
              <p className="text-sm text-slate-600">No category assumptions have been configured.</p>
            ) : summary.assumptions.map((assumption) => (
              <div className="border-t border-slate-100 pt-3 text-sm" key={assumption.categoryId}>
                <p className="font-semibold">{assumption.categoryName}</p>
                <p className="text-slate-700">
                  Replacement estimate: {formatRs(assumption.avgReplacementPricePaise)}
                </p>
                <p className="text-slate-700">Estimated CO2e: {assumption.co2eKgPerItem} kg per item</p>
                <p className="mt-1 text-xs text-slate-600">{assumption.note}</p>
              </div>
            ))}
          </div>
        </details>
      </Card>

      <EstimateNote />
    </div>
  );
}

function EstimateNote() {
  return <p className="text-xs text-slate-600">Estimates based on borrower self-reports and category assumptions.</p>;
}
