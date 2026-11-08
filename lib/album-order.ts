"use client";

import { useSyncExternalStore } from "react";
import { ALBUM_TRACKS, type AlbumTrack } from "./album";

/**
 * The listener's own order for the Album page's songs (drag to reorder on the
 * Album page). Saved on this device; any track not in the saved order (a new
 * single) goes at the end, and unknown ids are dropped.
 */
const KEY = "vcf-album-order";
const listeners = new Set<() => void>();
let cachedRaw: string | null | undefined;
let cached: AlbumTrack[] = ALBUM_TRACKS;
// Used instead of storage when the browser blocks it (kept for this visit).
let memory: string | null | undefined;

function read(): string | null {
  if (memory !== undefined) return memory;
  try {
    return window.localStorage.getItem(KEY);
  } catch {
    return null;
  }
}

function fromRaw(raw: string | null): AlbumTrack[] {
  if (!raw) return ALBUM_TRACKS;
  try {
    const ids = JSON.parse(raw);
    if (!Array.isArray(ids)) return ALBUM_TRACKS;
    const byId = new Map(ALBUM_TRACKS.map((track) => [track.id, track]));
    const ordered = ids.map((id) => byId.get(String(id))).filter((track): track is AlbumTrack => Boolean(track));
    const seen = new Set(ordered.map((track) => track.id));
    return [...ordered, ...ALBUM_TRACKS.filter((track) => !seen.has(track.id))];
  } catch {
    return ALBUM_TRACKS;
  }
}

function snapshot(): AlbumTrack[] {
  const raw = read();
  if (raw !== cachedRaw) {
    cachedRaw = raw;
    cached = fromRaw(raw);
  }
  return cached;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY) listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

/** The album singles in this listener's order (the official order until changed). */
export function useAlbumOrder(): AlbumTrack[] {
  return useSyncExternalStore(subscribe, snapshot, () => ALBUM_TRACKS);
}

export function isDefaultAlbumOrder(order: AlbumTrack[]): boolean {
  return order.every((track, index) => track.id === ALBUM_TRACKS[index]?.id);
}

/** Save a new order (null: back to the official order). */
export function setAlbumOrder(order: AlbumTrack[] | null): void {
  try {
    if (!order || isDefaultAlbumOrder(order)) window.localStorage.removeItem(KEY);
    else window.localStorage.setItem(KEY, JSON.stringify(order.map((track) => track.id)));
  } catch {
    // Storage blocked (private mode): keep it for this visit only.
    memory = order ? JSON.stringify(order.map((track) => track.id)) : null;
  }
  for (const listener of listeners) listener();
}
