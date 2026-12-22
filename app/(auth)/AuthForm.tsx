"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@/lib/supabase/client";
import type { Database } from "@/lib/types";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";

type Area = Database["public"]["Tables"]["areas"]["Row"];

export function AuthForm({ mode }: { mode: "login" | "signup" }) {
  const isSignup = mode === "signup";
  const router = useRouter();
  const [areas, setAreas] = useState<Area[]>([]);
  const [areasLoading, setAreasLoading] = useState(isSignup);
  const [areasError, setAreasError] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!isSignup) return;
    let active = true;

    async function loadAreas() {
      try {
        const { data, error: queryError } = await createBrowserClient()
          .from("areas")
          .select("id, name, city, pincode, lat, lng")
          .order("name");
        if (queryError) throw queryError;
        if (active) setAreas(data ?? []);
      } catch (loadError) {
        if (active) setAreasError(loadError instanceof Error ? loadError.message : "Could not load areas.");
      } finally {
        if (active) setAreasLoading(false);
      }
    }

    void loadAreas();
    return () => { active = false; };
  }, [isSignup]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    setBusy(true);

    const formData = new FormData(event.currentTarget);
    const email = String(formData.get("email") ?? "").trim();
    const password = String(formData.get("password") ?? "");

    try {
      const supabase = createBrowserClient();
      if (isSignup) {
        const name = String(formData.get("name") ?? "").trim();
        const areaId = String(formData.get("area_id") ?? "");
        const { data, error: authError } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { name, area_id: areaId } },
        });
        if (authError) throw authError;
        if (data.session) {
          router.replace("/profile");
          router.refresh();
        } else {
          setMessage("Account created. Check your email to confirm your address, then log in.");
        }
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email, password });
        if (authError) throw authError;
        const requestedPath = new URLSearchParams(window.location.search).get("next");
        const destination = requestedPath?.startsWith("/") && !requestedPath.startsWith("//")
          ? requestedPath
          : "/profile";
        router.replace(destination);
        router.refresh();
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Authentication failed. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mx-auto max-w-md">
      <h1 className="mb-2 text-2xl font-bold">{isSignup ? "Create your account" : "Welcome back"}</h1>
      <p className="mb-5 text-sm text-slate-600">
        {isSignup ? "Join your neighbourhood sharing community." : "Log in to manage your items and bookings."}
      </p>
      <Card>
        <form className="space-y-4" onSubmit={submit}>
          {isSignup && (
            <>
              <label className="block space-y-1 text-sm font-medium">
                <span>Name</span>
                <Input autoComplete="name" name="name" required />
              </label>
              <label className="block space-y-1 text-sm font-medium">
                <span>Area</span>
                {areasLoading ? <Spinner label="Loading areas" /> : areasError ? (
                  <p className="text-sm text-red-700" role="alert">{areasError}</p>
                ) : areas.length === 0 ? (
                  <p className="text-sm text-amber-800">No areas are available yet. Ask an admin to run the seed SQL.</p>
                ) : (
                  <select
                    className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3"
                    name="area_id"
                    required
                  >
                    <option value="">Choose your area</option>
                    {areas.map((area) => (
                      <option key={area.id} value={area.id}>{area.name}, {area.city}</option>
                    ))}
                  </select>
                )}
              </label>
            </>
          )}
          <label className="block space-y-1 text-sm font-medium">
            <span>Email</span>
            <Input autoComplete="email" name="email" required type="email" />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>Password</span>
            <Input
              autoComplete={isSignup ? "new-password" : "current-password"}
              minLength={8}
              name="password"
              required
              type="password"
            />
          </label>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          {message && <p className="text-sm text-emerald-800" role="status">{message}</p>}
          <Button className="w-full" disabled={busy || (isSignup && (areasLoading || areasError !== "" || areas.length === 0))} type="submit">
            {busy ? "Please wait..." : isSignup ? "Sign up" : "Log in"}
          </Button>
        </form>
      </Card>
      <p className="mt-4 text-center text-sm text-slate-600">
        {isSignup ? "Already registered? " : "New to Sahakarya? "}
        <Link className="font-semibold text-emerald-800 underline" href={isSignup ? "/login" : "/signup"}>
          {isSignup ? "Log in" : "Create an account"}
        </Link>
      </p>
    </section>
  );
}
