"use server";

import { updateTag } from "next/cache";
import { z } from "zod";
import { locationInputSchema, locationKeySchema, MAX_PINS, pinInputSchema, type CategoryId, type MapLocation, type MapPin } from "@/lib/map";
import { MAP_LOCATIONS_TAG } from "@/lib/map-server";
import { getCurrentProfile, getCurrentUser } from "@/lib/profiles";
import { createServerSupabase } from "@/lib/supabase-server";

export type MapResult<T = undefined> = { ok: true; value: T } | { ok: false; error: string };

const SIGN_IN = "Sign in to save this to your account.";
const FAILED = "That did not save. Try again.";
const firstIssue = (error: z.ZodError) => error.issues[0]?.message ?? "Check the details and try again.";

/** Mark a place as found, or not found. */
export async function setFound(key: string, found: boolean): Promise<MapResult> {
  const parsed = z.object({ key: locationKeySchema, found: z.boolean() }).safeParse({ key, found });
  if (!parsed.success) return { ok: false, error: FAILED };
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: SIGN_IN };
  const supabase = await createServerSupabase();
  const { error } = parsed.data.found
    ? await supabase.from("map_found").upsert({ user_id: user.id, location_key: parsed.data.key }, { onConflict: "user_id,location_key", ignoreDuplicates: true })
    : await supabase.from("map_found").delete().eq("user_id", user.id).eq("location_key", parsed.data.key);
  return error ? { ok: false, error: FAILED } : { ok: true, value: undefined };
}

/** Add a pin of your own, or change one. */
export async function savePin(input: unknown): Promise<MapResult<MapPin>> {
  const parsed = pinInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: SIGN_IN };
  const { id, ...fields } = parsed.data;
  const supabase = await createServerSupabase();
  const query = id
    ? supabase.from("map_pins").update(fields).eq("id", id).eq("user_id", user.id)
    : supabase.from("map_pins").insert({ ...fields, user_id: user.id });
  const { data, error } = await query.select("id, title, note, x, y").maybeSingle();
  if (error?.code === "23514" && /200 pins/.test(error.message)) return { ok: false, error: `You can keep up to ${MAX_PINS} pins.` };
  if (error || !data) return { ok: false, error: FAILED };
  return { ok: true, value: { id: data.id, title: data.title, note: data.note ?? "", x: data.x, y: data.y } };
}

export async function deletePin(id: string): Promise<MapResult> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { ok: false, error: FAILED };
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: SIGN_IN };
  const supabase = await createServerSupabase();
  const { error } = await supabase.from("map_pins").delete().eq("id", parsed.data).eq("user_id", user.id);
  return error ? { ok: false, error: FAILED } : { ok: true, value: undefined };
}

async function staffOnly(): Promise<string | null> {
  const profile = await getCurrentProfile();
  if (!profile) return SIGN_IN;
  return profile.role === "member" ? "Only staff can change the map's places." : null;
}

/** Staff: add a place to the map for everyone, or change one. */
export async function saveLocation(input: unknown): Promise<MapResult<MapLocation>> {
  const parsed = locationInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const denied = await staffOnly();
  if (denied) return { ok: false, error: denied };
  const { id, ...fields } = parsed.data;
  const supabase = await createServerSupabase();
  const query = id ? supabase.from("map_locations").update(fields).eq("id", id) : supabase.from("map_locations").insert(fields);
  const { data, error } = await query.select("id, category, title, description, x, y").maybeSingle();
  if (error || !data) return { ok: false, error: FAILED };
  updateTag(MAP_LOCATIONS_TAG);
  return {
    ok: true,
    value: { key: data.id, category: data.category as CategoryId, title: data.title, description: data.description ?? "", x: data.x, y: data.y, official: false },
  };
}

export async function deleteLocation(id: string): Promise<MapResult> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { ok: false, error: FAILED };
  const denied = await staffOnly();
  if (denied) return { ok: false, error: denied };
  const supabase = await createServerSupabase();
  const { error } = await supabase.from("map_locations").delete().eq("id", parsed.data);
  if (error) return { ok: false, error: FAILED };
  updateTag(MAP_LOCATIONS_TAG);
  return { ok: true, value: undefined };
}
