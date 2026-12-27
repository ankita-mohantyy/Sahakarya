"use client";

import { use, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { LoanSlip } from "@/components/ui/LoanSlip";
import { Spinner } from "@/components/ui/Spinner";
import { PhotoCapture } from "@/components/trust/PhotoCapture";
import { ConditionChecklist } from "@/components/trust/ConditionChecklist";
import { PhotoCompare } from "@/components/trust/PhotoCompare";

export default function ReturnPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [photos, setPhotos] = useState<File[]>([]);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState("");
  const [checkoutPhotos, setCheckoutPhotos] = useState<string[]>([]);
  const [returnPhotos, setReturnPhotos] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    fetch(`/api/bookings/${id}/condition`)
      .then(async (response) => ({ response, data: await response.json() }))
      .then(({ response, data }) => {
        if (!active) return;
        if (!response.ok) setError(data.error ?? "Could not load condition photos.");
        else {
          setCheckoutPhotos(data.checkoutPhotos ?? []);
          setReturnPhotos(data.returnPhotos ?? []);
        }
      })
      .catch(() => active && setError("Could not load condition photos."));
    return () => { active = false; };
  }, [id]);

  async function submit() {
    if (photos.length === 0) { setError("Add at least one return photo."); return; }
    setSubmitting(true);
    setError("");
    const form = new FormData();
    photos.forEach((photo) => form.append("photos", photo));
    form.append("checklist", JSON.stringify(checklist));
    form.append("notes", notes);
    const response = await fetch(`/api/bookings/${id}/return`, { method: "POST", body: form });
    const data = await response.json();
    if (!response.ok) setError(data.error ?? "Could not submit return.");
    else {
      router.refresh();
      setError("");
    }
    setSubmitting(false);
  }

  async function noDamage() {
    setSubmitting(true);
    setError("");
    const response = await fetch(`/api/bookings/${id}/return`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "no_damage" }),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error ?? "Could not complete the booking.");
    else router.push(`/bookings/${id}`);
    setSubmitting(false);
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Record return</h1>
      <LoanSlip className="space-y-5 p-5">
        <p className="text-sm text-slate-600">Compare the item with its handover record. The booking timeline records when you submit this check.</p>
        <PhotoCompare checkoutPhotos={checkoutPhotos} returnPhotos={returnPhotos} />
        <div className="loan-slip__perforation" />
        <PhotoCapture label="Return photos" onChange={setPhotos} />
        <div className="loan-slip__perforation" />
        <ConditionChecklist value={checklist} onChange={setChecklist} />
        <label className="block space-y-1">
          <span className="text-sm font-semibold">Notes (optional)</span>
          <textarea className="min-h-24 w-full rounded-lg border border-slate-300 p-3" value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <div className="flex flex-wrap gap-2">
          <Button disabled={submitting} onClick={submit} type="button">{submitting ? <Spinner label="Submitting..." /> : "Submit return"}</Button>
          <Button disabled={submitting} onClick={noDamage} variant="secondary" type="button">No damage</Button>
          <Button disabled={submitting} onClick={() => router.push(`/bookings/${id}/claim`)} variant="danger" type="button">Raise damage claim</Button>
        </div>
      </LoanSlip>
    </div>
  );
}
