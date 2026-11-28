"use client";

import { useSyncExternalStore } from "react";
// Zod Mini: the same checks, without shipping all of Zod to the browser.
import * as z from "zod/mini";
import { CATEGORY_IDS, type CategoryId } from "./map";
import { createStore } from "./local-store";

/** What the map shows, remembered on this device. */
export type MapPrefs = {
  /** Categories switched off ("pin" is your own pins). */
  hidden: (CategoryId | "pin")[];
  hideFound: boolean;
  /** The side panel folded away (wide screens). */
  collapsed: boolean;
};

const DEFAULT_PREFS: MapPrefs = { hidden: [], hideFound: false, collapsed: false };

const prefsSchema = z.object({
  hidden: z.pipe(
    z.array(z.string()).check(z.maxLength(100)),
    z.transform((ids) => ids.filter((id): id is CategoryId | "pin" => id === "pin" || (CATEGORY_IDS as string[]).includes(id))),
  ),
  hideFound: z.boolean(),
  collapsed: z.boolean(),
});

const store = createStore<MapPrefs>("vcf-map-prefs", (raw) => prefsSchema.parse(raw), DEFAULT_PREFS);

export function useMapPrefs(): MapPrefs {
  return useSyncExternalStore(store.subscribe, store.snapshot, () => DEFAULT_PREFS);
}

export function updateMapPrefs(change: Partial<MapPrefs>) {
  store.write({ ...store.snapshot(), ...change });
}
