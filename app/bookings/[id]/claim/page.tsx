"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { formatRs } from "@/lib/money";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";

export default function ClaimPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    const claimedAmountPaise = Number(amount);
    if (!description.trim()) { setError("Describe the damage."); return; }
    if (!Number.isSafeInteger(claimedAmountPaise) || claimedAmountPaise <= 0) {
      setError("Enter a positive amount in paise.");
      return;
    }
    setSubmitting(true);
    setError("");
    const response = await fetch(`/api/bookings/${id}/claim`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ description, claimedAmountPaise }),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error ?? "Could not raise the claim.");
    else router.push(`/bookings/${id}`);
    setSubmitting(false);
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Raise damage claim</h1>
      <Card className="space-y-4">
        <p className="text-sm text-slate-600">Attach the existing check-out and return photo records. A claim without matching photo records cannot be paid.</p>
        <label className="block space-y-1">
          <span className="text-sm font-semibold">Damage description</span>
          <textarea className="min-h-28 w-full rounded-lg border border-slate-300 p-3" value={description} onChange={(event) => setDescription(event.target.value)} />
        </label>
        <label className="block space-y-1">
          <span className="text-sm font-semibold">Claimed amount (paise)</span>
          <input className="w-full rounded-lg border border-slate-300 p-3" inputMode="numeric" min="1" type="number" value={amount} onChange={(event) => setAmount(event.target.value)} />
          {amount && Number.isSafeInteger(Number(amount)) && <span className="text-xs text-slate-600">{formatRs(Number(amount))}</span>}
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Button disabled={submitting} onClick={submit} type="button">{submitting ? <Spinner label="Submitting..." /> : "Submit claim"}</Button>
      </Card>
    </div>
  );
}
