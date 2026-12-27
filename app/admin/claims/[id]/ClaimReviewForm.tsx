"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";

export function ClaimReviewForm({ claimId, claimedAmountPaise }: { claimId: string; claimedAmountPaise: number }) {
  const router = useRouter();
  const [decision, setDecision] = useState<"approve_full" | "approve_partial" | "reject">("approve_full");
  const [amount, setAmount] = useState(String(claimedAmountPaise));
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (!note.trim()) { setError("A reviewer note is required."); return; }
    setSubmitting(true);
    setError("");
    const response = await fetch(`/api/admin/claims/${claimId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        decision,
        note,
        ...(decision === "approve_partial" ? { amountPaise: Number(amount) } : {}),
      }),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error ?? "Could not save the decision.");
    else {
      router.push("/admin/claims");
      router.refresh();
    }
    setSubmitting(false);
  }

  return (
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold">Decision</legend>
        {([
          ["approve_full", "Approve full"],
          ["approve_partial", "Approve partial"],
          ["reject", "Reject"],
        ] as const).map(([value, label]) => (
          <label className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3" key={value}>
            <input checked={decision === value} onChange={() => setDecision(value)} type="radio" />
            {label}
          </label>
        ))}
      </fieldset>
      {decision === "approve_partial" && (
        <label className="block space-y-1">
          <span className="text-sm font-semibold">Approved amount (paise)</span>
          <input className="w-full rounded-lg border border-slate-300 p-3" inputMode="numeric" min="1" type="number" value={amount} onChange={(event) => setAmount(event.target.value)} />
        </label>
      )}
      <label className="block space-y-1">
        <span className="text-sm font-semibold">Reviewer note</span>
        <textarea className="min-h-24 w-full rounded-lg border border-slate-300 p-3" value={note} onChange={(event) => setNote(event.target.value)} />
      </label>
      {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
      <Button disabled={submitting} onClick={submit} type="button">{submitting ? <Spinner label="Saving..." /> : "Save decision"}</Button>
    </div>
  );
}
