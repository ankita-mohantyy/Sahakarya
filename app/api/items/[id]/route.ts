import { NextResponse } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";
import { canLend, getUserRole } from "@/lib/roles";
import type { ConditionOverall, Database, UserRole } from "@/lib/types";
import { failureResponse, reportQueryFailure, reportUnexpectedFailure, type QueryFailure } from "@/app/api/items/_errors";

type ItemUpdate = Partial<Pick<
  Database["public"]["Tables"]["items"]["Row"],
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
>> & { status?: "active" | "paused" };

const activeBookingStatuses = ["requested", "confirmed", "handed_over", "returned", "disputed"] as const;
const conditionValues: ConditionOverall[] = ["like_new", "good", "fair"];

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

function withPublicProfiles(client: Awaited<ReturnType<typeof createServerClient>>) {
  return client as unknown as SupabaseClient<ProfileDatabase>;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isValidUpdate(value: unknown): value is ItemUpdate {
  if (!isRecord(value) || Object.keys(value).length === 0) return false;
  const allowed = new Set([
    "category_id", "title", "description", "manufactured_on", "purchase_year", "condition_overall",
    "checklist", "price_per_day_paise", "deposit_paise", "pickup_area_id", "move_out_listing",
    "available_from", "status",
  ]);
  if (Object.keys(value).some((key) => !allowed.has(key))) return false;
  if (value.status !== undefined && value.status !== "active" && value.status !== "paused") return false;
  if (value.title !== undefined && (typeof value.title !== "string" || value.title.trim().length < 2 || value.title.length > 120)) return false;
  if (value.description !== undefined && (typeof value.description !== "string" || value.description.length > 1000)) return false;
  if (value.category_id !== undefined && typeof value.category_id !== "string") return false;
  if (value.pickup_area_id !== undefined && typeof value.pickup_area_id !== "string") return false;
  if (value.manufactured_on !== undefined && value.manufactured_on !== null && typeof value.manufactured_on !== "string") return false;
  if (value.available_from !== undefined && value.available_from !== null && typeof value.available_from !== "string") return false;
  if (value.purchase_year !== undefined && value.purchase_year !== null
    && (typeof value.purchase_year !== "number" || !Number.isInteger(value.purchase_year)
      || value.purchase_year < 1900 || value.purchase_year > new Date().getFullYear())) return false;
  if (value.condition_overall !== undefined && !conditionValues.includes(value.condition_overall as ConditionOverall)) return false;
  if (value.checklist !== undefined && !isRecord(value.checklist)) return false;
  if (value.price_per_day_paise !== undefined
    && (!Number.isSafeInteger(value.price_per_day_paise) || Number(value.price_per_day_paise) < 0)) return false;
  if (value.deposit_paise !== undefined
    && (!Number.isSafeInteger(value.deposit_paise) || Number(value.deposit_paise) < 0)) return false;
  if (value.move_out_listing !== undefined && typeof value.move_out_listing !== "boolean") return false;
  return true;
}

async function getOwnerItem(id: string) {
  const client = await createServerClient();
  const { data, error } = await client.auth.getUser();
  if (error) {
    const failure = reportQueryFailure("api/items/[id]", "auth.getUser", error);
    return { response: failureResponse("Could not verify your session.", [failure]) };
  }
  if (!data.user) return { response: NextResponse.json({ error: "Sign in to manage this listing." }, { status: 401 }) };

  let role: UserRole | null;
  try {
    role = await getUserRole(data.user.id, supabaseAdmin);
  } catch (error) {
    console.error("[api/items/[id]] role lookup failed", error);
    return { response: NextResponse.json({ error: "Could not verify your account role." }, { status: 500 }) };
  }
  if (!canLend(role)) {
    return { response: NextResponse.json({ error: "Switch to lending in your profile to manage listings." }, { status: 403 }) };
  }

  const { data: item, error: itemError } = await client
    .from("items").select("owner_id, status").eq("id", id).maybeSingle();
  if (itemError) {
    const failure = reportQueryFailure("api/items/[id]", "item", itemError);
    return { response: failureResponse("Could not verify listing ownership.", [failure]) };
  }
  if (!item || item.owner_id !== data.user.id) {
    return { response: NextResponse.json({ error: "You cannot manage this listing." }, { status: 404 }) };
  }
  if (item.status === "deleted") {
    return { response: NextResponse.json({ error: "This listing has been deleted." }, { status: 404 }) };
  }

  const { data: activeBookings, error: bookingError } = await client
    .from("bookings").select("id").eq("item_id", id).in("status", [...activeBookingStatuses]).limit(1);
  if (bookingError) {
    const failure = reportQueryFailure("api/items/[id]", "bookings", bookingError);
    return { response: failureResponse("Could not check active bookings.", [failure]) };
  }
  if (activeBookings?.length) {
    return { response: NextResponse.json({ error: "This listing cannot be changed while it has an active booking." }, { status: 409 }) };
  }
  return { client, ownerId: data.user.id };
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const route = "api/items/[id]";
  try {
    const { id } = await context.params;
    const client = await createServerClient();
    const { data: item, error: itemError } = await client
      .from("items")
      .select("id, owner_id, category_id, title, description, manufactured_on, purchase_year, information, condition_overall, checklist, price_per_day_paise, deposit_paise, pickup_area_id, status, move_out_listing, available_from, created_at")
      .eq("id", id)
      .eq("status", "active")
      .maybeSingle();
    if (itemError) {
      const failure = reportQueryFailure(route, "item", itemError);
      return failureResponse("Could not load this listing.", [failure]);
    }
    if (!item) return NextResponse.json({ error: "This listing is not available." }, { status: 404 });

    const profileClient = withPublicProfiles(client);
    const [photosResult, areaResult, categoryResult, lenderResult, blocksResult, bookingsResult] = await Promise.all([
      client.from("item_photos").select("id, url").eq("item_id", id).order("created_at"),
      client.from("areas").select("id, name, city, pincode").eq("id", item.pickup_area_id).maybeSingle(),
      client.from("categories").select("id, name").eq("id", item.category_id).maybeSingle(),
      profileClient.from("public_profiles").select("id, name, avatar_url, sharescore, eligible_loans, area_id").eq("id", item.owner_id).maybeSingle(),
      client.from("availability_blocks").select("start_date, end_date").eq("item_id", id),
      client.from("bookings").select("start_date, end_date").eq("item_id", id)
        .in("status", ["requested", "confirmed", "handed_over"]),
    ]);

    const failures: QueryFailure[] = [];
    const recoveredFailures: QueryFailure[] = [];
    if (photosResult.error) failures.push(reportQueryFailure(route, "item_photos", photosResult.error));
    if (areaResult.error) failures.push(reportQueryFailure(route, "area", areaResult.error));
    if (categoryResult.error) failures.push(reportQueryFailure(route, "category", categoryResult.error));
    if (lenderResult.error) failures.push(reportQueryFailure(route, "lender profile", lenderResult.error));
    if (blocksResult.error) failures.push(reportQueryFailure(route, "availability_blocks", blocksResult.error));
    if (bookingsResult.error) {
      recoveredFailures.push(reportQueryFailure(route, "bookings (RLS-scoped attempt)", bookingsResult.error));
    }
    if (failures.length > 0) return failureResponse("Could not load listing details.", [...failures, ...recoveredFailures]);

    const area = areaResult.data;
    const category = categoryResult.data;
    const lender = lenderResult.data;
    if (!area) recoveredFailures.push(reportQueryFailure(route, "area", { message: "No pickup area row found", details: null, hint: null, code: "PGRST116" }));
    if (!category) recoveredFailures.push(reportQueryFailure(route, "category", { message: "No category row found", details: null, hint: null, code: "PGRST116" }));
    if (!lender) recoveredFailures.push(reportQueryFailure(route, "lender profile", { message: "No public profile row found", details: null, hint: null, code: "PGRST116" }));

    const { data: allBookingRanges, error: adminBookingsError } = await supabaseAdmin
      .from("bookings")
      .select("start_date, end_date")
      .eq("item_id", id)
      .in("status", ["requested", "confirmed", "handed_over"]);
    if (adminBookingsError) {
      failures.push(reportQueryFailure(route, "bookings (service-role date-range fallback)", adminBookingsError));
      return failureResponse("Could not load listing availability.", failures);
    }

    const { owner_id: _ownerId, ...publicItem } = item;
    return NextResponse.json({
      item: {
        ...publicItem,
        lender_name: lender?.name || "Sahakarya member",
        lender_avatar_url: lender?.avatar_url ?? null,
        lender_sharescore: lender ? Number(lender.sharescore) : null,
        lender_eligible_loans: lender?.eligible_loans ?? null,
        area_name: area?.name ?? "Area unavailable",
        area_city: area?.city ?? "",
        area_pincode: area?.pincode ?? null,
        category_name: category?.name ?? "Category unavailable",
        photos: photosResult.data ?? [],
        blocked_dates: [...(blocksResult.data ?? []), ...(allBookingRanges ?? [])],
      },
      ...(process.env.NODE_ENV !== "production" && recoveredFailures.length > 0 ? { debug: recoveredFailures } : {}),
    });
  } catch (error) {
    return reportUnexpectedFailure(route, "Could not load this listing.", error);
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "Invalid listing update." }, { status: 400 });
    }
    if (!isValidUpdate(body)) return NextResponse.json({ error: "One or more listing fields are invalid." }, { status: 400 });

    const ownership = await getOwnerItem(id);
    if ("response" in ownership) return ownership.response;

    const update: ItemUpdate = { ...body };
    if (typeof update.title === "string") update.title = update.title.trim();
    const { error } = await ownership.client.from("items").update(update).eq("id", id).eq("owner_id", ownership.ownerId);
    if (error) {
      const failure = reportQueryFailure("api/items/[id]", "item update", error);
      return failureResponse(error.message, [failure], 400);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return reportUnexpectedFailure("api/items/[id]", "Could not update this listing.", error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const ownership = await getOwnerItem(id);
    if ("response" in ownership) return ownership.response;
    const { error } = await ownership.client.from("items")
      .update({ status: "deleted" }).eq("id", id).eq("owner_id", ownership.ownerId);
    if (error) {
      const failure = reportQueryFailure("api/items/[id]", "item delete", error);
      return failureResponse(error.message, [failure], 400);
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    return reportUnexpectedFailure("api/items/[id]", "Could not delete this listing.", error);
  }
}
