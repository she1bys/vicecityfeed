import { PUBLIC_SUPABASE_URL } from "./supabase-public";

const STORAGE_HOST = (() => {
  try {
    return new URL(process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || PUBLIC_SUPABASE_URL).host;
  } catch {
    return "";
  }
})();

/**
 * True for images in our own Supabase Storage (public buckets). Those can go
 * through next/image (resized for each screen); next.config.ts allows exactly
 * this host and path.
 */
export function isStoredImage(url: string | undefined | null): url is string {
  if (!url || !STORAGE_HOST) return false;
  try {
    const parsed = new URL(url);
    return parsed.host === STORAGE_HOST && parsed.pathname.startsWith("/storage/v1/object/public/");
  } catch {
    return false;
  }
}
