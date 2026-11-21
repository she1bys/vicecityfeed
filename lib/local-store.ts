"use client";

/**
 * A value kept in localStorage, for useSyncExternalStore. What is read back
 * goes through `parse` (throwing means "use the empty value"), so edited or
 * outdated data cannot break a page. When the browser blocks storage the
 * value is kept for this visit only.
 */
export function createStore<T>(key: string, parse: (raw: unknown) => T, empty: T) {
  const listeners = new Set<() => void>();
  let cachedRaw: string | null | undefined;
  let cached = empty;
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
