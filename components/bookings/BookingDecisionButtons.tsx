"use client";

import { useState } from "react";

export function BookingDecisionButtons({ bookingId }: { bookingId: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function decide(decision: "accept" | "decline") {
    if (decision === "decline" && !window.confirm("Decline this booking? The renter will be fully refunded.")) return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/decision`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ decision }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? `Could not ${decision} this booking.`);
      window.location.reload();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : `Could not ${decision} this booking.`);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        <button className="min-h-11 rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-50" disabled={busy} onClick={() => decide("accept")} type="button">Accept</button>
        <button className="min-h-11 rounded-lg border border-red-300 px-4 font-semibold text-red-800 disabled:opacity-50" disabled={busy} onClick={() => decide("decline")} type="button">Decline and refund</button>
      </div>
      {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    </div>
  );
}
