import "server-only";
import { unstable_cache } from "next/cache";
import type { MapLocation, MapPin, MapSuggestion } from "./map";
import { locationRowSchema, pinRowSchema, suggestionRowSchema } from "./map-schemas";
import { getCurrentProfile } from "./profiles";
import { createServerSupabase, getAnonServerSupabase } from "./supabase-server";

export const MAP_LOCATIONS_TAG = "map-locations";

/** Staff-added places, shared by every visitor for five minutes (staff edits refresh it at once). */
const cachedLocationRows = unstable_cache(
  async () => {
    const { data, error } = await getAnonServerSupabase()
      .from("map_locations")
      .select("id, category, title, description, x, y")
      .order("created_at")
      .limit(5000);
    // Thrown, so a failure is not kept in the cache.
    if (error) throw error;
    return data ?? [];
  },
  ["map-locations"],
  { revalidate: 300, tags: [MAP_LOCATIONS_TAG] },
);

/** Places added by staff (empty if the map tables are not set up yet). */
export async function getStaffLocations(): Promise<MapLocation[]> {
  // Browser tests with Supabase unreachable: the official places only.
  if (process.env.VCF_UI_PREVIEW === "1") return [];
  let rows: unknown[];
  try {
    rows = await cachedLocationRows();
  } catch {
    return [];
  }
  return rows.flatMap((row) => {
    const parsed = locationRowSchema.safeParse(row);
    if (!parsed.success) return [];
    const { id, description, ...rest } = parsed.data;
    return [{ ...rest, key: id, description: description ?? "", official: false }];
  });
}

export type MapViewer = { id: string; handle: string; staff: boolean; found: string[]; pins: MapPin[]; suggestions: MapSuggestion[] };

/**
 * The signed-in member's found places, pins and waiting suggestions (null
 * when signed out). Staff get every waiting suggestion, with who sent it;
 * the database only shows members their own.
 */
export async function getMapViewer(): Promise<MapViewer | null> {
  const profile = await getCurrentProfile();
  if (!profile) return null;
  const staff = profile.role !== "member";
  const supabase = await createServerSupabase();
  const [found, pins, waiting] = await Promise.all([
    supabase.from("map_found").select("location_key").eq("user_id", profile.id).limit(10000),
    supabase.from("map_pins").select("id, title, note, x, y").eq("user_id", profile.id).order("created_at").limit(500),
    supabase.from("map_suggestions").select("id, user_id, category, title, description, x, y").eq("status", "pending").order("created_at").limit(500),
  ]);
  const suggestionRows = (waiting.data ?? []).flatMap((row) => {
    const parsed = suggestionRowSchema.safeParse(row);
    return parsed.success ? [parsed.data] : [];
  });
  // Staff see who suggested each place.
  const handles = new Map<string, string>();
  const others = [...new Set(suggestionRows.map((row) => row.user_id).filter((id) => id !== profile.id))];
  if (staff && others.length > 0) {
    const { data } = await supabase.from("profiles").select("id, handle").in("id", others);
    for (const row of (data ?? []) as { id: string; handle: string }[]) handles.set(row.id, row.handle);
  }
  return {
    id: profile.id,
    handle: profile.handle,
    staff,
    found: (found.data ?? []).flatMap((row: { location_key?: unknown }) => (typeof row.location_key === "string" ? [row.location_key] : [])),
    pins: (pins.data ?? []).flatMap((row) => {
      const parsed = pinRowSchema.safeParse(row);
      return parsed.success ? [{ ...parsed.data, note: parsed.data.note ?? "" }] : [];
    }),
    suggestions: suggestionRows.map(({ user_id, description, ...rest }) => ({
      ...rest,
      description: description ?? "",
      mine: user_id === profile.id,
      by: user_id === profile.id ? profile.handle : (handles.get(user_id) ?? null),
    })),
  };
}
