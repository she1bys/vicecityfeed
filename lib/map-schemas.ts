import { z } from "zod";
import { CATEGORY_IDS, LOCATION_KEY_PATTERN } from "./map";

/**
 * Checks for what the Map saves and reads back (server actions and the
 * server's data loading). Kept apart from lib/map.ts so the map's browser
 * code does not ship Zod.
 */
const fraction = z.number().min(0).max(1);
const text = (max: number) => z.string().trim().max(max).transform((value) => value.replace(/\s+/g, " "));

export const locationKeySchema = z.string().regex(LOCATION_KEY_PATTERN);
export const pinInputSchema = z.object({
  id: z.uuid().optional(),
  title: text(60).pipe(z.string().min(1, "Give the pin a name.")),
  note: text(280),
  x: fraction,
  y: fraction,
});
export const locationInputSchema = z.object({
  id: z.uuid().optional(),
  category: z.enum(CATEGORY_IDS),
  title: text(80).pipe(z.string().min(1, "Give the place a name.")),
  description: text(500),
  x: fraction,
  y: fraction,
});
export type PinInput = z.input<typeof pinInputSchema>;
export type LocationInput = z.input<typeof locationInputSchema>;

/** Rows read back from the database (anything malformed is skipped). */
export const locationRowSchema = z.object({
  id: z.string(),
  category: z.enum(CATEGORY_IDS),
  title: z.string(),
  description: z.string().nullable(),
  x: z.number(),
  y: z.number(),
});
export const pinRowSchema = z.object({ id: z.string(), title: z.string(), note: z.string().nullable(), x: z.number(), y: z.number() });

export const suggestionInputSchema = locationInputSchema.omit({ id: true });
export type SuggestionInput = z.input<typeof suggestionInputSchema>;
export const suggestionRowSchema = locationRowSchema.extend({ user_id: z.string() });
