"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { Spinner } from "@/components/ui/Spinner";
import { getPublicItem, type PublicListing } from "@/lib/items";
import { isChecklist } from "@/lib/items";
import { formatRs } from "@/lib/money";
import { createBrowserClient } from "@/lib/supabase/client";

type Quote = {
  rentalPaise: number;
  renterFeePaise: number;
  renterTotalPaise: number;
  lenderCommissionPaise: number;
  lenderEarningsPaise: number;
  platformRevenuePaise: number;
  depositPaise: number;
};

function calculateQuote({ pricePerDayPaise, days, depositPaise }: {
  pricePerDayPaise: number;
  days: number;
  depositPaise: number;
}): Quote {
  const rentalPaise = pricePerDayPaise * days;
  const renterFeePaise = Math.round(rentalPaise * 0.1 / 100) * 100;
  const lenderCommissionPaise = Math.round(rentalPaise * 0.1 / 100) * 100;
  return {
    rentalPaise,
    renterFeePaise,
    renterTotalPaise: rentalPaise + renterFeePaise,
    lenderCommissionPaise,
    lenderEarningsPaise: rentalPaise - lenderCommissionPaise,
    platformRevenuePaise: renterFeePaise + lenderCommissionPaise,
    depositPaise,
  };
}

function formatAge(item: PublicListing): string {
  if (item.manufactured_on) return `Manufactured ${item.manufactured_on}`;
  if (item.purchase_year) return `Purchased ${item.purchase_year}`;
  return "Age not provided";
}

function blockedDays(ranges: PublicListing["blocked_dates"]): Set<string> {
  const result = new Set<string>();
  for (const range of ranges) {
    const start = new Date(`${range.start_date}T00:00:00Z`);
    const end = new Date(`${range.end_date}T00:00:00Z`);
    for (const date = new Date(start); date <= end; date.setUTCDate(date.getUTCDate() + 1)) {
      result.add(date.toISOString().slice(0, 10));
    }
  }
  return result;
}

export default function ItemDetailPage() {
  const params = useParams<{ id: string }>();
  const itemId = params.id;
  const [item, setItem] = useState<PublicListing | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [photoIndex, setPhotoIndex] = useState(0);
  const [isOwner, setIsOwner] = useState(false);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const listing = await getPublicItem(itemId);
        const client = createBrowserClient();
        const { data: authData } = await client.auth.getUser();
        if (authData.user) {
          const { data: ownItem, error: ownerError } = await client.from("items").select("id").eq("id", itemId).maybeSingle();
          if (ownerError) throw new Error(ownerError.message);
          if (active) setIsOwner(Boolean(ownItem));
        }
        if (active) setItem(listing);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load this listing.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [itemId]);

  const daysBlocked = useMemo(() => item ? blockedDays(item.blocked_dates) : new Set<string>(), [item]);
  if (loading) return <Spinner label="Loading listing" />;
  if (error) return <p className="rounded-lg bg-red-50 p-4 text-red-800" role="alert">{error}</p>;
  if (!item) return <p className="rounded-lg bg-slate-100 p-4 text-slate-700">This listing is not available.</p>;

  const checklist = isChecklist(item.checklist) ? item.checklist : {};
  const quote = calculateQuote({
    pricePerDayPaise: item.price_per_day_paise,
    days: 3,
    depositPaise: item.deposit_paise,
  });
  const monthStart = new Date();
  monthStart.setDate(1);
  const gridStart = new Date(monthStart);
  gridStart.setDate(monthStart.getDate() - monthStart.getDay());
  const calendarDays = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(gridStart);
    date.setDate(gridStart.getDate() + index);
    return date;
  });
  const monthLabel = monthStart.toLocaleDateString("en-IN", { month: "long", year: "numeric" });

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-medium text-emerald-800">{item.category_name}</p>
          <h1 className="mt-1 text-2xl font-bold">{item.title}</h1>
          <p className="mt-1 text-sm text-slate-600">{item.area_name}, {item.area_city}</p>
        </div>
        {isOwner && <Link className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-3 text-sm font-semibold" href={`/items/${item.id}/edit`}>Edit</Link>}
      </div>

      <Card className="space-y-3">
        {item.photos.length > 0 ? (
          <>
            <img alt={`${item.title}, photo ${photoIndex + 1} of ${item.photos.length}`} className="max-h-[28rem] w-full rounded-lg bg-slate-100 object-contain" src={item.photos[photoIndex].url} />
            {item.photos.length > 1 && (
              <div aria-label="Listing photos" className="grid grid-cols-6 gap-2">
                {item.photos.map((photo, index) => (
                  <button aria-label={`Show photo ${index + 1}`} aria-pressed={photoIndex === index} className={`overflow-hidden rounded-lg border-2 ${photoIndex === index ? "border-emerald-700" : "border-transparent"}`} key={photo.id} onClick={() => setPhotoIndex(index)} type="button">
                    <img alt="" className="aspect-square w-full object-cover" src={photo.url} />
                  </button>
                ))}
              </div>
            )}
          </>
        ) : <p className="rounded-lg bg-slate-100 p-8 text-center text-slate-600">No photos yet.</p>}
        <p className="whitespace-pre-wrap text-slate-700">{item.description || "No description provided."}</p>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card className="space-y-2">
          <h2 className="text-lg font-semibold">Condition and age</h2>
          <p>{formatAge(item)}</p>
          <Badge>{item.condition_overall.replace("_", " ")}</Badge>
          <ul className="space-y-1 pt-1 text-sm text-slate-700">
            <ChecklistLine label="Works fully" value={checklist.works_fully} />
            <ChecklistLine label="Visible scratches or dents" value={checklist.scratches_or_dents} />
            <ChecklistLine label="Missing parts" value={checklist.missing_parts} />
          </ul>
          {typeof checklist.notes === "string" && checklist.notes && <p className="rounded-lg bg-slate-50 p-3 text-sm">Notes: {checklist.notes}</p>}
        </Card>
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold">Lender and pickup</h2>
          <div className="flex items-center gap-3">
            {item.lender_avatar_url ? (
              <img alt={`${item.lender_name} profile`} className="h-12 w-12 rounded-full object-cover" src={item.lender_avatar_url} />
            ) : (
              <div aria-hidden="true" className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-100 font-semibold text-emerald-900">
                {item.lender_name.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <p className="font-medium">{item.lender_name}</p>
              <p className="text-xs text-slate-600">{item.lender_eligible_loans ?? "—"} completed loans</p>
            </div>
          </div>
          <Badge>{item.lender_sharescore === null ? "ShareScore unavailable" : `ShareScore ${item.lender_sharescore.toFixed(0)}`}</Badge>
          <p className="text-sm text-slate-700">Pickup in {item.area_name} only</p>
          {item.move_out_listing && <Badge>Move-out listing</Badge>}
        </Card>
      </div>

      <Card className="space-y-3">
        <h2 className="text-lg font-semibold">Availability calendar</h2>
        <p className="text-sm text-slate-600">{monthLabel} · dates shown in local time</p>
        <div aria-label={`${monthLabel} availability`} className="grid grid-cols-7 gap-1 text-center text-xs">
          {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((day) => <span className="py-2 font-semibold text-slate-600" key={day}>{day}</span>)}
          {calendarDays.map((date) => {
            const isoDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
            const isBlocked = daysBlocked.has(isoDate) || Boolean(item.available_from && isoDate < item.available_from);
            return (
              <span aria-label={`${isoDate}: ${isBlocked ? "unavailable" : "available"}`} className={`flex min-h-10 items-center justify-center rounded ${date.getMonth() !== monthStart.getMonth() ? "text-slate-400" : ""} ${isBlocked ? "bg-slate-200 text-slate-500 line-through" : "bg-emerald-50 text-emerald-900"}`} key={isoDate}>
                {date.getDate()}
              </span>
            );
          })}
        </div>
        <p className="text-xs text-slate-600">Green dates are available; crossed-out dates are unavailable.</p>
      </Card>

      <Card className="space-y-2">
        <h2 className="text-lg font-semibold">Indicative 3-day price</h2>
        <PriceLine label="Rental (3 days)" paise={quote.rentalPaise} />
        <PriceLine label="Renter fee (illustrative)" paise={quote.renterFeePaise} />
        <PriceLine label="Payable before refundable deposit" paise={quote.renterTotalPaise} bold />
        <PriceLine label="Refundable deposit (held separately)" paise={quote.depositPaise} />
        <details className="pt-1 text-sm text-slate-600">
          <summary className="min-h-11 cursor-pointer py-3 font-medium">Illustrative lender and platform amounts</summary>
          <PriceLine label="Lender commission" paise={quote.lenderCommissionPaise} />
          <PriceLine label="Lender earns" paise={quote.lenderEarningsPaise} />
          <PriceLine label="Platform revenue" paise={quote.platformRevenuePaise} />
        </details>
        <p className="text-xs text-slate-600">Illustrative estimate using placeholder 10% fees; gateway fees are not included.</p>
      </Card>

      <Link className="inline-flex min-h-12 w-full items-center justify-center rounded-lg bg-emerald-700 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-800" href={`/bookings/new?item=${encodeURIComponent(item.id)}`}>
        Book this item
      </Link>
    </div>
  );
}

function ChecklistLine({ label, value }: { label: string; value: unknown }) {
  const display = typeof value === "boolean" ? (value ? "Yes" : "No") : "Not provided";
  return <li className="flex justify-between gap-3"><span>{label}</span><span className="font-medium">{display}</span></li>;
}

function PriceLine({ label, paise, bold = false }: { label: string; paise: number; bold?: boolean }) {
  return <p className={`flex justify-between gap-3 text-sm ${bold ? "font-bold text-slate-950" : ""}`}><span>{label}</span><span>{formatRs(paise)}</span></p>;
}
