"use client";

import { useSyncExternalStore } from "react";
// Zod Mini: the same checks, without shipping all of Zod to the browser.
import * as z from "zod/mini";
import type { SavedSession } from "./browser-tabs";
import { createStore } from "./local-store";

/**
 * What the Browser keeps on this device (localStorage): bookmarks, history
 * and the open tabs. Nothing is sent to the server. Everything read back is
 * checked with Zod, so edited or outdated data cannot break the page.
 */

const webAddress = z.string().check(
  z.maxLength(2000),
  z.refine((value) => /^https?:\/\//i.test(value) && URL.canParse(value)),
);
const searchText = z.string().check(z.minLength(1), z.maxLength(120));
const titleText = z.string().check(z.maxLength(300));

const placeSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("search"), query: searchText, at: z.number() }),
  z.object({ kind: z.literal("page"), url: webAddress, title: titleText, at: z.number() }),
]);
/** A search or a page, with when it was saved or visited. */
export type Place = z.infer<typeof placeSchema>;

const entrySchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("start") }),
  z.object({ kind: z.literal("search"), query: searchText }),
  z.object({ kind: z.literal("page"), url: webAddress, title: titleText }),
  z.object({ kind: z.literal("bookmarks") }),
  z.object({ kind: z.literal("history") }),
]);
const sessionSchema = z.object({
  tabs: z
    .array(z.object({ entries: z.array(entrySchema).check(z.minLength(1), z.maxLength(50)), index: z.int().check(z.gte(0)) }))
    .check(z.minLength(1), z.maxLength(8)),
  active: z.int().check(z.gte(0)),
});

/** A search or a page, before it is given a time. */
export type PlaceInput = { kind: "search"; query: string } | { kind: "page"; url: string; title: string };

/** Two places are the same bookmark or visit when they point at the same thing. */
export const placeKey = (place: { kind: "search"; query: string } | { kind: "page"; url: string }): string =>
  place.kind === "search" ? `search:${place.query.toLowerCase()}` : `page:${place.url}`;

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
