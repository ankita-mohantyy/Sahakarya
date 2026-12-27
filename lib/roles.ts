import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, UserRole } from "@/lib/types";

type RoleReader = Pick<SupabaseClient<Database>, "from">;
type AdminUser = { id: string } | null;

export function isUserRole(value: unknown): value is UserRole {
  return value === "borrower" || value === "lender" || value === "both";
}

export async function getUserRole(userId: string, client: RoleReader): Promise<UserRole | null> {
  const { data, error } = await client.from("users").select("role").eq("id", userId).maybeSingle();
  if (error) throw new Error(`Could not load user role: ${error.message}`);
  return isUserRole(data?.role) ? data.role : null;
}

export function canLend(role: UserRole | null | undefined): boolean {
  return role === "lender" || role === "both";
}

export function canBorrow(role: UserRole | null | undefined): boolean {
  return role === "borrower" || role === "both";
}

export async function isAdmin(user: AdminUser, client: RoleReader): Promise<boolean> {
  if (!user) return false;
  const { data, error } = await client.from("users")
    .select("is_admin, is_suspended")
    .eq("id", user.id)
    .maybeSingle();
  if (error) throw new Error(`Could not verify admin access: ${error.message}`);
  return data?.is_admin === true && data.is_suspended === false;
}
