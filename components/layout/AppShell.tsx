"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { createBrowserClient } from "@/lib/supabase/client";
import { canBorrow, canLend, getUserRole, isAdmin as checkIsAdmin } from "@/lib/roles";
import type { UserRole } from "@/lib/types";

type NavigationItem = { label: string; href: string; icon: string };

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [authChecked, setAuthChecked] = useState(false);
  const [authError, setAuthError] = useState("");
  const [signingOut, setSigningOut] = useState(false);
  const [roleNotice, setRoleNotice] = useState("");

  const desktopLinks: NavigationItem[] = [];
  if (canLend(role)) desktopLinks.push({ label: "Dashboard", href: "/dashboard", icon: "dashboard" });
  if (canBorrow(role)) desktopLinks.push({ label: "Search", href: "/search", icon: "search" });
  if (canLend(role)) desktopLinks.push({ label: "Add item", href: "/items/new", icon: "plus" });
  if (role) desktopLinks.push({ label: "My bookings", href: "/bookings", icon: "receipt" });

  const phoneLinks: NavigationItem[] = user
    ? [...desktopLinks]
    : [
        { label: "Home", href: "/", icon: "home" },
        { label: "Search", href: "/search", icon: "search" },
      ];
  if (user) phoneLinks.push({ label: "Profile", href: "/profile", icon: "person" });
  if (isAdmin) {
    desktopLinks.push({ label: "Admin", href: "/admin/claims", icon: "shield" });
  }

  useEffect(() => {
    let active = true;
    let accountRequest = 0;
    let client: ReturnType<typeof createBrowserClient>;
    try {
      client = createBrowserClient();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Could not check your sign-in status.");
      setAuthChecked(true);
      return () => { active = false; };
    }

    async function updateAccount(nextUser: User | null) {
      const requestId = ++accountRequest;
      if (!active || requestId !== accountRequest) return;
      setUser(nextUser);
      if (!nextUser) {
        if (active && requestId === accountRequest) {
          setRole(null);
          setIsAdmin(false);
          setAuthError("");
        }
        return;
      }
      try {
        const [nextRole, admin] = await Promise.all([
          getUserRole(nextUser.id, client),
          checkIsAdmin(nextUser, client),
        ]);
        if (!active || requestId !== accountRequest) return;
        setRole(nextRole);
        setIsAdmin(admin);
        setAuthError("");
      } catch (error) {
        if (active && requestId === accountRequest) {
          setAuthError(error instanceof Error ? error.message : "Could not load your account permissions.");
          setRole(null);
          setIsAdmin(false);
        }
      }
    }

    async function loadUser() {
      try {
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        if (!active) return;
        await updateAccount(data.session?.user ?? null);
      } catch (error) {
        if (active) setAuthError(error instanceof Error ? error.message : "Could not check your sign-in status.");
      } finally {
        if (active) setAuthChecked(true);
      }
    }

    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      void updateAccount(session?.user ?? null).finally(() => setAuthChecked(true));
    });
    const refreshAccount = () => {
      void client.auth.getUser().then(({ data, error }) => {
        if (error) throw error;
        return updateAccount(data.user ?? null);
      }).catch((error: unknown) => {
        if (active) setAuthError(error instanceof Error ? error.message : "Could not refresh account permissions.");
      });
    };
    window.addEventListener("sahakarya:account-updated", refreshAccount);
    void loadUser();
    return () => {
      active = false;
      window.removeEventListener("sahakarya:account-updated", refreshAccount);
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const notice = new URLSearchParams(window.location.search).get("roleNotice");
    const notices: Record<string, string> = {
      lend: "Switch to lending in your profile to list items.",
      borrow: "Switch to borrowing in your profile to book items.",
      admin: "Admin access is required to review claims.",
      role: "Choose a borrower, lender or both role in your profile to continue.",
    };
    setRoleNotice(notice ? notices[notice] ?? "" : "");
  }, [pathname]);

  async function signOut() {
    setSigningOut(true);
    setAuthError("");
    try {
      const { error } = await createBrowserClient().auth.signOut();
      if (error) throw error;
      setUser(null);
      setRole(null);
      setIsAdmin(false);
      router.replace("/login");
      router.refresh();
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : "Could not log out. Try again.");
      setSigningOut(false);
    }
  }

  function isActive(href: string) {
    return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
  }

  return (
    <div className="min-h-screen bg-limewash text-indigo">
      <header className="border-b border-white/15 bg-indigo text-paper">
        <div className="mx-auto flex min-h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
          <Link className="shrink-0 font-heading text-xl font-bold tracking-tight" href="/">Sahakarya</Link>
          <nav aria-label="Main navigation" className="hidden min-w-0 flex-1 items-center justify-end gap-2 md:flex lg:gap-3">
            {desktopLinks.map((item) => (
              <NavLink active={isActive(item.href)} href={item.href} key={item.href}>{item.label}</NavLink>
            ))}
            <div className="ml-1 flex shrink-0 items-center gap-3 border-l border-white/20 pl-4">
              {user ? (
                <>
                  <NavLink active={isActive("/profile")} href="/profile">Profile</NavLink>
                  <button className="min-h-11 px-2 text-xs font-medium text-paper/80 underline-offset-4 hover:text-white hover:underline disabled:opacity-60" disabled={signingOut} onClick={() => void signOut()} type="button">
                    {signingOut ? "Logging out…" : "Log out"}
                  </button>
                </>
              ) : authChecked ? (
                <>
                  <Link className="min-h-11 content-center text-xs font-medium underline-offset-4 hover:text-turmeric hover:underline lg:text-sm" href="/login">Log in</Link>
                  <Link className="min-h-11 content-center text-xs font-semibold text-turmeric underline-offset-4 hover:underline lg:text-sm" href="/signup">Sign up</Link>
                </>
              ) : null}
            </div>
          </nav>
          <div className="flex items-center gap-3 md:hidden">
            {isAdmin && <Link className="min-h-11 content-center text-xs font-semibold text-turmeric underline-offset-4 hover:underline" href="/admin/claims">Admin</Link>}
            {user ? (
              <button className="min-h-11 px-1 text-xs font-semibold text-paper underline-offset-4 hover:underline disabled:opacity-60" disabled={signingOut} onClick={() => void signOut()} type="button">
                {signingOut ? "Logging out…" : "Log out"}
              </button>
            ) : authChecked ? (
              <>
                <Link className="min-h-11 content-center text-xs font-semibold text-paper" href="/login">Log in</Link>
                <Link className="min-h-11 content-center text-xs font-semibold text-turmeric" href="/signup">Sign up</Link>
              </>
            ) : null}
          </div>
        </div>
        {authError && <p className="border-t border-white/15 px-4 py-2 text-xs text-paper" role="alert">{authError}</p>}
      </header>
      {roleNotice && <p className="mx-auto max-w-7xl border-b border-turmeric bg-amber-50 px-4 py-3 text-sm text-amber-950 sm:px-6" role="status">{roleNotice}</p>}
      <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-6 sm:px-6 md:pb-10 md:pt-8">{children}</main>
      <nav aria-label="Phone navigation" className="fixed inset-x-0 bottom-0 z-40 border-t border-indigo/15 bg-paper pb-[env(safe-area-inset-bottom)] md:hidden">
        <div className="mx-auto flex min-h-16 max-w-xl">
          {phoneLinks.map((item) => (
            <Link
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-1 border-t-2 px-1 text-[11px] font-semibold ${isActive(item.href) ? "border-turmeric text-indigo" : "border-transparent text-ink-soft"}`}
              href={item.href}
              key={item.href}
            >
              <NavIcon name={item.icon} />
              <span>{item.label}</span>
            </Link>
          ))}
        </div>
      </nav>
    </div>
  );
}

function NavLink({ active, href, children }: { active: boolean; href: string; children: ReactNode }) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      className={`relative flex min-h-14 items-center text-xs font-medium after:absolute after:inset-x-0 after:bottom-0 after:h-0.5 after:content-[''] lg:text-sm ${active ? "text-white after:bg-turmeric" : "text-paper/80 after:bg-transparent hover:text-white"}`}
      href={href}
    >
      {children}
    </Link>
  );
}

function NavIcon({ name }: { name: string }) {
  const paths: Record<string, ReactNode> = {
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v11h14V9M9 20v-6h6v6" /></>,
    search: <><circle cx="10.8" cy="10.8" r="6.8" /><path d="m16 16 5 5" /></>,
    plus: <><path d="M12 5v14M5 12h14" /></>,
    receipt: <><path d="M5 3h14v18l-3-2-4 2-4-2-3 2z" /><path d="M8 8h8M8 12h8" /></>,
    person: <><circle cx="12" cy="8" r="4" /><path d="M4 21c.7-4 3.4-6 8-6s7.3 2 8 6" /></>,
    dashboard: <><rect x="3" y="3" width="8" height="8" rx="1" /><rect x="13" y="3" width="8" height="5" rx="1" /><rect x="13" y="10" width="8" height="11" rx="1" /><rect x="3" y="13" width="8" height="8" rx="1" /></>,
    shield: <><path d="M12 3 20 6v5c0 5-3 8-8 10-5-2-8-5-8-10V6z" /><path d="m9 12 2 2 4-4" /></>,
  };
  return <svg aria-hidden="true" className="h-5 w-5" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.7" viewBox="0 0 24 24">{paths[name]}</svg>;
}
