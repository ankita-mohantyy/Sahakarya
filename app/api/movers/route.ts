import { NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { supabaseAdmin } from "@/lib/supabase/admin";

type Method = "GET" | "PATCH";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const areaId = params.get("areaId")?.trim() || undefined;
    const arrivalDate = params.get("arrivalDate")?.trim() || undefined;
    const supabase = await createServerClient();
    const { data: authData } = await supabase.auth.getUser();

    let itemsQuery = supabaseAdmin
      .from("items")
      .select("id, title, category_id, price_per_day_paise, pickup_area_id, move_out_listing, available_from")
      .eq("status", "active");
    if (areaId) itemsQuery = itemsQuery.eq("pickup_area_id", areaId);
    if (arrivalDate) itemsQuery = itemsQuery.or(`available_from.is.null,available_from.lte.${arrivalDate}`);

    const [itemsResult, categoriesResult, areasResult] = await Promise.all([
      itemsQuery.order("move_out_listing", { ascending: false }).limit(100),
      supabaseAdmin.from("categories").select("id, name"),
      supabaseAdmin.from("areas").select("id, name"),
    ]);
    if (itemsResult.error) throw new Error(itemsResult.error.message);
    if (categoriesResult.error) throw new Error(categoriesResult.error.message);
    if (areasResult.error) throw new Error(areasResult.error.message);

    const itemIds = (itemsResult.data ?? []).map((item) => item.id);
    const photoResult = itemIds.length
      ? await supabaseAdmin.from("item_photos").select("item_id, url").in("item_id", itemIds).order("created_at")
      : { data: [], error: null };
    if (photoResult.error) throw new Error(photoResult.error.message);
    const photosByItem = new Map<string, string>();
    for (const photo of photoResult.data ?? []) {
      if (!photosByItem.has(photo.item_id)) photosByItem.set(photo.item_id, photo.url);
    }

    const categories = new Map((categoriesResult.data ?? []).map((category) => [category.id, category.name]));
    const areas = new Map((areasResult.data ?? []).map((area) => [area.id, area.name]));
    let existingItems: unknown[] = [];
    if (authData.user) {
      const { data, error } = await supabase
        .from("items")
        .select("id, title, category_id, price_per_day_paise, pickup_area_id, move_out_listing, available_from")
        .eq("owner_id", authData.user.id)
        .neq("status", "deleted")
        .order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      existingItems = data ?? [];
    }

    return NextResponse.json({
      items: (itemsResult.data ?? []).map((item) => ({
        id: item.id,
        title: item.title,
        categoryName: categories.get(item.category_id) ?? "Category unavailable",
        areaName: areas.get(item.pickup_area_id) ?? "Area unavailable",
        pricePerDayPaise: item.price_per_day_paise,
        moveOutListing: item.move_out_listing,
        availableFrom: item.available_from,
        photoUrl: photosByItem.get(item.id) ?? null,
      })),
      existingItems: existingItems.map((item) => {
        const row = item as { id: string; title: string; category_id: string; move_out_listing: boolean; available_from: string | null };
        return {
          id: row.id,
          title: row.title,
          categoryName: categories.get(row.category_id) ?? "Category unavailable",
          moveOutListing: row.move_out_listing,
          availableFrom: row.available_from,
        };
      }),
    });
  } catch (error) {
    console.error("[api/movers] GET failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not load move listings." }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  try {
    const body = await request.json() as { itemId?: string; availableFrom?: string };
    if (!body.itemId || !body.availableFrom || !/^\d{4}-\d{2}-\d{2}$/.test(body.availableFrom)) {
      return NextResponse.json({ error: "Choose a valid item and move-out date." }, { status: 400 });
    }
    const supabase = await createServerClient();
    const { data: authData, error: authError } = await supabase.auth.getUser();
    if (authError || !authData.user) {
      return NextResponse.json({ error: "Sign in to update your listings." }, { status: 401 });
    }
    const { error } = await supabase
      .from("items")
      .update({ move_out_listing: true, available_from: body.availableFrom })
      .eq("id", body.itemId)
      .eq("owner_id", authData.user.id);
    if (error) throw new Error(error.message);
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("[api/movers] PATCH failed", error);
    return NextResponse.json({ error: error instanceof Error ? error.message : "Could not update the listing." }, { status: 500 });
  }
}
