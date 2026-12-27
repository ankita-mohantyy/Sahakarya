"use client";

import Link from "next/link";
import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { createItem, getItem, getItemOptions, updateItem, type ItemDraft } from "@/lib/items";
import { createBrowserClient } from "@/lib/supabase/client";
import type { ConditionOverall, Database, Json } from "@/lib/types";
import { formatRs } from "@/lib/money";

type Category = Database["public"]["Tables"]["categories"]["Row"];
type Area = Database["public"]["Tables"]["areas"]["Row"];
type ExistingItem = Database["public"]["Tables"]["items"]["Row"];
type ExistingPhoto = Database["public"]["Tables"]["item_photos"]["Row"];

type Props = { itemId?: string };

function parsePaise(value: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(value.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
}

function checklistFrom(value: Json) {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return { works_fully: true, scratches_or_dents: false, missing_parts: false, notes: "" };
  }
  const checklist = value as Record<string, Json | undefined>;
  return {
    works_fully: typeof checklist.works_fully === "boolean" ? checklist.works_fully : true,
    scratches_or_dents: typeof checklist.scratches_or_dents === "boolean" ? checklist.scratches_or_dents : false,
    missing_parts: typeof checklist.missing_parts === "boolean" ? checklist.missing_parts : false,
    notes: typeof checklist.notes === "string" ? checklist.notes : "",
  };
}

export function ListingForm({ itemId }: Props) {
  const router = useRouter();
  const editing = Boolean(itemId);
  const [categories, setCategories] = useState<Category[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [item, setItem] = useState<ExistingItem | null>(null);
  const [existingPhotos, setExistingPhotos] = useState<ExistingPhoto[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [saving, setSaving] = useState(false);
  const [managing, setManaging] = useState(false);
  const [manageMessage, setManageMessage] = useState("");
  const [deleted, setDeleted] = useState(false);
  const [error, setError] = useState("");
  const [createdId, setCreatedId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [areaId, setAreaId] = useState("");
  const [priceInput, setPriceInput] = useState("75");
  const [depositInput, setDepositInput] = useState("");
  const [depositChanged, setDepositChanged] = useState(false);
  const [condition, setCondition] = useState<ConditionOverall>("good");
  const [ageType, setAgeType] = useState<"manufactured" | "purchase">("purchase");
  const [manufacturedOn, setManufacturedOn] = useState("");
  const [purchaseYear, setPurchaseYear] = useState("");
  const [worksFully, setWorksFully] = useState(true);
  const [hasScratches, setHasScratches] = useState(false);
  const [missingParts, setMissingParts] = useState(false);
  const [imageFiles, setImageFiles] = useState<File[]>([]);
  const [imageUrls, setImageUrls] = useState<string[]>([]);

  useEffect(() => {
    const urls = imageFiles.map((file) => URL.createObjectURL(file));
    setImageUrls(urls);
    return () => urls.forEach((url) => URL.revokeObjectURL(url));
  }, [imageFiles]);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const client = createBrowserClient();
        const { data: authData, error: authError } = await client.auth.getUser();
        if (authError) throw authError;
        if (!authData.user) {
          router.replace(`/login?next=${encodeURIComponent(itemId ? `/items/${itemId}/edit` : "/items/new")}`);
          return;
        }

        const options = await getItemOptions();
        const existing = itemId ? await getItem(itemId) : null;
        if (existing && existing.item.owner_id !== authData.user.id) {
          throw new Error("You can only edit your own listings.");
        }
        if (!active) return;
        setCategories(options.categories);
        setAreas(options.areas);
        if (existing) {
          setItem(existing.item);
          setExistingPhotos(existing.photos);
          setCategoryId(existing.item.category_id);
          setAreaId(existing.item.pickup_area_id);
          setPriceInput((existing.item.price_per_day_paise / 100).toFixed(2).replace(/\.00$/, ""));
          setDepositInput((existing.item.deposit_paise / 100).toFixed(2).replace(/\.00$/, ""));
          setCondition(existing.item.condition_overall);
          setManufacturedOn(existing.item.manufactured_on ?? "");
          setPurchaseYear(existing.item.purchase_year?.toString() ?? "");
          setAgeType(existing.item.manufactured_on ? "manufactured" : "purchase");
          const checklist = checklistFrom(existing.item.checklist);
          setWorksFully(checklist.works_fully);
          setHasScratches(checklist.scratches_or_dents);
          setMissingParts(checklist.missing_parts);
        } else {
          setCategoryId(options.categories[0]?.id ?? "");
          setAreaId(options.areas[0]?.id ?? "");
          const defaultDeposit = options.categories[0]?.default_deposit_pct ?? 25;
          setDepositInput((Math.round(7500 * defaultDeposit / 100) / 100).toString());
        }
      } catch (loadError) {
        if (active) setLoadError(loadError instanceof Error ? loadError.message : "Could not load the listing form.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => { active = false; };
  }, [itemId, router]);

  const selectedCategory = categories.find((category) => category.id === categoryId);

  function handleCategoryChange(event: ChangeEvent<HTMLSelectElement>) {
    const nextCategoryId = event.target.value;
    setCategoryId(nextCategoryId);
    if (!depositChanged) {
      const nextCategory = categories.find((category) => category.id === nextCategoryId);
      const pricePaise = parsePaise(priceInput) ?? 7500;
      const amount = Math.round(pricePaise * (nextCategory?.default_deposit_pct ?? 25) / 100);
      setDepositInput((amount / 100).toFixed(2).replace(/\.00$/, ""));
    }
  }

  function handlePriceChange(value: string) {
    setPriceInput(value);
    if (!depositChanged) {
      const pricePaise = parsePaise(value);
      const percentage = selectedCategory?.default_deposit_pct ?? 25;
      if (pricePaise !== null) {
        setDepositInput((Math.round(pricePaise * percentage / 100) / 100).toFixed(2).replace(/\.00$/, ""));
      }
    }
  }

  function choosePhotos(event: ChangeEvent<HTMLInputElement>) {
    setError("");
    const files = Array.from(event.target.files ?? []);
    if (files.some((file) => !file.type.startsWith("image/"))) {
      setError("Choose image files only.");
      event.target.value = "";
      return;
    }
    if (files.length > 6) {
      setError("Choose no more than 6 photos.");
      event.target.value = "";
      return;
    }
    setImageFiles(files);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setCreatedId("");
    const formData = new FormData(event.currentTarget);
    const title = String(formData.get("title") ?? "").trim();
    const description = String(formData.get("description") ?? "").trim();
    const pricePaise = parsePaise(priceInput);
    const depositPaise = parsePaise(depositInput);
    const purchaseYearValue = ageType === "purchase" ? Number(purchaseYear) : null;
    const today = new Date().toISOString().slice(0, 10);
    if (title.length < 2 || title.length > 120 || description.length > 500) {
      setError("Add a short title and keep the description under 500 characters.");
      return;
    }
    if (!categoryId || !areaId) {
      setError("Choose a category and pickup area.");
      return;
    }
    if (pricePaise === null || pricePaise <= 0 || depositPaise === null) {
      setError("Enter a valid daily price and deposit in rupees.");
      return;
    }
    if (ageType === "manufactured" && (!manufacturedOn || manufacturedOn > today)) {
      setError("Enter a valid manufacturing date that is not in the future.");
      return;
    }
    if (ageType === "purchase" && (!Number.isInteger(purchaseYearValue) || purchaseYearValue! < 1900 || purchaseYearValue! > new Date().getFullYear())) {
      setError("Enter a valid purchase year.");
      return;
    }
    if (!editing && (imageFiles.length < 3 || imageFiles.length > 6)) {
      setError("Add 3 to 6 photos of your item.");
      return;
    }

    const draft: ItemDraft = {
      category_id: categoryId,
      title,
      description,
      manufactured_on: ageType === "manufactured" ? manufacturedOn : null,
      purchase_year: ageType === "purchase" ? purchaseYearValue : null,
      condition_overall: condition,
      checklist: {
        works_fully: worksFully,
        scratches_or_dents: hasScratches,
        missing_parts: missingParts,
        notes: String(formData.get("notes") ?? "").trim(),
      },
      price_per_day_paise: pricePaise,
      deposit_paise: depositPaise,
      pickup_area_id: areaId,
      move_out_listing: formData.get("move_out_listing") === "on",
      available_from: String(formData.get("available_from") ?? "") || null,
    };

    setSaving(true);
    try {
      if (itemId) {
        await updateItem(itemId, draft);
        setCreatedId(itemId);
      } else {
        const created = await createItem(draft, imageFiles);
        setCreatedId(created.id);
      }
    } catch (saveError) {
      setError(saveError instanceof Error ? saveError.message : "Could not save your listing.");
    } finally {
      setSaving(false);
    }
  }

  async function changeStatus(status: "active" | "paused") {
    if (!itemId || !item) return;
    setError("");
    setManageMessage("");
    setManaging(true);
    try {
      await updateItem(itemId, { status });
      setItem({ ...item, status });
      setManageMessage(status === "paused" ? "Listing paused." : "Listing is active again.");
    } catch (manageError) {
      setError(manageError instanceof Error ? manageError.message : "Could not update listing status.");
    } finally {
      setManaging(false);
    }
  }

  async function deleteListing() {
    if (!itemId || !window.confirm("Delete this listing? It will no longer appear in search.")) return;
    setError("");
    setManageMessage("");
    setManaging(true);
    try {
      await updateItem(itemId, { status: "deleted" });
      setDeleted(true);
    } catch (manageError) {
      setError(manageError instanceof Error ? manageError.message : "Could not delete this listing.");
    } finally {
      setManaging(false);
    }
  }

  if (loading) return <Spinner label={editing ? "Loading listing" : "Loading listing form"} />;
  if (loadError) return <p className="rounded-lg bg-red-50 p-4 text-red-800" role="alert">{loadError}</p>;
  if (item?.status === "deleted") {
    return <Card><p className="text-slate-700">This listing has been deleted and can no longer be managed.</p></Card>;
  }
  if (categories.length === 0 || areas.length === 0) {
    return <Card><p className="text-slate-700">Listings need at least one category and pickup area. Please try again after those options are available.</p></Card>;
  }

  if (deleted) {
    return (
      <Card className="space-y-4">
        <h1 className="text-2xl font-bold">Listing deleted</h1>
        <p className="text-slate-700">This item will no longer appear in search.</p>
        <Link className="inline-flex min-h-11 items-center rounded-lg bg-emerald-700 px-4 font-semibold text-white" href="/profile">Go to your profile</Link>
      </Card>
    );
  }

  if (createdId) {
    return (
      <Card className="space-y-4">
        <Badge>{editing ? "Changes saved" : "Listing created"}</Badge>
        <h1 className="text-2xl font-bold">{editing ? "Your listing is up to date." : "Your item is ready to share."}</h1>
        <div className="flex flex-wrap gap-3">
          <Link className="inline-flex min-h-11 items-center rounded-lg bg-emerald-700 px-4 font-semibold text-white" href={`/items/${createdId}`}>View listing</Link>
          {editing && <Link className="inline-flex min-h-11 items-center rounded-lg border border-slate-300 px-4 font-semibold" href={`/items/${createdId}/edit`}>Manage listing</Link>}
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-3xl font-bold sm:text-4xl">{editing ? "Edit your listing" : "List an item"}</h1>
        <p className="mt-1 text-sm text-slate-600">Start with photos. You can add the important details in a few taps.</p>
      </div>

      <form className="space-y-5" onSubmit={submit}>
        <Card className="space-y-4">
          <div>
            <label className="mb-1 block text-sm font-semibold" htmlFor="photos">Item photos {editing ? "(existing)" : "(3 to 6 required)"}</label>
            {editing ? (
              <div className="grid grid-cols-3 gap-2">
                {existingPhotos.map((photo) => <img alt={`Photo of ${item?.title ?? "listed item"}`} className="aspect-square w-full rounded-2xl object-cover" key={photo.id} src={photo.url} />)}
              </div>
            ) : (
              <>
                <Input accept="image/*" className="pt-2" id="photos" multiple onChange={choosePhotos} type="file" />
                <p className="mt-1 text-xs text-slate-600">Photos are resized to about 1280px and compressed before upload.</p>
                {imageUrls.length > 0 && (
                  <div className="mt-3 grid grid-cols-3 gap-2">
                    {imageUrls.map((url, index) => <img alt={`Selected item photo ${index + 1}`} className="aspect-square w-full rounded-2xl object-cover" key={url} src={url} />)}
                  </div>
                )}
              </>
            )}
          </div>
          <label className="block space-y-1 text-sm font-medium">
            <span>Item title</span>
            <Input defaultValue={item?.title ?? ""} maxLength={120} name="title" placeholder="e.g. Bosch hand drill" required />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>Category</span>
            <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" onChange={handleCategoryChange} required value={categoryId}>
              <option value="">Choose category</option>
              {categories.map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}
            </select>
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>Short description</span>
            <textarea className="min-h-24 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" defaultValue={item?.description ?? ""} maxLength={500} name="description" placeholder="What should a neighbour know before borrowing it?" />
          </label>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Age and condition</h2>
          <fieldset className="space-y-2">
            <legend className="mb-2 text-sm font-medium">Age information</legend>
            <div className="flex flex-wrap gap-2">
              <button aria-pressed={ageType === "purchase"} className={`min-h-11 rounded-lg border px-3 ${ageType === "purchase" ? "border-emerald-800 bg-emerald-50 text-emerald-900" : "border-slate-300"}`} onClick={() => setAgeType("purchase")} type="button">Purchase year</button>
              <button aria-pressed={ageType === "manufactured"} className={`min-h-11 rounded-lg border px-3 ${ageType === "manufactured" ? "border-emerald-800 bg-emerald-50 text-emerald-900" : "border-slate-300"}`} onClick={() => setAgeType("manufactured")} type="button">Manufacturing date</button>
            </div>
            {ageType === "purchase" ? (
              <Input aria-label="Purchase year" max={new Date().getFullYear()} min={1900} onChange={(event) => setPurchaseYear(event.target.value)} placeholder="e.g. 2022" required type="number" value={purchaseYear} />
            ) : (
              <Input aria-label="Manufacturing date" max={new Date().toISOString().slice(0, 10)} onChange={(event) => setManufacturedOn(event.target.value)} required type="date" value={manufacturedOn} />
            )}
          </fieldset>
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">Overall condition</legend>
            <div className="grid grid-cols-3 gap-2">
              {([
                ["like_new", "Like new"],
                ["good", "Good"],
                ["fair", "Fair"],
              ] as const).map(([value, label]) => (
                <button aria-pressed={condition === value} className={`min-h-12 rounded-lg border px-2 text-sm font-semibold ${condition === value ? "border-emerald-800 bg-emerald-50 text-emerald-900" : "border-slate-300 bg-white"}`} key={value} onClick={() => setCondition(value)} type="button">
                  {label}
                </button>
              ))}
            </div>
          </fieldset>
          <YesNo label="Works fully" value={worksFully} onChange={setWorksFully} />
          <YesNo label="Visible scratches or dents" value={hasScratches} onChange={setHasScratches} />
          <YesNo label="Missing parts" value={missingParts} onChange={setMissingParts} />
          <label className="block space-y-1 text-sm font-medium">
            <span>Condition notes (optional)</span>
            <textarea className="min-h-20 w-full rounded-lg border border-slate-300 bg-white px-3 py-2" defaultValue={item ? checklistFrom(item.checklist).notes : ""} maxLength={300} name="notes" placeholder="Add any useful detail" />
          </label>
        </Card>

        <Card className="space-y-4">
          <h2 className="text-lg font-semibold">Price and pickup</h2>
          {selectedCategory && (
            <p className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-950">
              {selectedCategory.name} guide: {formatRs(selectedCategory.suggested_price_min)}–{formatRs(selectedCategory.suggested_price_max)} per day
            </p>
          )}
          <label className="block space-y-1 text-sm font-medium">
            <span>Price per day (Rs.)</span>
            <Input inputMode="decimal" min="0.01" onChange={(event) => handlePriceChange(event.target.value)} required step="0.01" type="number" value={priceInput} />
            <span className="block text-xs font-normal text-slate-600">Rs 75/day is the starter placeholder. You can change it.</span>
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>Refundable deposit (Rs.)</span>
            <Input inputMode="decimal" min="0" onChange={(event) => { setDepositChanged(true); setDepositInput(event.target.value); }} required step="0.01" type="number" value={depositInput} />
            <span className="block text-xs font-normal text-slate-600">Suggested using this category's {selectedCategory?.default_deposit_pct ?? 25}% default.</span>
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>Pickup area</span>
            <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" onChange={(event) => setAreaId(event.target.value)} required value={areaId}>
              <option value="">Choose pickup area</option>
              {areas.map((area) => <option key={area.id} value={area.id}>{area.name}, {area.city}{area.pincode ? ` (${area.pincode})` : ""}</option>)}
            </select>
          </label>
          <label className="flex min-h-12 items-center gap-3 text-sm font-medium">
            <input className="h-5 w-5 accent-emerald-700" defaultChecked={item?.move_out_listing ?? false} name="move_out_listing" type="checkbox" />
            This is a move-out listing
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>Available from (optional)</span>
            <Input defaultValue={item?.available_from ?? ""} min={editing ? undefined : new Date().toISOString().slice(0, 10)} name="available_from" type="date" />
          </label>
        </Card>

        {error && <p className="rounded-lg bg-red-50 p-3 text-sm text-red-800" role="alert">{error}</p>}
        <Button className="w-full" disabled={saving} type="submit">{saving ? "Saving listing..." : editing ? "Save changes" : "Create listing"}</Button>
      </form>
      {editing && item && (
        <Card className="space-y-3">
          <h2 className="text-lg font-semibold">Listing status</h2>
          <p className="text-sm text-slate-700">Current status: <span className="font-semibold">{item.status}</span></p>
          {manageMessage && <p className="text-sm text-emerald-800" role="status">{manageMessage}</p>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <Button className="flex-1" disabled={managing} onClick={() => void changeStatus(item.status === "active" ? "paused" : "active")} type="button" variant="secondary">
              {item.status === "active" ? "Pause listing" : "Resume listing"}
            </Button>
            <Button className="flex-1" disabled={managing} onClick={() => void deleteListing()} type="button" variant="danger">
              Delete listing
            </Button>
          </div>
          <p className="text-xs text-slate-600">Listings can only be edited, paused or deleted when no active booking is in progress.</p>
        </Card>
      )}
    </div>
  );
}

function YesNo({ label, value, onChange }: { label: string; value: boolean; onChange: (value: boolean) => void }) {
  return (
    <fieldset className="flex items-center justify-between gap-3">
      <legend className="sr-only">{label}</legend>
      <span className="text-sm font-medium">{label}</span>
      <div aria-label={label} className="flex gap-2" role="group">
        {[true, false].map((choice) => (
          <button aria-pressed={value === choice} className={`min-h-11 min-w-16 rounded-lg border px-3 text-sm font-semibold ${value === choice ? "border-emerald-800 bg-emerald-50 text-emerald-900" : "border-slate-300 bg-white"}`} key={choice ? "yes" : "no"} onClick={() => onChange(choice)} type="button">
            {choice ? "Yes" : "No"}
          </button>
        ))}
      </div>
    </fieldset>
  );
}
