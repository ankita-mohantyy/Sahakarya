import { NextResponse } from "next/server";
import { getImpactSummary } from "@/lib/impact";
import { createServerClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams;
    const supabase = await createServerClient();
    const { data: authData } = await supabase.auth.getUser();
    const requestedUser = params.get("user") === "me";
    const userId = requestedUser ? authData.user?.id : params.get("userId")?.trim() || undefined;
    const summary = await getImpactSummary({
      areaId: params.get("areaId")?.trim() || undefined,
      categoryId: params.get("categoryId")?.trim() || undefined,
      from: params.get("from")?.trim() || undefined,
      to: params.get("to")?.trim() || undefined,
      userId,
    });
    return NextResponse.json(summary);
  } catch (error) {
    console.error("[api/impact] Could not load impact", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not load impact." },
      { status: 500 },
    );
  }
}
