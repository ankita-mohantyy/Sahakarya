import { NextResponse } from "next/server";

type SupabaseError = {
  message?: string;
  details?: string | null;
  hint?: string | null;
  code?: string | null;
};

export function reportBookingQueryFailure(route: string, query: string, error: unknown) {
  const fields = (typeof error === "object" && error !== null ? error : {}) as SupabaseError;
  const diagnostic = {
    message: fields.message ?? "Unknown Supabase error",
    details: fields.details ?? null,
    hint: fields.hint ?? null,
    code: fields.code ?? null,
  };
  console.error(`[${route}] ${query} query failed`, { ...diagnostic, error });
  return { query, ...diagnostic };
}

export function bookingErrorResponse(
  route: string,
  message: string,
  status = 500,
  diagnostics: unknown[] = [],
) {
  console.error(`[${route}] ${message}`, diagnostics);
  return NextResponse.json({
    error: message,
    ...(process.env.NODE_ENV !== "production" && diagnostics.length ? { debug: diagnostics } : {}),
  }, { status });
}

export function unexpectedBookingError(route: string, message: string, error: unknown) {
  const diagnostic = error instanceof Error ? {
    name: error.name,
    message: error.message,
    stack: error.stack,
  } : { value: error };
  console.error(`[${route}] unexpected failure`, error);
  return NextResponse.json({
    error: message,
    ...(process.env.NODE_ENV !== "production" ? { debug: diagnostic } : {}),
  }, { status: 500 });
}
