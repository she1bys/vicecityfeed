/**
 * The Browser page's Google search (Google Programmable Search Engine).
 *
 * The engine ID is public (it appears in the page for every visitor), like the
 * Supabase anon key. Set NEXT_PUBLIC_GOOGLE_CSE_ID in Vercel, or paste it
 * here. Until one is set, searches open on google.com in a new tab.
 */
const PUBLIC_GOOGLE_CSE_ID = "";

export const GOOGLE_CSE_ID = process.env.NEXT_PUBLIC_GOOGLE_CSE_ID?.trim() || PUBLIC_GOOGLE_CSE_ID;

export const SEARCH_MAX_LENGTH = 120;

/** What people most often look up, offered on the start page. */
export const SUGGESTED_SEARCHES = [
  "Release date",
  "Trailer 3",
  "Map of Leonida",
  "Jason and Lucia",
  "Pre-order editions",
  "PC version",
] as const;

const ALREADY_ABOUT_GTA = /\bgta\b|\bgta\s?(6|vi)\b|grand theft auto/i;

/** Trims a search and keeps it to one line of a sensible length. */
export function cleanSearch(text: string): string {
  return text.replace(/\s+/g, " ").trim().slice(0, SEARCH_MAX_LENGTH);
}

/**
 * Keeps a search about GTA 6: "release date" becomes "release date GTA 6".
 * A search that already names the game is left as typed.
 */
export function gtaSearch(text: string): string {
  const query = cleanSearch(text);
  if (!query) return "";
  return ALREADY_ABOUT_GTA.test(query) ? query : `${query} GTA 6`;
}

/** The same search on google.com (used when no engine ID is set). */
export function googleSearchUrl(text: string): string {
  return `https://www.google.com/search?q=${encodeURIComponent(gtaSearch(text))}`;
}
