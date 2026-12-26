"use client";

import { useState } from "react";

export function CancelBookingButton({ bookingId }: { bookingId: string }) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function cancel() {
    if (!window.confirm("Cancel this booking? Any refundable deposit will be returned.")) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch(`/api/bookings/${encodeURIComponent(bookingId)}/cancel`, { method: "POST" });
      const result = await response.json() as { error?: string; feeKeptPaise?: number };
      if (!response.ok) throw new Error(result.error ?? "Could not cancel this booking.");
      setMessage(result.feeKeptPaise ? "Booking cancelled. The renter fee was retained under the cancellation policy." : "Booking cancelled.");
      window.location.reload();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not cancel this booking.");
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2">
      <button className="min-h-11 rounded-lg border border-red-300 px-4 font-semibold text-red-800 disabled:opacity-50" disabled={busy} onClick={cancel} type="button">
        {busy ? "Cancelling…" : "Cancel booking"}
      </button>
      {message && <p role="alert" className="text-sm text-red-800">{message}</p>}
    </div>
  );
}
