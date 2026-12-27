import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { canBorrow, canLend, getUserRole, isAdmin } from "@/lib/roles";
import type { Database, UserRole } from "@/lib/types";

const protectedPrefixes = ["/items/new", "/bookings", "/profile", "/admin", "/movers", "/impact", "/dashboard"];

export async function middleware(request: NextRequest) {
  const pathname = request.nextUrl.pathname;
  const isEditListing = /^\/items\/[^/]+\/edit(?:\/|$)/.test(pathname);
  const isProtected = isEditListing || protectedPrefixes.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
  if (!isProtected) return NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY");
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient<Database>(url, anonKey, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(cookiesToSet) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
      },
    },
  });

  const { data: { user }, error: authError } = await supabase.auth.getUser();
  if (authError) console.error("Could not validate Supabase session in middleware:", authError.message);
  if (!user) {
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.search = "";
    loginUrl.searchParams.set("next", `${pathname}${request.nextUrl.search}`);
    const redirect = NextResponse.redirect(loginUrl);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  }

  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    try {
      if (await isAdmin(user, supabase)) return response;
    } catch (error) {
      console.error("Could not verify admin profile:", error);
      return NextResponse.json({ error: "Could not verify admin access." }, { status: 500 });
    }
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      const redirect = NextResponse.redirect(new URL("/?roleNotice=admin", request.url));
      for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
      return redirect;
    }
  }

  const needsLender = pathname === "/items/new" || isEditListing;
  const needsBorrower = pathname === "/bookings/new";
  if (needsLender || needsBorrower) {
    let role: UserRole | null;
    try {
      role = await getUserRole(user.id, supabase);
    } catch (error) {
      console.error("Could not verify user role in middleware:", error);
      return NextResponse.json({ error: "Could not verify your account role." }, { status: 500 });
    }
    const allowed = needsLender ? canLend(role) : canBorrow(role);
    if (!allowed) {
      const destination = role === null
        ? "/profile?roleNotice=role"
        : needsLender
          ? "/search?roleNotice=lend"
          : "/dashboard?roleNotice=borrow";
      const redirect = NextResponse.redirect(new URL(destination, request.url));
      for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
      return redirect;
    }
  }

  return response;
}

export const config = {
  matcher: ["/items/new/:path*", "/items/:id/edit/:path*", "/bookings/:path*", "/profile/:path*", "/admin/:path*", "/movers/:path*", "/impact/:path*", "/dashboard/:path*"],
};
