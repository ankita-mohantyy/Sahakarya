"use client";

import Script from "next/script";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { LoanSlip } from "@/components/ui/LoanSlip";
import { Spinner } from "@/components/ui/Spinner";
import { formatRs } from "@/lib/money";

type Listing = {
  id: string;
  title: string;
  price_per_day_paise: number;
  deposit_paise: number;
  available_from: string | null;
  photos: { id: string; url: string }[];
  blocked_dates: { start_date: string; end_date: string }[];
};
type Quote = {
  paymentMode: "mock" | "razorpay";
  days: number;
  rentalPaise: number;
  renterFeePaise: number;
  renterTotalPaise: number;
  lenderCommissionPaise: number;
  lenderEarningsPaise: number;
  platformRevenuePaise: number;
  depositPaise: number;
};
type CheckoutResult = {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
};
type CheckoutOptions = {
  key: string;
  amount: number;
  currency: string;
  order_id: string;
  name: string;
  description: string;
  handler: (result: CheckoutResult) => void;
  modal: { ondismiss: () => void };
  theme: { color: string };
};
type MockPayment = {
  bookingId: string;
  amountPaise: number;
};

declare global {
  interface Window {
    Razorpay?: new (options: CheckoutOptions) => { open: () => void };
  }
}

function todayISO(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
}

function blockedDays(ranges: Listing["blocked_dates"]): Set<string> {
  const dates = new Set<string>();
  for (const range of ranges) {
    const date = new Date(`${range.start_date}T00:00:00Z`);
    const end = new Date(`${range.end_date}T00:00:00Z`);
    for (; date <= end; date.setUTCDate(date.getUTCDate() + 1)) dates.add(date.toISOString().slice(0, 10));
  }
  return dates;
}

function rangeContainsBlockedDate(start: string, end: string, blocked: Set<string>): boolean {
  const date = new Date(`${start}T00:00:00Z`);
  const lastDate = new Date(`${end}T00:00:00Z`);
  for (; date <= lastDate; date.setUTCDate(date.getUTCDate() + 1)) {
    if (blocked.has(date.toISOString().slice(0, 10))) return true;
  }
  return false;
}

export default function NewBookingPage() {
  return (
    <Suspense fallback={<Spinner label="Loading booking form" />}>
      <BookingForm />
    </Suspense>
  );
}

function BookingForm() {
  const router = useRouter();
  const search = useSearchParams();
  const itemId = search.get("item") ?? "";
  const [item, setItem] = useState<Listing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [selectingStart, setSelectingStart] = useState(true);
  const [calendarMonth, setCalendarMonth] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const [quote, setQuote] = useState<Quote | null>(null);
  const [paymentMode, setPaymentMode] = useState<"mock" | "razorpay" | null>(null);
  const [mockPayment, setMockPayment] = useState<MockPayment | null>(null);
  const [busy, setBusy] = useState(false);
  const [checkoutReady, setCheckoutReady] = useState(false);
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      if (!itemId) {
        setError("Choose an item before starting a booking.");
        setLoading(false);
        return;
      }
      try {
        const response = await fetch(`/api/items/${encodeURIComponent(itemId)}`);
        const payload = await response.json() as { item?: Listing; error?: string };
        if (!response.ok || !payload.item) throw new Error(payload.error ?? "Could not load the item.");
        if (active) {
          setItem(payload.item);
          if (payload.item.available_from && payload.item.available_from > todayISO()) {
            const [year, month] = payload.item.available_from.split("-").map(Number);
            setCalendarMonth(new Date(year, month - 1, 1));
          }
        }
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load the item.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [itemId]);

  const blocked = useMemo(() => item ? blockedDays(item.blocked_dates) : new Set<string>(), [item]);
  const earliest = item?.available_from && item.available_from > todayISO() ? item.available_from : todayISO();
  const gridStart = new Date(calendarMonth);
  gridStart.setDate(1 - calendarMonth.getDay());
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return date;
  });

  function chooseDate(date: string) {
    if (selectingStart || !startDate || endDate || date < startDate) {
      setStartDate(date);
      setEndDate("");
      setSelectingStart(false);
      setQuote(null);
      return;
    }
    if (rangeContainsBlockedDate(startDate, date, blocked)) {
      setError("That range includes unavailable dates. Choose a different end date.");
      return;
    }
    setEndDate(date);
    setSelectingStart(true);
    setQuote(null);
    setError("");
  }

  async function getQuote(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setQuote(null);
    setBusy(true);
    try {
      const response = await fetch("/api/bookings/quote", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, startDate, endDate }),
      });
      const payload = await response.json() as Quote & { error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not quote these dates.");
      setQuote(payload);
      setPaymentMode(payload.paymentMode);
      setMockPayment(null);
    } catch (quoteError) {
      setError(quoteError instanceof Error ? quoteError.message : "Could not quote these dates.");
    } finally {
      setBusy(false);
    }
  }

  async function pay() {
    if (!quote || !paymentMode || (paymentMode === "razorpay" && !checkoutReady)) {
      setError(paymentMode === "mock" ? "Get a current quote before paying." : "Payment checkout is not ready yet.");
      return;
    }
    setError("");
    setStatusMessage("");
    setBusy(true);
    try {
      const response = await fetch("/api/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ itemId, startDate, endDate }),
      });
      const result = await response.json() as {
        bookingId?: string;
        orderId?: string;
        amountPaise?: number;
        currency?: string;
        paymentMode?: "mock" | "razorpay";
        keyId?: string;
        error?: string;
      };
      if (!response.ok || !result.bookingId || !result.orderId || !result.paymentMode || result.amountPaise === undefined) {
        throw new Error(result.error ?? "Could not start payment.");
      }
      if (result.paymentMode === "mock") {
        setPaymentMode("mock");
        setMockPayment({ bookingId: result.bookingId, amountPaise: result.amountPaise });
        setStatusMessage("Demo payment is ready. Choose an outcome below.");
        setBusy(false);
        return;
      }
      if (!result.keyId) throw new Error("Razorpay did not return a checkout key.");
      if (!window.Razorpay) throw new Error("Razorpay checkout did not load. Refresh and try again.");
      setPaymentMode("razorpay");
      const bookingId = result.bookingId;
      const checkout = new window.Razorpay({
        key: result.keyId,
        amount: result.amountPaise,
        currency: result.currency ?? "INR",
        order_id: result.orderId,
        name: "Sahakarya",
        description: `Rental fees for ${item?.title ?? "item"}`,
        theme: { color: "#047857" },
        modal: { ondismiss: () => setBusy(false) },
        handler: async (payment) => {
          setStatusMessage("Payment received. Confirming your booking…");
          const verification = await fetch("/api/payments/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ bookingId, ...payment }),
          });
          const verified = await verification.json() as { error?: string };
          if (!verification.ok) {
            setError(verified.error ?? "Payment was received but could not be verified. Contact support.");
            setStatusMessage("");
            setBusy(false);
            return;
          }
          router.push(`/bookings/${encodeURIComponent(bookingId)}`);
        },
      });
      checkout.open();
      setBusy(false);
    } catch (paymentError) {
      setError(paymentError instanceof Error ? paymentError.message : "Could not start payment.");
      setBusy(false);
    }
  }

  async function simulateMockPayment(outcome: "success" | "failure") {
    if (!mockPayment) return;
    setError("");
    setStatusMessage("");
    setBusy(true);
    try {
      const response = await fetch("/api/payments/mock", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ bookingId: mockPayment.bookingId, outcome }),
      });
      const result = await response.json() as { success?: boolean; message?: string; error?: string };
      if (!response.ok) throw new Error(result.error ?? "Could not simulate this payment.");
      if (result.success) {
        router.push(`/bookings/${encodeURIComponent(mockPayment.bookingId)}`);
        return;
      }
      setStatusMessage(result.message ?? "Demo payment failed. Your booking remains requested.");
    } catch (paymentError) {
      setError(paymentError instanceof Error ? paymentError.message : "Could not simulate this payment.");
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Spinner label="Loading booking form" />;
  if (error && !item) return <p className="rounded-lg bg-red-50 p-4 text-red-800" role="alert">{error}</p>;
  if (!item) return <p className="rounded-lg bg-slate-100 p-4 text-slate-700">Item not found.</p>;

  return (
    <div className="mx-auto max-w-xl space-y-5">
      {paymentMode === "razorpay" && (
        <Script
          src="https://checkout.razorpay.com/v1/checkout.js"
          onLoad={() => setCheckoutReady(true)}
          onError={() => setError("Could not load Razorpay checkout.")}
        />
      )}
      <div>
        <p className="text-sm font-medium text-emerald-800">Booking request</p>
        <h1 className="mt-1 text-2xl font-bold">{item.title}</h1>
      </div>
      {item.photos[0] && <img alt={item.title} src={item.photos[0].url} className="max-h-64 w-full rounded-2xl bg-slate-100 object-cover" />}
      <Card>
        <form className="space-y-4" onSubmit={getQuote}>
          <div className="space-y-2">
            <p className="text-sm font-semibold">Choose your dates</p>
            <p className="text-sm text-slate-600" aria-live="polite">
              {startDate ? `Start: ${startDate}` : "Choose a start date"}
              {endDate ? `. End: ${endDate}` : startDate ? ". Choose an end date" : ""}
            </p>
            {startDate && <button className="min-h-10 text-sm font-semibold text-emerald-800 underline" onClick={() => { setSelectingStart(true); setEndDate(""); setQuote(null); }} type="button">Choose a different start date</button>}
            <div className="flex items-center justify-between">
              <button aria-label="Previous month" className="min-h-11 rounded-lg border border-slate-300 px-3" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1, 1))} type="button">‹</button>
              <h2 className="font-semibold">{calendarMonth.toLocaleDateString("en-IN", { month: "long", year: "numeric" })}</h2>
              <button aria-label="Next month" className="min-h-11 rounded-lg border border-slate-300 px-3" onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1, 1))} type="button">›</button>
            </div>
            <div aria-label="Choose booking dates" className="grid grid-cols-7 gap-1 text-center text-sm">
              {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => <span className="py-2 font-semibold text-slate-600" key={day}>{day}</span>)}
              {calendarDays.map((date) => {
                const isoDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
                const blockedRange = Boolean(!selectingStart && startDate && isoDate >= startDate && rangeContainsBlockedDate(startDate, isoDate, blocked));
                const disabled = date.getMonth() !== calendarMonth.getMonth() || isoDate < earliest || blocked.has(isoDate) || blockedRange;
                const selected = isoDate === startDate || isoDate === endDate;
                return (
                  <button
                    aria-label={`${isoDate}${blocked.has(isoDate) ? ", unavailable" : ""}`}
                    aria-pressed={selected}
                    className={`min-h-11 rounded-lg text-sm ${selected ? "bg-emerald-700 font-bold text-white" : "bg-emerald-50 text-emerald-950"} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-400`}
                    disabled={disabled}
                    key={isoDate}
                    onClick={() => chooseDate(isoDate)}
                    type="button"
                  >{date.getDate()}</button>
                );
              })}
            </div>
            <p className="text-xs text-slate-600">Unavailable dates are disabled. Dates are verified again before booking.</p>
          </div>
          {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{error}</p>}
          {statusMessage && <p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900">{statusMessage}</p>}
          <button disabled={busy || !startDate || !endDate} className="min-h-12 w-full rounded-lg border border-emerald-700 px-4 font-semibold text-emerald-800 disabled:opacity-50" type="submit">
            {busy ? "Checking dates…" : "Get price"}
          </button>
        </form>
      </Card>

      {quote && (
        <LoanSlip className="space-y-3 p-5">
          <div>
            <h2 className="text-lg font-semibold">Price breakdown</h2>
            <p className="mt-1 text-sm text-slate-600">{quote.days} days</p>
          </div>
          <PriceLine label="Rental" value={quote.rentalPaise} />
          <PriceLine label="Renter fee" value={quote.renterFeePaise} />
          <PriceLine label="Fees due now" value={quote.renterTotalPaise} bold />
          <div className="loan-slip__perforation my-3" />
          <PriceLine label="Refundable deposit (held separately)" value={quote.depositPaise} />
          <p className="text-sm text-slate-600">The deposit is held separately from the rental fees and is refunded if there is no damage.</p>
          <button disabled={busy || !paymentMode || (paymentMode === "razorpay" && !checkoutReady)} className="min-h-12 w-full rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-50" onClick={pay} type="button">
            {busy
              ? paymentMode === "mock" ? "Preparing demo payment…" : "Opening secure checkout…"
              : paymentMode === "mock" ? "Continue to demo payment" : checkoutReady ? "Pay deposit and fees" : "Loading secure checkout…"}
          </button>
        </LoanSlip>
      )}
      {mockPayment && quote && (
        <LoanSlip className="space-y-3 border-turmeric bg-amber-50 p-5">
          <p className="border border-amber-400 bg-amber-100 px-3 py-2 text-center font-bold text-amber-950" role="status">
            Demo payment: no real money is charged.
          </p>
          <h2 className="text-lg font-semibold">Demo payment breakdown</h2>
          <PriceLine label="Rental" value={quote.rentalPaise} />
          <PriceLine label="Renter fee" value={quote.renterFeePaise} />
          <PriceLine label="Amount to pay now" value={mockPayment.amountPaise} bold />
          <div className="loan-slip__perforation my-3" />
          <PriceLine label="Refundable deposit (separate)" value={quote.depositPaise} />
          <button
            className="min-h-12 w-full rounded-lg bg-emerald-700 px-4 font-semibold text-white disabled:opacity-50"
            disabled={busy}
            onClick={() => void simulateMockPayment("success")}
            type="button"
          >
            Simulate successful payment
          </button>
          <button
            className="min-h-12 w-full rounded-lg border border-red-700 bg-white px-4 font-semibold text-red-800 disabled:opacity-50"
            disabled={busy}
            onClick={() => void simulateMockPayment("failure")}
            type="button"
          >
            Simulate failed payment
          </button>
        </LoanSlip>
      )}
    </div>
  );
}

function PriceLine({ label, value, bold = false }: { label: string; value: number; bold?: boolean }) {
  return <p className={`flex justify-between gap-3 text-sm ${bold ? "font-bold text-slate-950" : ""}`}><span>{label}</span><span>{formatRs(value)}</span></p>;
}
