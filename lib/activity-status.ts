"use client";

import { useEffect, useSyncExternalStore } from "react";
import { loadSupabase } from "./supabase";

/**
 * The signed-in member's "Show activity status" setting (profiles.show_activity).
 * Off: they don't share when they're active, and don't see others' either.
 * One request per member, shared by everything that asks.
 */
const values = new Map<string, boolean>();
const requests = new Map<string, Promise<void>>();
const listeners = new Set<() => void>();
let version = 0;

const emit = () => {
  version += 1;
  for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

function load(userId: string) {
  if (values.has(userId) || requests.has(userId)) return;
  const request = (async () => {
    const supabase = await loadSupabase();
    const { data, error } = supabase
      ? await supabase.from("profiles").select("show_activity").eq("id", userId).maybeSingle()
      : { data: null, error: null };
    // Before the database has the column (or on any error), it stays on.
    values.set(userId, error ? true : (data as { show_activity?: boolean } | null)?.show_activity !== false);
    requests.delete(userId);
    emit();
  })();
  requests.set(userId, request);
}

/** true / false once known; null while loading or signed out. */
export function useShowActivity(userId: string | null | undefined): boolean | null {
  useEffect(() => {
    if (userId) load(userId);
  }, [userId]);
  useSyncExternalStore(subscribe, () => version, () => 0);
  return userId ? (values.get(userId) ?? null) : null;
}

/** Updates every reader at once (after saving, or to roll back). */
export function setShowActivityLocal(userId: string, on: boolean): void {
  values.set(userId, on);
  emit();
}
