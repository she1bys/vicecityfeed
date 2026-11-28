"use client";

import { useSitePath } from "./use-site-path";
import { useSyncExternalStore } from "react";

/**
 * Where a link click is taking us, from the moment it is clicked until the new
 * page renders, so menus and tabs highlight the destination instantly instead
 * of waiting for the page to load (set by NavigationProgress).
 */
let pending: string | null = null;
const listeners = new Set<() => void>();

export function setPendingPath(path: string | null): void {
  if (pending === path) return;
  pending = path;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

/** The path to show as current: the one being opened, else the current one. */
export function useActivePath(): string {
  const pathname = useSitePath();
  const next = useSyncExternalStore(subscribe, () => pending, () => null);
  return next ?? pathname;
}
