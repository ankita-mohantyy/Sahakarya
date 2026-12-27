"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { LoanSlip } from "@/components/ui/LoanSlip";
import { Spinner } from "@/components/ui/Spinner";
import { PhotoCapture } from "@/components/trust/PhotoCapture";
import { ConditionChecklist } from "@/components/trust/ConditionChecklist";

export default function HandoverPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [photos, setPhotos] = useState<File[]>([]);
  const [checklist, setChecklist] = useState<Record<string, boolean>>({});
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    if (photos.length === 0) {
      setError("Add at least one handover photo.");
      return;
    }
    if (!Object.values(checklist).some(Boolean)) {
      setError("Confirm at least one condition item.");
      return;
    }
    setSubmitting(true);
    setError("");
    const form = new FormData();
    photos.forEach((photo) => form.append("photos", photo));
    form.append("checklist", JSON.stringify(checklist));
    form.append("notes", notes);
    const response = await fetch(`/api/bookings/${id}/checkout`, { method: "POST", body: form });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error ?? "Could not submit handover.");
      setSubmitting(false);
      return;
    }
    router.push(`/bookings/${id}`);
    router.refresh();
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Record handover</h1>
      <LoanSlip className="space-y-5 p-5">
        <p className="text-sm text-slate-600">Add clear photos and confirm the item’s condition. The booking timeline records when you submit this check.</p>
        <PhotoCapture label="Check-out photos" onChange={setPhotos} />
        <div className="loan-slip__perforation" />
        <ConditionChecklist value={checklist} onChange={setChecklist} />
        <label className="block space-y-1">
          <span className="text-sm font-semibold">Notes (optional)</span>
          <textarea className="min-h-24 w-full rounded-lg border border-slate-300 p-3" value={notes} onChange={(event) => setNotes(event.target.value)} />
        </label>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Button disabled={submitting} onClick={submit} type="button">
          {submitting ? <Spinner label="Submitting..." /> : "Mark as handed over"}
        </Button>
      </LoanSlip>
    </div>
  );
}
