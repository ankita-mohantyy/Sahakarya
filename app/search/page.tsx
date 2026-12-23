"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { getItemOptions, searchItems, type PublicListing, type SearchItemsOptions } from "@/lib/items";
import { formatRs } from "@/lib/money";
import type { ConditionOverall, Database } from "@/lib/types";

type Area = Database["public"]["Tables"]["areas"]["Row"];
type Category = Database["public"]["Tables"]["categories"]["Row"];

function parsePaise(value: string): number | undefined {
  if (!value.trim()) return undefined;
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return Number.NaN;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

function ageLabel(item: PublicListing): string {
  if (item.manufactured_on) return `Made ${item.manufactured_on}`;
  if (item.purchase_year) return `Bought ${item.purchase_year}`;
  return "Age not provided";
}

export default function SearchPage() {
  const [areas, setAreas] = useState<Area[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<PublicListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [filters, setFilters] = useState<SearchItemsOptions>({});
  const [minPrice, setMinPrice] = useState("");
  const [maxPrice, setMaxPrice] = useState("");
  const [areaId, setAreaId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [condition, setCondition] = useState("");
  const [minShareScore, setMinShareScore] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [options, results] = await Promise.all([getItemOptions(), searchItems()]);
        if (!active) return;
        setAreas(options.areas);
        setCategories(options.categories);
        setItems(results.items);
        setHasMore(results.hasMore);
        setFilters({});
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load listings.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  async function runSearch(event?: FormEvent<HTMLFormElement>) {
    event?.preventDefault();
    setError("");
    const minPricePaise = parsePaise(minPrice);
    const maxPricePaise = parsePaise(maxPrice);
    const score = minShareScore ? Number(minShareScore) : undefined;
    if (Number.isNaN(minPricePaise) || Number.isNaN(maxPricePaise)
      || (minPricePaise !== undefined && maxPricePaise !== undefined && minPricePaise > maxPricePaise)) {
      setError("Enter a valid minimum and maximum price.");
      return;
    }
    if ((startDate && !endDate) || (!startDate && endDate) || (startDate && endDate && startDate > endDate)) {
      setError("Choose a valid start and end date.");
      return;
    }
    if (score !== undefined && (!Number.isFinite(score) || score < 0 || score > 100)) {
      setError("Minimum ShareScore must be from 0 to 100.");
      return;
    }

    const nextFilters: SearchItemsOptions = {
      areaId: areaId || undefined,
      categoryId: categoryId || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      minPricePaise,
      maxPricePaise,
      condition: (condition || undefined) as ConditionOverall | undefined,
      minShareScore: score,
      page: 1,
    };
    setLoading(true);
    setFilters(nextFilters);
    try {
      const results = await searchItems(nextFilters);
      setItems(results.items);
      setHasMore(results.hasMore);
    } catch (searchError) {
      setItems([]);
      setHasMore(false);
      setError(searchError instanceof Error ? searchError.message : "Could not search listings.");
    } finally {
      setLoading(false);
    }
  }

  async function loadMore() {
    if (loadingMore) return;
    setError("");
    setLoadingMore(true);
    try {
      const results = await searchItems({ ...filters, page: (filters.page ?? 1) + 1 });
      setItems((current) => [...current, ...results.items]);
      setHasMore(results.hasMore);
      setFilters((current) => ({ ...current, page: results.page }));
    } catch (loadError) {
      setError(loadError instanceof Error ? loadError.message : "Could not load more listings.");
    } finally {
      setLoadingMore(false);
    }
  }

  if (loading && areas.length === 0 && categories.length === 0) return <Spinner label="Loading search" />;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Find something nearby</h1>
        <p className="mt-1 text-sm text-slate-600">Search local listings and check dates before you book.</p>
      </div>

      <Card>
        <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => void runSearch(event)}>
          <label className="space-y-1 text-sm font-medium">
            <span>Pickup area</span>
            <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" onChange={(event) => setAreaId(event.target.value)} value={areaId}>
              <option value="">All areas</option>
              {areas.map((area) => <option key={area.id} value={area.id}>{area.name}, {area.city}{area.pincode ? ` · ${area.pincode}` : ""}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>Category</span>
            <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" onChange={(event) => setCategoryId(event.target.value)} value={categoryId}>
              <option value="">All categories</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>From</span>
            <Input min={new Date().toISOString().slice(0, 10)} onChange={(event) => setStartDate(event.target.value)} type="date" value={startDate} />
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>To</span>
            <Input min={startDate || new Date().toISOString().slice(0, 10)} onChange={(event) => setEndDate(event.target.value)} type="date" value={endDate} />
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>Minimum price/day (Rs.)</span>
            <Input inputMode="decimal" onChange={(event) => setMinPrice(event.target.value)} placeholder="No minimum" step="0.01" type="number" value={minPrice} />
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>Maximum price/day (Rs.)</span>
            <Input inputMode="decimal" onChange={(event) => setMaxPrice(event.target.value)} placeholder="No maximum" step="0.01" type="number" value={maxPrice} />
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>Condition</span>
            <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" onChange={(event) => setCondition(event.target.value)} value={condition}>
              <option value="">Any condition</option>
              <option value="like_new">Like new</option>
              <option value="good">Good</option>
              <option value="fair">Fair</option>
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>Minimum lender ShareScore</span>
            <Input max={100} min={0} onChange={(event) => setMinShareScore(event.target.value)} placeholder="Any score" step={5} type="number" value={minShareScore} />
          </label>
          <Button className="w-full sm:col-span-2" disabled={loading} type="submit">{loading ? "Searching..." : "Search listings"}</Button>
        </form>
      </Card>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
      {loading ? <Spinner label="Searching listings" /> : items.length === 0 ? (
        <Card><p className="text-slate-700">No listings match those filters yet. Try widening the dates or price range.</p></Card>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-slate-600">{items.length} listing{items.length === 1 ? "" : "s"} shown</p>
          {items.map((item) => (
            <Link className="block rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-700" href={`/items/${item.id}`} key={item.id}>
              <Card className="flex gap-3 transition hover:border-emerald-700">
                {item.photos[0] ? (
                  <img alt={item.title} className="h-28 w-28 shrink-0 rounded-lg bg-slate-100 object-cover" src={item.photos[0].url} />
                ) : (
                  <div aria-label="No listing photo" className="flex h-28 w-28 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-xs text-slate-500">No photo</div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-xs font-medium text-emerald-800">{item.category_name}</p>
                  <h2 className="line-clamp-2 font-semibold">{item.title}</h2>
                  <p className="mt-1 text-sm font-bold">{formatRs(item.price_per_day_paise)} <span className="font-normal text-slate-600">/ day</span></p>
                  <p className="mt-1 text-xs text-slate-600">{item.area_name} · {ageLabel(item)}</p>
                  <div className="mt-2 flex items-center gap-2">
                    {item.lender_avatar_url ? (
                      <img alt="" className="h-7 w-7 rounded-full object-cover" src={item.lender_avatar_url} />
                    ) : (
                      <span aria-hidden="true" className="flex h-7 w-7 items-center justify-center rounded-full bg-emerald-100 text-xs font-semibold text-emerald-900">
                        {item.lender_name.slice(0, 1).toUpperCase()}
                      </span>
                    )}
                    <span className="min-w-0 text-xs text-slate-700">{item.lender_name}</span>
                    <Badge>{item.lender_sharescore === null ? "ShareScore unavailable" : `ShareScore ${item.lender_sharescore.toFixed(0)}`}</Badge>
                  </div>
                </div>
              </Card>
            </Link>
          ))}
          {hasMore && (
            <Button className="w-full" disabled={loadingMore} onClick={() => void loadMore()} variant="secondary">
              {loadingMore ? "Loading..." : "Load more"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
