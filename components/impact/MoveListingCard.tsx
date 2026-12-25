import Link from "next/link";
import { Card } from "@/components/ui/Card";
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
    <Link className="block rounded-xl" href={`/items/${item.id}`}>
      <Card className="flex gap-3">
        {item.photoUrl ? (
          <img alt={item.title} className="h-24 w-24 rounded-lg object-cover" src={item.photoUrl} />
        ) : (
          <div className="flex h-24 w-24 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500">No photo</div>
        )}
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap gap-1">
            {item.moveOutListing && <Badge>Move-out listing</Badge>}
            {item.availableFrom && <Badge>From {item.availableFrom}</Badge>}
          </div>
          <p className="mt-1 text-xs font-medium text-emerald-800">{item.categoryName}</p>
          <h2 className="line-clamp-2 font-semibold">{item.title}</h2>
          <p className="mt-1 text-sm font-bold">{formatRs(item.pricePerDayPaise)} / day</p>
          <p className="text-xs text-slate-600">{item.areaName}</p>
        </div>
      </Card>
    </Link>
  );
}
