"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Spinner } from "@/components/ui/Spinner";
import { createBrowserClient } from "@/lib/supabase/client";
import { canLend, isUserRole } from "@/lib/roles";
import type { Database } from "@/lib/types";

type Profile = Database["public"]["Tables"]["users"]["Row"];
type Area = Database["public"]["Tables"]["areas"]["Row"];
type Item = Pick<Database["public"]["Tables"]["items"]["Row"], "id" | "title" | "status">;
type Booking = Pick<Database["public"]["Tables"]["bookings"]["Row"], "id" | "status">;

export default function ProfilePage() {
  const router = useRouter();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [areaName, setAreaName] = useState("");
  const [areas, setAreas] = useState<Area[]>([]);
  const [items, setItems] = useState<Item[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState("");
  const [avatarFailed, setAvatarFailed] = useState(false);

  useEffect(() => {
    let active = true;

    async function loadProfile() {
      try {
        const supabase = createBrowserClient();
        const { data: authData, error: authError } = await supabase.auth.getUser();
        if (authError) throw authError;
        if (!authData.user) {
          router.replace(`/login?next=${encodeURIComponent("/profile")}`);
          return;
        }

        const userId = authData.user.id;
        const [profileResult, areasResult, itemsResult, bookingsResult] = await Promise.all([
          supabase.from("users").select("*").eq("id", userId).single(),
          supabase.from("areas").select("*").order("name"),
          supabase.from("items").select("id, title, status").eq("owner_id", userId).order("created_at", { ascending: false }),
          supabase.from("bookings").select("id, status").or(`borrower_id.eq.${userId},lender_id.eq.${userId}`).order("created_at", { ascending: false }),
        ]);
        if (profileResult.error) throw profileResult.error;
        if (areasResult.error) throw areasResult.error;
        if (itemsResult.error) throw itemsResult.error;
        if (bookingsResult.error) throw bookingsResult.error;

        if (!active) return;
        setProfile(profileResult.data);
        setAreas(areasResult.data ?? []);
        setItems(itemsResult.data ?? []);
        setBookings(bookingsResult.data ?? []);
        setAreaName(areasResult.data?.find((area) => area.id === profileResult.data.area_id)?.name ?? "");
      } catch (loadError) {
        if (active) setError(loadError instanceof Error ? loadError.message : "Could not load your profile.");
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadProfile();
    return () => { active = false; };
  }, [router]);

  async function saveProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile) return;
    setSaving(true);
    setError("");
    setSaveMessage("");

    const formData = new FormData(event.currentTarget);
    const name = String(formData.get("name") ?? "").trim();
    const avatarUrl = String(formData.get("avatar_url") ?? "").trim();
    const areaId = String(formData.get("area_id") ?? "");
    const roleValue = String(formData.get("role") ?? "");
    if (!isUserRole(roleValue)) {
      setError("Choose borrower, lender or both.");
      setSaving(false);
      return;
    }
    const { data, error: updateError } = await createBrowserClient()
      .from("users")
      .update({ name, avatar_url: avatarUrl || null, area_id: areaId || null, role: roleValue })
      .eq("id", profile.id)
      .select("*")
      .single();

    if (updateError) {
      setError(updateError.message);
    } else {
      setProfile(data);
      setAvatarFailed(false);
      setAreaName(areas.find((area) => area.id === data.area_id)?.name ?? "");
      setSaveMessage("Profile saved.");
      window.dispatchEvent(new Event("sahakarya:account-updated"));
    }
    setSaving(false);
  }

  if (loading) return <Spinner label="Loading profile" />;
  if (error && !profile) {
    return <p className="rounded-lg bg-red-50 p-4 text-red-800" role="alert">{error}</p>;
  }
  if (!profile) {
    return <p className="rounded-lg bg-amber-50 p-4 text-amber-900">Your profile could not be found.</p>;
  }

  const initials = profile.name.trim().split(/\s+/).map((part) => part[0]).slice(0, 2).join("").toUpperCase() || "?";
  const completedBookings = bookings.filter((booking) => booking.status === "completed").length;

  return (
    <div className="space-y-5">
      <h1 className="text-3xl font-bold sm:text-4xl">Your profile</h1>
      <Card>
        <div className="flex items-center gap-4">
          {profile.avatar_url && !avatarFailed ? (
            <img alt="" className="h-16 w-16 rounded-full object-cover" onError={() => setAvatarFailed(true)} src={profile.avatar_url} />
          ) : (
            <div aria-label={`${profile.name || "User"} avatar`} className="flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-xl font-bold text-emerald-900">
              {initials}
            </div>
          )}
          <div>
            <h2 className="text-xl font-semibold">{profile.name || "Sahakarya member"}</h2>
            <p className="text-sm text-slate-600">{areaName || "Area not set"}</p>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Badge>ShareScore {Number(profile.sharescore).toFixed(0)}</Badge>
          <Badge>{profile.eligible_loans} completed loans</Badge>
          {profile.is_admin && <Badge>Administrator</Badge>}
        </div>
      </Card>

      <Card>
        <h2 className="mb-4 text-lg font-semibold">Edit profile</h2>
        <form className="space-y-4" onSubmit={saveProfile}>
          <label className="block space-y-1 text-sm font-medium">
            <span>Name</span>
            <Input autoComplete="name" defaultValue={profile.name} name="name" required />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>Avatar URL</span>
            <Input defaultValue={profile.avatar_url ?? ""} name="avatar_url" type="url" />
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>Area</span>
            <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" defaultValue={profile.area_id ?? ""} name="area_id">
              <option value="">Choose an area</option>
              {areas.map((area) => <option key={area.id} value={area.id}>{area.name}, {area.city}</option>)}
            </select>
          </label>
          <label className="block space-y-1 text-sm font-medium">
            <span>How you use Sahakarya</span>
            <select className="min-h-11 w-full rounded-lg border border-slate-300 bg-white px-3" defaultValue={profile.role} name="role" required>
              <option value="borrower">Borrower</option>
              <option value="lender">Lender</option>
              <option value="both">Both</option>
            </select>
          </label>
          {error && <p className="text-sm text-red-700" role="alert">{error}</p>}
          {saveMessage && <p className="text-sm text-emerald-800" role="status">{saveMessage}</p>}
          <Button disabled={saving} type="submit">{saving ? "Saving..." : "Save profile"}</Button>
        </form>
      </Card>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Your items</h2>
            {canLend(profile.role) && <Link className="text-sm font-semibold text-emerald-800 underline" href="/items/new">Add item</Link>}
          </div>
          {items.length === 0 ? (
            <p className="text-sm text-slate-600">You have not listed any items yet.</p>
          ) : (
            <ul className="space-y-2">
              {items.map((item) => (
                <li key={item.id}>
                  <Link className="flex justify-between gap-3 rounded-lg bg-slate-50 p-3 text-sm hover:bg-slate-100" href={`/items/${item.id}`}>
                    <span>{item.title}</span><span className="text-slate-600">{item.status}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">Your bookings</h2>
            <Link className="text-sm font-semibold text-emerald-800 underline" href="/bookings">View all</Link>
          </div>
          {bookings.length === 0 ? (
            <p className="text-sm text-slate-600">You do not have any bookings yet.</p>
          ) : (
            <ul className="space-y-2">
              {bookings.map((booking) => (
                <li key={booking.id}>
                  <Link className="flex justify-between gap-3 rounded-lg bg-slate-50 p-3 text-sm hover:bg-slate-100" href={`/bookings/${booking.id}`}>
                    <span>Booking {booking.id.slice(0, 8)}</span><span className="text-slate-600">{booking.status}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      {completedBookings > profile.eligible_loans && (
        <p className="text-xs text-slate-500">
          Some completed bookings may not yet count as eligible loans until their photo records are verified.
        </p>
      )}
    </div>
  );
}
