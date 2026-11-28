/**
 * The Leonida map: Rockstar's official map, cut into tiles by
 * scripts/make-map-tiles.mjs. Positions are fractions of the map (0-1 from the
 * left and from the top), so they stay put if the tiles are made again.
 */
export const MAP_IMAGE = { width: 5378, height: 7504 } as const;
/** Zoom at which one map pixel is one screen pixel (the tiles' top level). */
export const MAP_NATIVE_ZOOM = 5;
export const MAP_TILE_URL = "/map/tiles/{z}/{x}/{y}.webp";
/** Must match TILE in scripts/make-map-tiles.mjs. */
export const MAP_TILE_SIZE = 512;

/** Location categories, in the groups the filter panel shows. */
export const MAP_GROUPS = [
  {
    id: "places",
    label: "Places",
    categories: [
      { id: "town", label: "Towns" },
      { id: "landmark", label: "Landmarks" },
      { id: "nature", label: "Nature" },
    ],
  },
  {
    id: "services",
    label: "Points of interest",
    categories: [
      { id: "atm", label: "ATM" },
      { id: "gym", label: "Gym" },
      { id: "club", label: "Club" },
      { id: "ammunation", label: "Ammu-Nation" },
      { id: "hospital", label: "Hospital" },
      { id: "police", label: "Police station" },
    ],
  },
  {
    id: "robberies",
    label: "Robberies",
    categories: [
      { id: "bank", label: "Bank" },
      { id: "store", label: "Convenience store" },
      { id: "jewelry", label: "Jewelry store" },
    ],
  },
  {
    id: "vehicles",
    label: "Vehicles",
    categories: [
      { id: "paynspray", label: "Pay 'n' Spray" },
      { id: "modshop", label: "Mod shop" },
      { id: "gas", label: "Gas station" },
      { id: "garage", label: "Garage" },
    ],
  },
  {
    id: "shops",
    label: "Shops & food",
    categories: [
      { id: "clothes", label: "Clothes" },
      { id: "barber", label: "Barber & tattoo" },
      { id: "food", label: "Food & drink" },
    ],
  },
  {
    id: "activities",
    label: "Activities",
    categories: [
      { id: "golf", label: "Golf" },
      { id: "fishing", label: "Fishing" },
      { id: "range", label: "Shooting range" },
      { id: "stunt", label: "Stunt jump" },
    ],
  },
  {
    id: "collect",
    label: "Collectibles & story",
    categories: [
      { id: "collectible", label: "Collectible" },
      { id: "mission", label: "Mission" },
    ],
  },
] as const;

export type MapGroup = (typeof MAP_GROUPS)[number];
export type CategoryId = MapGroup["categories"][number]["id"];

export const CATEGORY_IDS = MAP_GROUPS.flatMap((group) => group.categories.map((category) => category.id)) as [CategoryId, ...CategoryId[]];

const CATEGORY_LABELS = new Map<string, string>(MAP_GROUPS.flatMap((group) => group.categories.map((category) => [category.id, category.label] as const)));
export const categoryLabel = (id: CategoryId): string => CATEGORY_LABELS.get(id) ?? id;

/** A place on the map. Official places come with the site; the rest are added by staff. */
export type MapLocation = {
  /** "rs-<slug>" for official places, the row id for staff-added ones. */
  key: string;
  category: CategoryId;
  title: string;
  description: string;
  x: number;
  y: number;
  official: boolean;
  /** Close-up places (neighbourhoods, venues) show once the map is zoomed in, so the city is not a pile of markers. */
  detail?: boolean;
};

/** A member's own pin (only they can see it). */
export type MapPin = { id: string; title: string; note: string; x: number; y: number };

export const LOCATION_KEY_PATTERN = /^(rs-[a-z0-9-]{1,60}|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/;
export const MAX_PINS = 200;


/** Case- and accent-insensitive search over names, descriptions and categories. */
export function matchesSearch(location: Pick<MapLocation, "title" | "description" | "category">, query: string): boolean {
  const fold = (value: string) => value.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const haystack = fold(`${location.title} ${location.description} ${categoryLabel(location.category)}`);
  return words.every((word) => haystack.includes(word));
}

/** A place a member suggested, waiting for staff to check it. */
export type MapSuggestion = {
  id: string;
  category: CategoryId;
  title: string;
  description: string;
  x: number;
  y: number;
  /** Suggested by the viewer. */
  mine: boolean;
  /** The suggester's handle (shown to staff). */
  by: string | null;
};

export const MAX_WAITING_SUGGESTIONS = 20;
