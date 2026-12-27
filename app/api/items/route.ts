import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { failureResponse, reportQueryFailure, reportUnexpectedFailure, type QueryFailure } from "@/app/api/items/_errors";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { createServerClient } from "@/lib/supabase/server";
import { canLend, getUserRole } from "@/lib/roles";
import type { ConditionOverall, Database, Json } from "@/lib/types";

const route = "api/items";
const pageSize = 12;
const conditionValues: ConditionOverall[] = ["like_new", "good", "fair"];
const selectItemColumns = "id, owner_id, category_id, title, description, manufactured_on, purchase_year, information, condition_overall, checklist, price_per_day_paise, deposit_paise, pickup_area_id, status, move_out_listing, available_from, created_at";
const requiredDraftKeys = [
  "category_id", "title", "description", "manufactured_on", "purchase_year", "condition_overall",
  "checklist", "price_per_day_paise", "deposit_paise", "pickup_area_id", "move_out_listing", "available_from",
];

type PublicProfile = Pick<
  Database["public"]["Tables"]["users"]["Row"],
  "id" | "name" | "avatar_url" | "sharescore" | "eligible_loans" | "area_id"
>;
type ProfileDatabase = Omit<Database, "public"> & {
  public: Omit<Database["public"], "Views"> & {
    Views: Database["public"]["Views"] & {
      public_profiles: { Row: PublicProfile; Relationships: [] };
    };
  };
};
type ItemRow = Database["public"]["Tables"]["items"]["Row"];

function withPublicProfiles(client: Awaited<ReturnType<typeof createServerClient>>) {
  return client as unknown as SupabaseClient<ProfileDatabase>;
}

function isDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function optionalNumber(params: URLSearchParams, name: string): number | undefined {
  const value = params.get(name)?.trim();
  return value ? Number(value) : undefined;
}

function filterRows(
  rows: ItemRow[],
  name: string,
  applied: boolean,
  predicate: (row: ItemRow) => boolean,
): ItemRow[] {
  const filtered = applied ? rows.filter(predicate) : rows;
  console.log(`[${route}] after filter ${name}`, {
    applied,
    inputCount: rows.length,
    rowCount: filtered.length,
  });
  return filtered;
}

function logJoin(name: string, itemCount: number, relatedCount: number, matchedCount?: number) {
  console.log(`[${route}] after join ${name}`, {
    itemCount,
    relatedRowCount: relatedCount,
    itemsWithRelatedRows: matchedCount,
  });
}

function emptyResult(page: number) {
  return NextResponse.json({ items: [], page, hasMore: false });
}

function invalidReference(query: string, value: string): QueryFailure {
  return reportQueryFailure(route, query, {
    message: `No matching ${query} row exists for listing reference ${value}.`,
    details: null,
    hint: "Check that the referenced row exists and is publicly readable.",
    code: "MISSING_LISTING_REFERENCE",
  });
}

function isListingDraft(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const draft = value as Record<string, unknown>;
  if (Object.keys(draft).length !== requiredDraftKeys.length
    || requiredDraftKeys.some((key) => !Object.prototype.hasOwnProperty.call(draft, key))) return false;
  return typeof draft.category_id === "string"
    && typeof draft.title === "string" && draft.title.trim().length >= 2 && draft.title.length <= 120
    && typeof draft.description === "string" && draft.description.length <= 1000
    && (draft.manufactured_on === null || typeof draft.manufactured_on === "string")
    && (draft.purchase_year === null || (typeof draft.purchase_year === "number" && Number.isInteger(draft.purchase_year)
      && draft.purchase_year >= 1900 && draft.purchase_year <= new Date().getFullYear()))
    && conditionValues.includes(draft.condition_overall as ConditionOverall)
    && typeof draft.checklist === "object" && draft.checklist !== null && !Array.isArray(draft.checklist)
    && Number.isSafeInteger(draft.price_per_day_paise) && Number(draft.price_per_day_paise) >= 0
    && Number.isSafeInteger(draft.deposit_paise) && Number(draft.deposit_paise) >= 0
    && typeof draft.pickup_area_id === "string"
    && typeof draft.move_out_listing === "boolean"
    && (draft.available_from === null || typeof draft.available_from === "string");
}

export async function POST(request: Request) {
  try {
    const client = await createServerClient();
    const { data: auth, error: authError } = await client.auth.getUser();
    if (authError) {
      console.error(`[${route}] auth.getUser failed`, authError);
      return NextResponse.json({ error: "Could not verify your session." }, { status: 401 });
    }
    if (!auth.user) return NextResponse.json({ error: "Sign in to create a listing." }, { status: 401 });

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
    }
    if (!isListingDraft(body)) return NextResponse.json({ error: "One or more listing fields are invalid." }, { status: 400 });

    const role = await getUserRole(auth.user.id, supabaseAdmin);
    if (!canLend(role)) return NextResponse.json({ error: "Switch to lending in your profile to list items." }, { status: 403 });

    const { data: item, error } = await supabaseAdmin.from("items")
      .insert({
        ...body,
        checklist: body.checklist as Json,
        owner_id: auth.user.id,
        information: null,
        status: "active",
      })
      .select("*")
      .single();
    if (error) {
      const failure = reportQueryFailure(route, "item insert", error);
      return failureResponse("Could not create this listing.", [failure]);
    }
    return NextResponse.json({ item }, { status: 201 });
  } catch (error) {
    return reportUnexpectedFailure(route, "Could not create this listing.", error);
  }
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const areaId = params.get("areaId")?.trim() || undefined;
    const categoryId = params.get("categoryId")?.trim() || undefined;
    const startDate = params.get("startDate")?.trim() || undefined;
    const endDate = params.get("endDate")?.trim() || undefined;
    const condition = params.get("condition")?.trim() || undefined;
    const minPricePaise = optionalNumber(params, "minPricePaise");
    const maxPricePaise = optionalNumber(params, "maxPricePaise");
    const minShareScore = optionalNumber(params, "minShareScore");
    const pageValue = params.get("page")?.trim();
    const page = pageValue ? Number(pageValue) : 1;

    console.log(`[${route}] received params`, Object.fromEntries(params.entries()));

    if ((startDate && !endDate) || (!startDate && endDate)
      || (startDate && endDate && (!isDate(startDate) || !isDate(endDate) || startDate > endDate))) {
      return NextResponse.json({ error: "Enter a valid start and end date." }, { status: 400 });
    }
    if (condition && !conditionValues.includes(condition as ConditionOverall)) {
      return NextResponse.json({ error: "Choose a valid condition." }, { status: 400 });
    }
    if (![minPricePaise, maxPricePaise].every((value) => value === undefined || (Number.isSafeInteger(value) && value >= 0))
      || (minPricePaise !== undefined && maxPricePaise !== undefined && minPricePaise > maxPricePaise)
      || (minShareScore !== undefined && (!Number.isFinite(minShareScore) || minShareScore < 0 || minShareScore > 100))
      || !Number.isSafeInteger(page) || page < 1) {
      return NextResponse.json({ error: "One or more search filters are invalid." }, { status: 400 });
    }

    const client = await createServerClient();
    const { data: baseRows, error: itemError } = await client
      .from("items")
      .select(selectItemColumns)
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(500);
    if (itemError) {
      const failure = reportQueryFailure(route, "item base query", itemError);
      return failureResponse("Could not load listings.", [failure]);
    }

    let rows = baseRows ?? [];
    console.log(`[${route}] after base query`, { status: "active", rowCount: rows.length });
    let rlsVisibilityDiagnostic: {
      serverVisibleActiveCount: number;
      publicViewActiveCount: number;
      publicViewAreaMatches: number;
    } | undefined;
    if (rows.length === 0) {
      let publicViewQuery = client.from("listings_public").select("id, pickup_area_id").limit(500);
      if (areaId) publicViewQuery = publicViewQuery.eq("pickup_area_id", areaId);
      const { data: publicViewRows, error: publicViewError } = await publicViewQuery;
      if (publicViewError) {
        const failure = reportQueryFailure(route, "listings_public visibility diagnostic", publicViewError);
        return failureResponse("Could not diagnose listing visibility.", [failure]);
      }
      const viewRows = publicViewRows ?? [];
      const areaMatches = areaId ? viewRows.filter((item) => item.pickup_area_id === areaId).length : 0;
      console.log(`[${route}] public view visibility diagnostic`, {
        serverVisibleActiveCount: rows.length,
        publicViewActiveCount: viewRows.length,
        publicViewAreaMatches: areaMatches,
      });
      if (areaId ? areaMatches > 0 : viewRows.length > 0) {
        rlsVisibilityDiagnostic = {
          serverVisibleActiveCount: rows.length,
          publicViewActiveCount: viewRows.length,
          publicViewAreaMatches: areaMatches,
        };
      }
    }
    rows = filterRows(rows, "area", Boolean(areaId), (item) => item.pickup_area_id === areaId);
    rows = filterRows(rows, "category", Boolean(categoryId), (item) => item.category_id === categoryId);
    rows = filterRows(rows, "condition", Boolean(condition), (item) => item.condition_overall === condition);
    rows = filterRows(rows, "minimum price", minPricePaise !== undefined, (item) => item.price_per_day_paise >= (minPricePaise ?? 0));
    rows = filterRows(rows, "maximum price", maxPricePaise !== undefined, (item) => item.price_per_day_paise <= (maxPricePaise ?? Number.MAX_SAFE_INTEGER));
    rows = filterRows(rows, "available from", Boolean(startDate), (item) => !item.available_from || item.available_from <= (startDate ?? ""));

    if (rows.length === 0) {
      for (const join of ["item_photos", "areas", "categories", "public_profiles", "availability_blocks", "bookings"]) {
        logJoin(join, 0, 0, 0);
      }
      console.log(`[${route}] after filter minimum ShareScore`, { applied: minShareScore !== undefined, inputCount: 0, rowCount: 0 });
      console.log(`[${route}] after filter requested dates`, { applied: Boolean(startDate && endDate), inputCount: 0, rowCount: 0 });
      if (rlsVisibilityDiagnostic) {
        const failure = reportQueryFailure(route, "item RLS visibility", {
          message: "The server Supabase client cannot read active listings that public.listings_public can see. Apply supabase/migrations/002_public_read.sql.",
          details: JSON.stringify(rlsVisibilityDiagnostic),
          hint: "Check that the public.items SELECT grant and active-item SELECT policy from 002_public_read.sql are installed in this Supabase project.",
          code: "ACTIVE_LISTING_RLS_POLICY_MISSING",
        });
        return failureResponse("Public listing reads are blocked by RLS.", [failure]);
      }
      return emptyResult(page);
    }

    const itemIds = rows.map((item) => item.id);
    const ownerIds = [...new Set(rows.map((item) => item.owner_id))];
    const categoryIds = [...new Set(rows.map((item) => item.category_id))];
    const areaIds = [...new Set(rows.map((item) => item.pickup_area_id))];
    const profileClient = withPublicProfiles(client);

    const [photosResult, areasResult, categoriesResult, profilesResult, blocksResult, bookingsResult] = await Promise.all([
      client.from("item_photos").select("id, item_id, url").in("item_id", itemIds).order("created_at"),
      client.from("areas").select("id, name, city, pincode").in("id", areaIds),
      client.from("categories").select("id, name").in("id", categoryIds),
      profileClient.from("public_profiles").select("id, name, avatar_url, sharescore, eligible_loans, area_id").in("id", ownerIds),
      client.from("availability_blocks").select("item_id, start_date, end_date").in("item_id", itemIds),
      client.from("bookings").select("item_id, start_date, end_date").in("item_id", itemIds)
        .in("status", ["requested", "confirmed", "handed_over"]),
    ]);

    console.log(`[${route}] related query row counts`, {
      item_photos: photosResult.data?.length ?? 0,
      areas: areasResult.data?.length ?? 0,
      categories: categoriesResult.data?.length ?? 0,
      public_profiles: profilesResult.data?.length ?? 0,
      availability_blocks: blocksResult.data?.length ?? 0,
      bookings: bookingsResult.data?.length ?? 0,
    });

    const failures: QueryFailure[] = [];
    const recoveredFailures: QueryFailure[] = [];
    if (photosResult.error) failures.push(reportQueryFailure(route, "item_photos", photosResult.error));
    if (areasResult.error) failures.push(reportQueryFailure(route, "areas", areasResult.error));
    if (categoriesResult.error) failures.push(reportQueryFailure(route, "categories", categoriesResult.error));
    if (profilesResult.error) failures.push(reportQueryFailure(route, "lender profile", profilesResult.error));
    if (blocksResult.error) failures.push(reportQueryFailure(route, "availability_blocks", blocksResult.error));
    if (bookingsResult.error) {
      recoveredFailures.push(reportQueryFailure(route, "bookings (RLS-scoped attempt)", bookingsResult.error));
    }
    if (failures.length > 0) return failureResponse("Could not load listing details.", [...failures, ...recoveredFailures]);

    const { data: allBookingRanges, error: adminBookingsError } = await supabaseAdmin
      .from("bookings")
      .select("item_id, start_date, end_date")
      .in("item_id", itemIds)
      .in("status", ["requested", "confirmed", "handed_over"]);
    if (adminBookingsError) {
      logJoin("bookings (service-role date-range fallback)", rows.length, 0);
      failures.push(reportQueryFailure(route, "bookings (service-role date-range fallback)", adminBookingsError));
      return failureResponse("Could not load listing availability.", [...failures, ...recoveredFailures]);
    }
    logJoin("bookings (service-role date-range fallback)", rows.length, allBookingRanges?.length ?? 0);

    const photos = photosResult.data ?? [];
    const areas = areasResult.data ?? [];
    const categories = categoriesResult.data ?? [];
    const profiles = profilesResult.data ?? [];
    const blocks = blocksResult.data ?? [];
    const bookingRanges = allBookingRanges ?? [];
    const areasById = new Map(areas.map((area) => [area.id, area]));
    const categoriesById = new Map(categories.map((category) => [category.id, category]));
    const profilesById = new Map(profiles.map((profile) => [profile.id, profile]));
    const photosByItem = new Map<string, { id: string; url: string }[]>();
    const unavailableByItem = new Map<string, { start_date: string; end_date: string }[]>();

    for (const photo of photos) {
      const itemPhotos = photosByItem.get(photo.item_id) ?? [];
      itemPhotos.push({ id: photo.id, url: photo.url });
      photosByItem.set(photo.item_id, itemPhotos);
    }
    for (const range of [...blocks, ...bookingRanges]) {
      const itemRanges = unavailableByItem.get(range.item_id) ?? [];
      itemRanges.push({ start_date: range.start_date, end_date: range.end_date });
      unavailableByItem.set(range.item_id, itemRanges);
    }

    logJoin("item_photos", rows.length, photos.length, photosByItem.size);
    logJoin("areas", rows.length, areas.length, rows.filter((item) => areasById.has(item.pickup_area_id)).length);
    logJoin("categories", rows.length, categories.length, rows.filter((item) => categoriesById.has(item.category_id)).length);
    logJoin("public_profiles", rows.length, profiles.length, rows.filter((item) => profilesById.has(item.owner_id)).length);
    logJoin("availability_blocks", rows.length, blocks.length, new Set(blocks.map((block) => block.item_id)).size);
    logJoin("bookings", rows.length, bookingRanges.length, new Set(bookingRanges.map((booking) => booking.item_id)).size);

    const integrityFailures: QueryFailure[] = [];
    const beforeScoreFilter = rows;
    rows = filterRows(
      rows,
      "minimum ShareScore",
      minShareScore !== undefined,
      (item) => {
        const score = profilesById.get(item.owner_id)?.sharescore;
        return score !== undefined && score !== null && score >= (minShareScore ?? 0);
      },
    );
    const afterScoreCount = rows.length;
    rows = filterRows(
      rows,
      "requested dates",
      Boolean(startDate && endDate),
      (item) => {
        if (!startDate || !endDate) return true;
        return !(unavailableByItem.get(item.id) ?? []).some(
          (range) => range.start_date <= endDate && range.end_date >= startDate,
        );
      },
    );
    console.log(`[${route}] item counts after joins and filters`, {
      beforeScoreFilter: beforeScoreFilter.length,
      afterScoreFilter: afterScoreCount,
      afterAvailabilityFilter: rows.length,
    });

    const items = rows.map((item) => {
      const area = areasById.get(item.pickup_area_id);
      const category = categoriesById.get(item.category_id);
      const lender = profilesById.get(item.owner_id);
      if (!area) integrityFailures.push(invalidReference("areas", item.pickup_area_id));
      if (!category) integrityFailures.push(invalidReference("categories", item.category_id));
      if (!lender) integrityFailures.push(invalidReference("lender profile", item.owner_id));
      const { owner_id: _ownerId, ...publicItem } = item;
      return {
        ...publicItem,
        lender_name: lender?.name || "Sahakarya member",
        lender_avatar_url: lender?.avatar_url ?? null,
        lender_sharescore: lender ? Number(lender.sharescore) : null,
        lender_eligible_loans: lender?.eligible_loans ?? null,
        area_name: area?.name ?? "Area unavailable",
        area_city: area?.city ?? "",
        area_pincode: area?.pincode ?? null,
        category_name: category?.name ?? "Category unavailable",
        photos: photosByItem.get(item.id) ?? [],
        blocked_dates: unavailableByItem.get(item.id) ?? [],
      };
    });

    const offset = (page - 1) * pageSize;
    console.log(`[${route}] after pagination`, { inputCount: items.length, rowCount: items.slice(offset, offset + pageSize).length, page });
    return NextResponse.json({
      items: items.slice(offset, offset + pageSize),
      page,
      hasMore: offset + pageSize < items.length,
      ...(process.env.NODE_ENV !== "production" && (recoveredFailures.length > 0 || integrityFailures.length > 0)
        ? { debug: [...recoveredFailures, ...integrityFailures] }
        : {}),
    });
  } catch (error) {
    return reportUnexpectedFailure(route, "Could not load listings.", error);
  }
}
