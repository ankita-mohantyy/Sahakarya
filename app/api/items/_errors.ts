import { NextResponse } from "next/server";

type SupabaseErrorLike = {
  message?: string;
  details?: string | null;
  hint?: string | null;
  code?: string | null;
};

export type QueryFailure = {
  query: string;
  error: unknown;
};

function errorFields(error: unknown) {
  const fields = (typeof error === "object" && error !== null ? error : {}) as SupabaseErrorLike;
  return {
    message: fields.message ?? "Unknown Supabase error",
    details: fields.details ?? null,
    hint: fields.hint ?? null,
    code: fields.code ?? null,
    object: error,
  };
}

export function reportQueryFailure(route: string, query: string, error: unknown): QueryFailure {
  const details = errorFields(error);
  console.error(`[${route}] ${query} query failed`, details);
  return { query, error: details };
}

export function failureResponse(message: string, failures: QueryFailure[], status = 500) {
  return NextResponse.json({
    error: message,
    ...(process.env.NODE_ENV !== "production" ? { debug: failures } : {}),
  }, { status });
}

export function reportUnexpectedFailure(route: string, operation: string, error: unknown) {
  console.error(`[${route}] ${operation} failed`, error);
  return failureResponse(operation, [{
    query: operation,
    error: errorFields(error),
  }]);
}
