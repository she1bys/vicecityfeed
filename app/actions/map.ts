"use server";

import { revalidatePath, updateTag } from "next/cache";
import { z } from "zod";
import { MAX_PINS, MAX_WAITING_SUGGESTIONS, type CategoryId, type MapLocation, type MapPin, type MapSuggestion } from "@/lib/map";
import { locationInputSchema, locationKeySchema, pinInputSchema, suggestionInputSchema } from "@/lib/map-schemas";
import { MAP_LOCATIONS_TAG } from "@/lib/map-server";
import { getCurrentProfile, getCurrentUser, profileHref } from "@/lib/profiles";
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
  if (error) return { ok: false, error: FAILED };
  // Places found count towards rep: the profile shows the new total.
  const profile = await getCurrentProfile();
  if (profile) revalidatePath(profileHref(profile.handle));
  return { ok: true, value: undefined };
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

/** Members: suggest a place for the map. Staff check it before it shows for everyone. */
export async function suggestPlace(input: unknown): Promise<MapResult<MapSuggestion>> {
  const parsed = suggestionInputSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: firstIssue(parsed.error) };
  const profile = await getCurrentProfile();
  if (!profile) return { ok: false, error: SIGN_IN };
  const supabase = await createServerSupabase();
  const { data, error } = await supabase
    .from("map_suggestions")
    .insert({ ...parsed.data, user_id: profile.id })
    .select("id, category, title, description, x, y")
    .maybeSingle();
  if (error?.code === "23514" && /20 suggestions/.test(error.message)) {
    return { ok: false, error: `You have ${MAX_WAITING_SUGGESTIONS} suggestions waiting. Try again once the team has checked them.` };
  }
  if (error || !data) return { ok: false, error: FAILED };
  return {
    ok: true,
    value: { id: data.id, category: data.category as CategoryId, title: data.title, description: data.description ?? "", x: data.x, y: data.y, mine: true, by: profile.handle },
  };
}

/** Members: take back a suggestion that is still waiting. */
export async function withdrawSuggestion(id: string): Promise<MapResult> {
  const parsed = z.uuid().safeParse(id);
  if (!parsed.success) return { ok: false, error: FAILED };
  const user = await getCurrentUser();
  if (!user) return { ok: false, error: SIGN_IN };
  const supabase = await createServerSupabase();
  const { error } = await supabase.from("map_suggestions").delete().eq("id", parsed.data).eq("user_id", user.id).eq("status", "pending");
  return error ? { ok: false, error: FAILED } : { ok: true, value: undefined };
}

/**
 * Staff: approve a suggestion (optionally with corrections), which adds it
 * to the map for everyone, or reject it.
 */
export async function reviewSuggestion(id: string, decision: "approve" | "reject", changes?: unknown): Promise<MapResult<MapLocation | null>> {
  const parsedId = z.uuid().safeParse(id);
  const parsedDecision = z.enum(["approve", "reject"]).safeParse(decision);
  if (!parsedId.success || !parsedDecision.success) return { ok: false, error: FAILED };
  const denied = await staffOnly();
  if (denied) return { ok: false, error: denied };
  const profile = await getCurrentProfile();
  const supabase = await createServerSupabase();
  const { data: suggestion } = await supabase
    .from("map_suggestions")
    .select("id, category, title, description, x, y")
    .eq("id", parsedId.data)
    .eq("status", "pending")
    .maybeSingle();
  if (!suggestion) return { ok: false, error: "This suggestion has already been checked." };
  const reviewed = { reviewed_by: profile?.id ?? null, reviewed_at: new Date().toISOString() };

  if (parsedDecision.data === "reject") {
    const { error } = await supabase.from("map_suggestions").update({ status: "rejected", ...reviewed }).eq("id", parsedId.data);
    return error ? { ok: false, error: FAILED } : { ok: true, value: null };
  }

  const fields = suggestionInputSchema.safeParse(changes ?? { ...suggestion, description: suggestion.description ?? "" });
  if (!fields.success) return { ok: false, error: firstIssue(fields.error) };
  const { data: place, error } = await supabase.from("map_locations").insert(fields.data).select("id, category, title, description, x, y").maybeSingle();
  if (error || !place) return { ok: false, error: FAILED };
  await supabase.from("map_suggestions").update({ status: "approved", location_id: place.id, ...reviewed }).eq("id", parsedId.data);
  updateTag(MAP_LOCATIONS_TAG);
  return {
    ok: true,
    value: { key: place.id, category: place.category as CategoryId, title: place.title, description: place.description ?? "", x: place.x, y: place.y, official: false },
  };
}
