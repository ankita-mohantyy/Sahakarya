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
        <h1 className="text-3xl font-bold sm:text-4xl">Find something nearby</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">Choose an area, dates and the kind of item you need.</p>
      </div>

      <Card>
        <form className="grid gap-x-4 gap-y-4 sm:grid-cols-2 lg:grid-cols-4" onSubmit={(event) => void runSearch(event)}>
          <label className="space-y-1 text-sm font-medium">
            <span>Pickup area</span>
            <select className="min-h-11 w-full rounded border border-indigo/25 bg-paper px-3" onChange={(event) => setAreaId(event.target.value)} value={areaId}>
              <option value="">All areas</option>
              {areas.map((area) => <option key={area.id} value={area.id}>{area.name}, {area.city}{area.pincode ? ` (${area.pincode})` : ""}</option>)}
            </select>
          </label>
          <label className="space-y-1 text-sm font-medium">
            <span>Category</span>
            <select className="min-h-11 w-full rounded border border-indigo/25 bg-paper px-3" onChange={(event) => setCategoryId(event.target.value)} value={categoryId}>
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
            <select className="min-h-11 w-full rounded border border-indigo/25 bg-paper px-3" onChange={(event) => setCondition(event.target.value)} value={condition}>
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
          <Button className="w-full sm:col-span-2 lg:col-span-4" disabled={loading} type="submit">{loading ? "Searching..." : "Search listings"}</Button>
        </form>
      </Card>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
      {loading ? <Spinner label="Searching listings" /> : items.length === 0 ? (
        <div className="border-y border-indigo/15 py-6">
          <p className="max-w-2xl text-slate-700">No items match these dates and filters. Try nearby areas, a wider date range or list an item yourself.</p>
          <Link className="mt-3 inline-flex min-h-11 items-center font-semibold text-neem underline underline-offset-4" href="/items/new">List an item</Link>
        </div>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-slate-600">{items.length} listing{items.length === 1 ? "" : "s"} shown</p>
          <div className="grid gap-x-5 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {items.map((item) => (
              <Link className="group block min-w-0 focus-visible:outline-offset-4" href={`/items/${item.id}`} key={item.id}>
                <article>
                  <div className="relative aspect-[4/3] overflow-hidden rounded-2xl bg-slate-100">
                    {item.photos[0] ? (
                      <img alt={item.title} className="h-full w-full object-cover" src={item.photos[0].url} />
                    ) : (
                      <div aria-label="No listing photo" className="flex h-full w-full items-center justify-center text-sm text-slate-600">No photo available</div>
                    )}
                    <Badge className="absolute left-3 top-3 border-paper/60 bg-paper text-indigo">
                      {item.condition_overall === "like_new" ? "Like new" : item.condition_overall === "fair" ? "Fair" : "Good"}
                    </Badge>
                  </div>
                  <div className="border-b border-indigo/15 py-3">
                    <p className="text-xs text-neem">{item.category_name}</p>
                    <h2 className="mt-1 text-lg font-semibold group-hover:underline group-hover:underline-offset-4">{item.title}</h2>
                    <p className="mt-2 font-semibold">{formatRs(item.price_per_day_paise)} <span className="text-sm font-normal text-slate-600">per day</span></p>
                    <p className="mt-1 text-sm text-slate-600">{item.area_name}</p>
                    <p className="text-sm text-slate-600">{ageLabel(item)}</p>
                    <div className="mt-3 flex items-center gap-2">
                      {item.lender_avatar_url ? (
                        <img alt="" className="h-8 w-8 rounded-full object-cover" src={item.lender_avatar_url} />
                      ) : (
                        <span aria-hidden="true" className="flex h-8 w-8 items-center justify-center rounded-full bg-neem/15 text-xs font-semibold text-neem">
                          {item.lender_name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span className="min-w-0 text-sm text-slate-700">{item.lender_name}</span>
                      <Badge className="ml-auto">{item.lender_sharescore === null ? "Score unavailable" : `ShareScore ${item.lender_sharescore.toFixed(0)}`}</Badge>
                    </div>
                  </div>
                </article>
              </Link>
            ))}
          </div>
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
