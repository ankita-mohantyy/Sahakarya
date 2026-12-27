"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { MoveListingCard, type MoveListing } from "@/components/impact/MoveListingCard";
import { createBrowserClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/types";

type ExistingItem = {
  id: string;
  title: string;
  categoryName: string;
  moveOutListing: boolean;
  availableFrom: string | null;
};
type Area = Database["public"]["Tables"]["areas"]["Row"];
const checklist = [
  ["kettle", "Kitchen"],
  ["iron", "Electronics"],
  ["study table", "Furniture"],
  ["drill", "Tools"],
  ["cooler", "Electronics"],
  ["suitcase", "Travel"],
];

export default function MoversPage() {
  const [mode, setMode] = useState<"out" | "in">("out");
  const [date, setDate] = useState("");
  const [areaId, setAreaId] = useState("");
  const [areas, setAreas] = useState<Area[]>([]);
  const [items, setItems] = useState<MoveListing[]>([]);
  const [existingItems, setExistingItems] = useState<ExistingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("mode") === "in") setMode("in");
  }, []);

  useEffect(() => {
    let active = true;
    async function loadOptions() {
      try {
        const supabase = createBrowserClient();
        const { data, error: areaError } = await supabase.from("areas").select("*").order("name");
        if (areaError) throw new Error(areaError.message);
        if (active) setAreas(data ?? []);
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load areas.");
      }
    }
    void loadOptions();
    return () => { active = false; };
  }, []);

  async function loadMovers() {
    setLoading(true);
    setError("");
    setNotice("");
    try {
      const params = new URLSearchParams();
      if (areaId) params.set("areaId", areaId);
      if (date) params.set(mode === "in" ? "arrivalDate" : "arrivalDate", date);
      const response = await fetch(`/api/movers?${params.toString()}`);
      const payload = await response.json() as { items?: MoveListing[]; existingItems?: ExistingItem[]; error?: string };
      if (!response.ok) throw new Error(payload.error ?? "Could not load move listings.");
      setItems(payload.items ?? []);
      setExistingItems(payload.existingItems ?? []);
    } catch (loadError) {
      setItems([]);
      setExistingItems([]);
      setError(loadError instanceof Error ? loadError.message : "Could not load move listings.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void loadMovers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  async function markAvailable(itemId: string) {
    if (!date) {
      setError("Enter your move-out date first.");
      return;
    }
    setError("");
    setNotice("");
    const response = await fetch("/api/movers", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itemId, availableFrom: date }),
    });
    const payload = await response.json() as { error?: string };
    if (!response.ok) {
      setError(payload.error ?? "Could not update this listing.");
      return;
    }
    setNotice("Listing marked for your move-out date.");
    await loadMovers();
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold sm:text-4xl">Moving with Sahakarya</h1>
        <p className="mt-1 text-sm text-slate-600">Lend before you leave or find what you need after arrival.</p>
      </div>
      <div aria-label="Move options" className="flex border-b border-indigo/15" role="group">
        <Button className={`min-w-32 border-b-2 bg-transparent text-indigo hover:bg-paper ${mode === "out" ? "border-turmeric font-bold" : "border-transparent"}`} onClick={() => setMode("out")} variant="secondary">Move out</Button>
        <Button className={`min-w-32 border-b-2 bg-transparent text-indigo hover:bg-paper ${mode === "in" ? "border-turmeric font-bold" : "border-transparent"}`} onClick={() => setMode("in")} variant="secondary">Move in</Button>
      </div>

      <Card className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm font-medium">
          <span>{mode === "out" ? "Move-out date" : "Arrival date"}</span>
          <Input type="date" value={date} onChange={(event) => setDate(event.target.value)} />
        </label>
        <label className="space-y-1 text-sm font-medium">
          <span>Area</span>
          <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" value={areaId} onChange={(event) => setAreaId(event.target.value)}>
            <option value="">Any Bengaluru area</option>
            {areas.map((area) => <option key={area.id} value={area.id}>{area.name}</option>)}
          </select>
        </label>
        <Button className="sm:col-span-2" onClick={() => void loadMovers()}>{mode === "out" ? "Find items to list" : "Find nearby items"}</Button>
      </Card>

      {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
      {notice && <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-900" role="status">{notice}</p>}
      {loading ? <Spinner label="Loading move tools" /> : mode === "out" ? (
        <div className="space-y-5">
          <Card>
            <h2 className="text-lg font-semibold">Common moving-out checklist</h2>
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {checklist.map(([title, categoryName]) => (
                <div className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 p-3" key={title}>
                  <div><p className="text-sm font-semibold capitalize">{title}</p><p className="text-xs text-slate-600">{categoryName}</p></div>
                  <a className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold" href={`/items/new?title=${encodeURIComponent(title)}&category=${encodeURIComponent(categoryName)}&move_out_listing=true&available_from=${encodeURIComponent(date)}&area=${encodeURIComponent(areaId)}`}>
                    Add draft
                  </a>
                </div>
              ))}
            </div>
          </Card>
          <section className="space-y-3">
            <h2 className="text-lg font-semibold">Your existing items</h2>
            {existingItems.length === 0 ? (
              <Card><p className="text-sm text-slate-600">You have no active listings yet.</p></Card>
            ) : existingItems.map((item) => (
              <Card className="flex items-center justify-between gap-3" key={item.id}>
                <div><p className="font-semibold">{item.title}</p><p className="text-xs text-slate-600">{item.categoryName}{item.availableFrom ? `. Available from ${item.availableFrom}` : ""}</p></div>
                <Button onClick={() => void markAvailable(item.id)} variant="secondary">Mark available</Button>
              </Card>
            ))}
          </section>
        </div>
      ) : items.length === 0 ? (
        <Card><p className="text-sm text-slate-600">No nearby listings match this move-in date yet. Try another area or remove the date.</p></Card>
      ) : (
        <div className="space-y-3">
          <h2 className="text-lg font-semibold">Nearby available items</h2>
          {items.map((item) => <MoveListingCard item={item} key={item.id} />)}
        </div>
      )}
    </div>
  );
}
