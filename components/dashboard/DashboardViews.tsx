"use client";

import Link from "next/link";
import { useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import type { UserRole } from "@/lib/types";

export type DashboardListing = { id: string; title: string; status: string };
export type DashboardBooking = {
  id: string;
  itemTitle: string;
  startDate: string;
  endDate: string;
  status: string;
};

type BorrowerData = {
  bookings: DashboardBooking[];
  heldDeposit: string;
  estimatedSavings: string;
};
type LenderData = {
  bookings: DashboardBooking[];
  listings: DashboardListing[];
  earnings: string;
};

export function DashboardViews({
  role,
  borrower,
  lender,
}: {
  role: UserRole;
  borrower: BorrowerData;
  lender: LenderData;
}) {
  const [view, setView] = useState<"borrower" | "lender">("borrower");
  return (
    <div className="space-y-5">
      {role === "both" && (
        <div aria-label="Dashboard sections" className="flex border-b border-indigo/15" role="tablist">
          <button
            aria-selected={view === "borrower"}
            className={`min-h-11 border-b-2 px-4 text-sm font-semibold ${view === "borrower" ? "border-turmeric text-indigo" : "border-transparent text-ink-soft"}`}
            onClick={() => setView("borrower")}
            role="tab"
            type="button"
          >Borrowing</button>
          <button
            aria-selected={view === "lender"}
            className={`min-h-11 border-b-2 px-4 text-sm font-semibold ${view === "lender" ? "border-turmeric text-indigo" : "border-transparent text-ink-soft"}`}
            onClick={() => setView("lender")}
            role="tab"
            type="button"
          >Lending</button>
        </div>
      )}
      {(role === "borrower" || (role === "both" && view === "borrower")) && <BorrowerDashboard data={borrower} />}
      {(role === "lender" || (role === "both" && view === "lender")) && <LenderDashboard data={lender} />}
    </div>
  );
}

function BorrowerDashboard({ data }: { data: BorrowerData }) {
  const today = new Date().toISOString().slice(0, 10);
  const upcoming = data.bookings.filter((booking) => booking.endDate >= today && !["completed", "cancelled", "disputed"].includes(booking.status));
  const past = data.bookings.filter((booking) => booking.endDate < today || ["completed", "cancelled", "disputed"].includes(booking.status));
  return (
    <div className="space-y-5">
      <div className="grid gap-3 sm:grid-cols-2">
        <Metric label="Deposits currently held" value={data.heldDeposit} />
        <Metric label="Estimated savings" value={data.estimatedSavings} />
      </div>
      <BookingSection title="Upcoming borrowings" empty="No upcoming borrowings. Find an item to get started." bookings={upcoming} />
      <BookingSection title="Past borrowings" empty="Completed loans will appear here." bookings={past} />
      <Link className="inline-flex min-h-11 items-center justify-center bg-indigo px-5 font-semibold text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-turmeric" href="/search">Find an item</Link>
    </div>
  );
}

function LenderDashboard({ data }: { data: LenderData }) {
  const requests = data.bookings.filter((booking) => booking.status === "requested");
  const handovers = data.bookings.filter((booking) => booking.status === "confirmed" || booking.status === "handed_over");
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <Metric label="Earnings from completed loans" value={data.earnings} />
        <Link className="inline-flex min-h-11 items-center justify-center bg-indigo px-5 font-semibold text-paper focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-turmeric" href="/items/new">List an item</Link>
      </div>
      <Card>
        <h2 className="text-lg font-semibold">My listings</h2>
        {data.listings.length ? (
          <ul className="mt-3 divide-y divide-indigo/10">
            {data.listings.map((item) => (
              <li className="flex min-h-12 items-center justify-between gap-3 py-2" key={item.id}>
                <Link className="font-medium underline-offset-4 hover:underline" href={`/items/${item.id}`}>{item.title}</Link>
                <Badge>{item.status}</Badge>
              </li>
            ))}
          </ul>
        ) : <p className="mt-2 text-sm text-ink-soft">No listings yet. Add one item your neighbours can borrow.</p>}
      </Card>
      <BookingSection title="Incoming booking requests" empty="No booking requests yet. List an item so neighbours can request it." bookings={requests} actionLabel="Review request" />
      <BookingSection title="Handover or receive an item" empty="No items need a handover or return right now. Check back when a request is accepted." bookings={handovers} />
    </div>
  );
}

function BookingSection({
  title,
  empty,
  bookings,
  actionLabel,
}: {
  title: string;
  empty: string;
  bookings: DashboardBooking[];
  actionLabel?: string;
}) {
  return (
    <Card>
      <h2 className="text-lg font-semibold">{title}</h2>
      {bookings.length ? (
        <ul className="mt-3 divide-y divide-indigo/10">
          {bookings.map((booking) => (
            <li className="py-3" key={booking.id}>
              <Link className="flex min-h-11 flex-wrap items-center justify-between gap-3" href={`/bookings/${booking.id}`}>
                <span>
                  <span className="block font-medium">{booking.itemTitle}</span>
                  <span className="text-sm text-ink-soft">{booking.startDate} to {booking.endDate}</span>
                </span>
                <span className="flex items-center gap-2"><Badge>{booking.status.replace("_", " ")}</Badge>{actionLabel && <span className="text-sm font-semibold underline">{actionLabel}</span>}</span>
              </Link>
            </li>
          ))}
        </ul>
      ) : <p className="mt-2 text-sm text-ink-soft">{empty}</p>}
    </Card>
  );
}

function Metric({ label, value }: { label: string; value: string }) {
  return (
    <Card className="min-w-[14rem] flex-1">
      <p className="text-sm text-ink-soft">{label}</p>
      <p className="mt-1 font-heading text-2xl font-bold">{value}</p>
    </Card>
  );
}
