"use client";

import { createBrowserClient } from "@/lib/supabase/client";
import type { ConditionOverall, Database, Json } from "@/lib/types";

type Item = Database["public"]["Tables"]["items"]["Row"];
type Area = Database["public"]["Tables"]["areas"]["Row"];
type Category = Database["public"]["Tables"]["categories"]["Row"];
type ItemPhoto = Database["public"]["Tables"]["item_photos"]["Row"];

export type ItemDraft = Pick<
  Item,
  | "category_id"
  | "title"
  | "description"
  | "manufactured_on"
  | "purchase_year"
  | "condition_overall"
  | "checklist"
  | "price_per_day_paise"
  | "deposit_paise"
  | "pickup_area_id"
  | "move_out_listing"
  | "available_from"
>;

export type PublicListing = Omit<Item, "owner_id"> & {
  lender_name: string;
  lender_avatar_url: string | null;
  lender_sharescore: number | null;
  lender_eligible_loans: number | null;
  area_name: string;
  area_city: string;
  area_pincode: string | null;
  category_name: string;
  photos: Pick<ItemPhoto, "id" | "url">[];
  blocked_dates: { start_date: string; end_date: string }[];
};

export type SearchItemsOptions = {
  areaId?: string;
  categoryId?: string;
  startDate?: string;
  endDate?: string;
  minPricePaise?: number;
  maxPricePaise?: number;
  condition?: ConditionOverall;
  minShareScore?: number;
  page?: number;
};

export type SearchItemsResult = {
  items: PublicListing[];
  page: number;
  hasMore: boolean;
};

type SupabaseErrorDetails = {
  message?: string;
  details?: string | null;
  hint?: string | null;
  code?: string | null;
};

function logSupabaseFailure(query: string, error: unknown): Error {
  const fields = (typeof error === "object" && error !== null ? error : {}) as SupabaseErrorDetails;
  const details = {
    message: fields.message ?? "Unknown Supabase error",
    details: fields.details ?? null,
    hint: fields.hint ?? null,
    code: fields.code ?? null,
    object: error,
  };
  console.error(`[lib/items] ${query} query failed`, details);
  return new Error(`${query} query failed: ${details.message}`);
}

function logApiFailure(operation: string, details: unknown) {
  console.error(`[lib/items] ${operation} failed`, details);
}

export async function getItem(id: string): Promise<{ item: Item; photos: ItemPhoto[] }> {
  const supabase = createBrowserClient();
  const [itemResult, photosResult] = await Promise.all([
    supabase.from("items").select("*").eq("id", id).single(),
    supabase.from("item_photos").select("*").eq("item_id", id).order("created_at"),
  ]);
  const failures: Error[] = [];
  if (itemResult.error) failures.push(logSupabaseFailure("item", itemResult.error));
  if (photosResult.error) failures.push(logSupabaseFailure("item_photos", photosResult.error));
  if (!itemResult.data) failures.push(logSupabaseFailure("item", {
    message: "No item row was returned.",
    details: null,
    hint: null,
    code: "EMPTY_ITEM_RESULT",
  }));
  if (!photosResult.data) failures.push(logSupabaseFailure("item_photos", {
    message: "No item_photos result was returned.",
    details: null,
    hint: null,
    code: "EMPTY_ITEM_PHOTOS_RESULT",
  }));
  if (failures.length > 0) throw new Error(failures.map((failure) => failure.message).join("; "));
  if (!itemResult.data || !photosResult.data) throw new Error("The item query returned no result.");
  return { item: itemResult.data, photos: photosResult.data };
}

export async function getItemOptions(): Promise<{ areas: Area[]; categories: Category[] }> {
  const supabase = createBrowserClient();
  const [areasResult, categoriesResult] = await Promise.all([
    supabase.from("areas").select("*").order("name"),
    supabase.from("categories").select("*").order("name"),
  ]);
  const failures: Error[] = [];
  if (areasResult.error) failures.push(logSupabaseFailure("areas", areasResult.error));
  if (categoriesResult.error) failures.push(logSupabaseFailure("categories", categoriesResult.error));
  if (!areasResult.data) failures.push(logSupabaseFailure("areas", {
    message: "No areas result was returned.",
    details: null,
    hint: null,
    code: "EMPTY_AREAS_RESULT",
  }));
  if (!categoriesResult.data) failures.push(logSupabaseFailure("categories", {
    message: "No categories result was returned.",
    details: null,
    hint: null,
    code: "EMPTY_CATEGORIES_RESULT",
  }));
  if (failures.length > 0) throw new Error(failures.map((failure) => failure.message).join("; "));
  if (!areasResult.data || !categoriesResult.data) throw new Error("The areas or categories query returned no result.");
  return { areas: areasResult.data, categories: categoriesResult.data };
}

export async function createItem(draft: ItemDraft, photos: File[]): Promise<Item> {
  if (photos.length < 3 || photos.length > 6) {
    throw new Error("Choose between 3 and 6 photos.");
  }

  const supabase = createBrowserClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError) throw logSupabaseFailure("auth.getUser", authError);
  if (!authData.user) throw new Error("Sign in to create a listing.");

  const createResponse = await fetch("/api/items", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(draft),
  });
  const createPayload = await createResponse.json() as { item?: Item; error?: string; debug?: unknown };
  if (!createResponse.ok || !createPayload.item) {
    logApiFailure("createItem API request", { status: createResponse.status, payload: createPayload });
    throw new Error(createPayload.error ?? "Could not create the listing.");
  }
  const item = createPayload.item;

  const uploadedPaths: string[] = [];
  try {
    const listingPhotos = [];
    for (const photo of photos) {
      const blob = await compressPhoto(photo);
      const path = `${item.id}/${crypto.randomUUID()}.jpg`;
      const { error: uploadError } = await supabase.storage
        .from("listing-photos")
        .upload(path, blob, { contentType: "image/jpeg", upsert: false });
      if (uploadError) throw logSupabaseFailure("listing-photos upload", uploadError);
      uploadedPaths.push(path);
      listingPhotos.push({
        item_id: item.id,
        url: supabase.storage.from("listing-photos").getPublicUrl(path).data.publicUrl,
        kind: "listing" as const,
      });
    }

    const { error: photosError } = await supabase.from("item_photos").insert(listingPhotos);
    if (photosError) throw logSupabaseFailure("item_photos insert", photosError);
    return item;
  } catch (error) {
    logApiFailure("createItem", error);
    const cleanupErrors: string[] = [];
    if (uploadedPaths.length > 0) {
      const { error: storageError } = await supabase.storage.from("listing-photos").remove(uploadedPaths);
      if (storageError) {
        const failure = logSupabaseFailure("listing-photos cleanup", storageError);
        cleanupErrors.push(failure.message);
      }
    }
    const { error: deleteError } = await supabase.from("items").delete().eq("id", item.id);
    if (deleteError) {
      const failure = logSupabaseFailure("items cleanup", deleteError);
      cleanupErrors.push(failure.message);
    }
    const message = error instanceof Error ? error.message : "Could not create the listing.";
    throw new Error(cleanupErrors.length > 0 ? `${message} ${cleanupErrors.join(" ")}` : message);
  }
}

export async function searchItems(options: SearchItemsOptions = {}): Promise<SearchItemsResult> {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  try {
    const response = await fetch(`/api/items?${params.toString()}`);
    const payload = (await response.json()) as { items?: PublicListing[]; page?: number; hasMore?: boolean; error?: string; debug?: unknown };
    if (!response.ok) {
      logApiFailure("searchItems API request", { status: response.status, payload });
      throw new Error(payload.error ?? "Could not search listings.");
    }
    if (!Array.isArray(payload.items)) {
      logApiFailure("searchItems API response", payload);
      throw new Error("The listings response was invalid.");
    }
    return {
      items: payload.items,
      page: payload.page ?? 1,
      hasMore: payload.hasMore ?? false,
    };
  } catch (error) {
    logApiFailure("searchItems", error);
    throw error;
  }
}

export async function getPublicItem(id: string): Promise<PublicListing> {
  try {
    const response = await fetch(`/api/items/${encodeURIComponent(id)}`);
    const payload = (await response.json()) as { item?: PublicListing; error?: string; debug?: unknown };
    if (!response.ok || !payload.item) {
      logApiFailure("getPublicItem API request", { status: response.status, payload });
      throw new Error(payload.error ?? "This listing is not available.");
    }
    return payload.item;
  } catch (error) {
    logApiFailure("getPublicItem", error);
    throw error;
  }
}

export async function updateItem(
  id: string,
  update: Partial<ItemDraft> | { status: "active" | "paused" } | { status: "deleted" },
): Promise<void> {
  const deleting = "status" in update && update.status === "deleted";
  try {
    const response = await fetch(`/api/items/${encodeURIComponent(id)}`, {
      method: deleting ? "DELETE" : "PATCH",
      headers: { "Content-Type": "application/json" },
      body: deleting ? undefined : JSON.stringify(update),
    });
    const payload = (await response.json()) as { error?: string; debug?: unknown };
    if (!response.ok) {
      logApiFailure("updateItem API request", { status: response.status, payload });
      throw new Error(payload.error ?? "Could not update this listing.");
    }
  } catch (error) {
    logApiFailure("updateItem", error);
    throw error;
  }
}

async function compressPhoto(file: File): Promise<Blob> {
  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = sourceUrl;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error(`Could not read ${file.name}.`));
    });

    const scale = Math.min(1, 1280 / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const context = canvas.getContext("2d");
    if (!context) throw new Error("Your browser could not process this photo.");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (result) => result ? resolve(result) : reject(new Error(`Could not compress ${file.name}.`)),
        "image/jpeg",
        0.7,
      );
    });
    return blob;
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

export function isChecklist(value: Json): value is {
  works_fully?: boolean;
  scratches_or_dents?: boolean;
  missing_parts?: boolean;
  notes?: string;
} {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const checklist = value as Record<string, Json | undefined>;
  return (checklist.works_fully === undefined || typeof checklist.works_fully === "boolean")
    && (checklist.scratches_or_dents === undefined || typeof checklist.scratches_or_dents === "boolean")
    && (checklist.missing_parts === undefined || typeof checklist.missing_parts === "boolean")
    && (checklist.notes === undefined || typeof checklist.notes === "string");
}
