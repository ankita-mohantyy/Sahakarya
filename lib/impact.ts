import { supabaseAdmin } from "@/lib/supabase/admin";
import { formatRs } from "@/lib/money";

export type ImpactFilters = {
  areaId?: string;
  categoryId?: string;
  from?: string;
  to?: string;
  userId?: string;
};

export type CategoryImpact = {
  categoryId: string;
  categoryName: string;
  completedTransactions: number;
  purchasesAvoided: number;
  savingsPaise: number;
  co2eKg: number;
};

export type ImpactAssumption = {
  categoryId: string;
  categoryName: string;
  avgReplacementPricePaise: number;
  co2eKgPerItem: number;
  note: string;
};

export type ImpactSummary = {
  sharedTransactions: number;
  repeatUse: number;
  potentialPurchasesAvoided: number;
  estimatedSavingsPaise: number;
  estimatedCo2eKg: number;
  byCategory: CategoryImpact[];
  assumptions: ImpactAssumption[];
};

type BookingRow = {
  id: string;
  item_id: string;
  borrower_id: string;
  lender_id: string;
  status: string;
  start_date: string;
  end_date: string;
  items: { category_id: string } | null;
};

export async function getImpactSummary(filters: ImpactFilters = {}): Promise<ImpactSummary> {
  let bookingQuery = supabaseAdmin
    .from("bookings")
    .select("id, item_id, borrower_id, lender_id, status, start_date, end_date, items(category_id)")
    .eq("status", "completed");

  if (filters.userId) bookingQuery = bookingQuery.eq("borrower_id", filters.userId);
  if (filters.from) bookingQuery = bookingQuery.gte("start_date", filters.from);
  if (filters.to) bookingQuery = bookingQuery.lte("end_date", filters.to);

  const [bookingResult, categoryResult, assumptionResult, responseResult, itemAreaResult] =
    await Promise.all([
      bookingQuery,
      supabaseAdmin.from("categories").select("id, name"),
      supabaseAdmin.from("category_assumptions").select("category_id, avg_replacement_price_paise, co2e_kg_per_item, note"),
      supabaseAdmin.from("impact_responses").select("booking_id, would_have_bought"),
      filters.areaId
        ? supabaseAdmin.from("items").select("id, pickup_area_id").eq("pickup_area_id", filters.areaId)
        : supabaseAdmin.from("items").select("id, pickup_area_id"),
    ]);

  if (bookingResult.error) throw new Error(`Could not load completed bookings: ${bookingResult.error.message}`);
  if (categoryResult.error) throw new Error(`Could not load categories: ${categoryResult.error.message}`);
  if (assumptionResult.error) throw new Error(`Could not load impact assumptions: ${assumptionResult.error.message}`);
  if (responseResult.error) throw new Error(`Could not load impact responses: ${responseResult.error.message}`);
  if (itemAreaResult.error) throw new Error(`Could not load item areas: ${itemAreaResult.error.message}`);

  const itemIdsInArea = new Set((itemAreaResult.data ?? []).map((item) => item.id));
  let bookings = ((bookingResult.data ?? []) as unknown as BookingRow[]);
  if (filters.areaId) bookings = bookings.filter((booking) => itemIdsInArea.has(booking.item_id));

  const categoryById = new Map((categoryResult.data ?? []).map((category) => [category.id, category]));
  const assumptionsByCategory = new Map((assumptionResult.data ?? []).map((assumption) => [
    assumption.category_id,
    assumption,
  ]));
  const responsesByBooking = new Map(
    (responseResult.data ?? []).map((response) => [response.booking_id, response.would_have_bought]),
  );

  if (filters.categoryId) {
    bookings = bookings.filter((booking) => booking.items?.category_id === filters.categoryId);
  }

  const byCategoryMap = new Map<string, CategoryImpact>();
  const loansByItem = new Map<string, number>();
  let purchasesAvoided = 0;
  let savingsPaise = 0;
  let co2eKg = 0;

  for (const booking of bookings) {
    const categoryId = booking.items?.category_id;
    if (!categoryId) continue;
    const category = categoryById.get(categoryId);
    const assumption = assumptionsByCategory.get(categoryId);
    if (!category) continue;
    const entry = byCategoryMap.get(categoryId) ?? {
      categoryId,
      categoryName: category.name,
      completedTransactions: 0,
      purchasesAvoided: 0,
      savingsPaise: 0,
      co2eKg: 0,
    };
    entry.completedTransactions += 1;
    loansByItem.set(booking.item_id, (loansByItem.get(booking.item_id) ?? 0) + 1);

    if (responsesByBooking.get(booking.id) === "yes" && assumption) {
      purchasesAvoided += 1;
      savingsPaise += assumption.avg_replacement_price_paise;
      co2eKg += Number(assumption.co2e_kg_per_item);
      entry.purchasesAvoided += 1;
      entry.savingsPaise += assumption.avg_replacement_price_paise;
      entry.co2eKg += Number(assumption.co2e_kg_per_item);
    }
    byCategoryMap.set(categoryId, entry);
  }

  const assumptions: ImpactAssumption[] = (assumptionResult.data ?? [])
    .map((assumption) => ({
      categoryId: assumption.category_id,
      categoryName: categoryById.get(assumption.category_id)?.name ?? "Unknown category",
      avgReplacementPricePaise: assumption.avg_replacement_price_paise,
      co2eKgPerItem: Number(assumption.co2e_kg_per_item),
      note: assumption.note,
    }))
    .sort((a, b) => a.categoryName.localeCompare(b.categoryName));

  return {
    sharedTransactions: bookings.length,
    repeatUse: [...loansByItem.values()].filter((count) => count > 1).length,
    potentialPurchasesAvoided: purchasesAvoided,
    estimatedSavingsPaise: savingsPaise,
    estimatedCo2eKg: Math.round(co2eKg * 1000) / 1000,
    byCategory: [...byCategoryMap.values()].sort((a, b) => a.categoryName.localeCompare(b.categoryName)),
    assumptions,
  };
}

export function formatImpactSavings(paise: number): string {
  return formatRs(paise);
}
