"use client";

import { use, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";

export default function RatePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  const router = useRouter();
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState("");
  const [wouldHaveBought, setWouldHaveBought] = useState<"yes" | "no" | "not_sure" | "">("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function submit() {
    setSubmitting(true);
    setError("");
    const response = await fetch("/api/ratings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        bookingId: id,
        stars,
        comment,
        ...(wouldHaveBought ? { wouldHaveBought } : {}),
      }),
    });
    const data = await response.json();
    if (!response.ok) setError(data.error ?? "Could not submit rating.");
    else router.push(`/bookings/${id}`);
    setSubmitting(false);
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Rate this exchange</h1>
      <Card className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">Rating</legend>
          <div className="flex gap-2">
            {[1, 2, 3, 4, 5].map((value) => (
              <button
                aria-label={`${value} star${value === 1 ? "" : "s"}`}
                aria-pressed={stars === value}
                className={`h-11 w-11 rounded-lg border text-lg ${stars === value ? "border-emerald-700 bg-emerald-50" : "border-slate-300"}`}
                key={value}
                onClick={() => setStars(value)}
                type="button"
              >
                {value}★
              </button>
            ))}
          </div>
        </fieldset>
        <label className="block space-y-1">
          <span className="text-sm font-semibold">Comment (optional)</span>
          <textarea className="min-h-24 w-full rounded-lg border border-slate-300 p-3" value={comment} onChange={(event) => setComment(event.target.value)} />
        </label>
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold">Would you otherwise have bought or newly acquired this item?</legend>
          <div className="flex flex-wrap gap-2">
            {([
              ["yes", "Yes"],
              ["no", "No"],
              ["not_sure", "Not sure"],
            ] as const).map(([value, label]) => (
              <label className="flex min-h-11 items-center gap-2 rounded-lg border border-slate-300 px-3" key={value}>
                <input checked={wouldHaveBought === value} onChange={() => setWouldHaveBought(value)} type="radio" />
                {label}
              </label>
            ))}
          </div>
        </fieldset>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
        <Button disabled={submitting} onClick={submit} type="button">{submitting ? <Spinner label="Submitting..." /> : "Submit rating"}</Button>
      </Card>
    </div>
  );
}
