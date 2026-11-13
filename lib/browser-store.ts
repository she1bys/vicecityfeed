"use client";

import { useSyncExternalStore } from "react";
import { z } from "zod";
import type { SavedSession } from "./browser-tabs";

/**
 * What the Browser keeps on this device (localStorage): bookmarks, history
 * and the open tabs. Nothing is sent to the server. Everything read back is
 * checked with Zod, so edited or outdated data cannot break the page.
 */

const webAddress = z
  .string()
  .max(2000)
  .refine((value) => /^https?:\/\//i.test(value) && URL.canParse(value));

const placeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("search"), query: z.string().min(1).max(120), at: z.number() }),
  z.object({ kind: z.literal("page"), url: webAddress, title: z.string().max(300), at: z.number() }),
]);
/** A search or a page, with when it was saved or visited. */
export type Place = z.infer<typeof placeSchema>;

const entrySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("start") }),
  z.object({ kind: z.literal("search"), query: z.string().min(1).max(120) }),
  z.object({ kind: z.literal("page"), url: webAddress, title: z.string().max(300) }),
  z.object({ kind: z.literal("bookmarks") }),
  z.object({ kind: z.literal("history") }),
]);
const sessionSchema = z.object({
  tabs: z.array(z.object({ entries: z.array(entrySchema).min(1).max(50), index: z.number().int().min(0) })).min(1).max(8),
  active: z.number().int().min(0),
});

/** A search or a page, before it is given a time. */
export type PlaceInput = { kind: "search"; query: string } | { kind: "page"; url: string; title: string };

/** Two places are the same bookmark or visit when they point at the same thing. */
export const placeKey = (place: { kind: "search"; query: string } | { kind: "page"; url: string }): string =>
  place.kind === "search" ? `search:${place.query.toLowerCase()}` : `page:${place.url}`;

function createStore<T>(key: string, parse: (raw: unknown) => T, empty: T) {
  const listeners = new Set<() => void>();
  let cachedRaw: string | null | undefined;
  let cached = empty;
  // Used instead of storage when the browser blocks it (kept for this visit).
  let memory: string | null | undefined;

  const readRaw = (): string | null => {
    if (memory !== undefined) return memory;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  };
  const snapshot = (): T => {
    const raw = readRaw();
    if (raw !== cachedRaw) {
      cachedRaw = raw;
      try {
        cached = raw ? parse(JSON.parse(raw)) : empty;
      } catch {
        cached = empty;
      }
    }
    return cached;
  };
  const write = (value: T | null) => {
    const raw = value === null ? null : JSON.stringify(value);
    try {
      if (raw === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, raw);
    } catch {
      memory = raw;
    }
    for (const listener of listeners) listener();
  };
  const subscribe = (listener: () => void) => {
    listeners.add(listener);
    const onStorage = (event: StorageEvent) => {
      if (event.key === key) listener();
    };
    window.addEventListener("storage", onStorage);
    return () => {
      listeners.delete(listener);
      window.removeEventListener("storage", onStorage);
    };
  };
  return { snapshot, write, subscribe, empty };
}

const NO_PLACES: Place[] = [];
const parsePlaces = (max: number) => (raw: unknown) =>
  z
    .array(z.unknown())
    .parse(raw)
    .flatMap((item) => {
      const place = placeSchema.safeParse(item);
      return place.success ? [place.data] : [];
    })
    .slice(0, max);

const MAX_BOOKMARKS = 100;
const MAX_HISTORY = 200;
const bookmarks = createStore<Place[]>("vcf-browser-bookmarks", parsePlaces(MAX_BOOKMARKS), NO_PLACES);
const history = createStore<Place[]>("vcf-browser-history", parsePlaces(MAX_HISTORY), NO_PLACES);
const session = createStore<SavedSession | null>("vcf-browser-session", (raw) => sessionSchema.parse(raw), null);

/** Bookmarks, newest first. */
export function useBookmarks(): Place[] {
  return useSyncExternalStore(bookmarks.subscribe, bookmarks.snapshot, () => NO_PLACES);
}
export const isBookmarked = (list: Place[], place: Parameters<typeof placeKey>[0]) => list.some((item) => placeKey(item) === placeKey(place));

/** Add the bookmark, or remove it if it is already there. Returns whether it is now bookmarked. */
export function toggleBookmark(place: PlaceInput): boolean {
  const list = bookmarks.snapshot();
  const key = placeKey(place);
  const exists = list.some((item) => placeKey(item) === key);
  bookmarks.write(exists ? list.filter((item) => placeKey(item) !== key) : [{ ...place, at: Date.now() }, ...list].slice(0, MAX_BOOKMARKS));
  return !exists;
}
export const removeBookmark = (place: Place) => bookmarks.write(bookmarks.snapshot().filter((item) => placeKey(item) !== placeKey(place)));

/** History, newest first. */
export function useHistory(): Place[] {
  return useSyncExternalStore(history.subscribe, history.snapshot, () => NO_PLACES);
}
/** Record a visit, now (a repeat of the latest visit only updates its time). */
export function recordVisit(place: PlaceInput) {
  const list = history.snapshot();
  const rest = list[0] && placeKey(list[0]) === placeKey(place) ? list.slice(1) : list;
  history.write([{ ...place, at: Date.now() }, ...rest].slice(0, MAX_HISTORY));
}
export const removeVisit = (place: Place) => history.write(history.snapshot().filter((item) => !(item.at === place.at && placeKey(item) === placeKey(place))));
export const clearHistory = () => history.write(null);

/** The tabs saved from the last visit (null on the server and on a first visit). */
export function useSavedSession(): SavedSession | null {
  return useSyncExternalStore(session.subscribe, session.snapshot, () => null);
}
export const saveSession = (value: SavedSession) => session.write(value);
