import Link from "next/link";
import { Badge } from "@/components/ui/Badge";
import { formatRs } from "@/lib/money";

export type MoveListing = {
  id: string;
  title: string;
  categoryName: string;
  areaName: string;
  pricePerDayPaise: number;
  moveOutListing: boolean;
  availableFrom: string | null;
  photoUrl: string | null;
};

export function MoveListingCard({ item }: { item: MoveListing }) {
  return (
    <Link className="group block min-w-0" href={`/items/${item.id}`}>
      <article>
        <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-100">
          {item.photoUrl ? (
            <img alt={item.title} className="h-full w-full object-cover" src={item.photoUrl} />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-sm text-slate-600">No photo available</div>
          )}
          <div className="absolute left-3 top-3 flex flex-wrap gap-1">
            {item.moveOutListing && <Badge>{item.availableFrom ? "Move-out listing" : "Move-out"}</Badge>}
            {item.availableFrom && <Badge>Available from {item.availableFrom}</Badge>}
          </div>
        </div>
        <div className="border-b border-indigo/15 py-3">
          <p className="text-xs text-neem">{item.categoryName}</p>
          <h2 className="mt-1 text-lg font-semibold group-hover:underline group-hover:underline-offset-4">{item.title}</h2>
          <p className="mt-2 text-sm font-semibold">{formatRs(item.pricePerDayPaise)} <span className="font-normal text-slate-600">per day</span></p>
          <p className="mt-1 text-sm text-slate-600">{item.areaName}</p>
        </div>
      </article>
    </Link>
  );
}
