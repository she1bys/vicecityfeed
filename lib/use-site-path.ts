"use client";

import { usePathname } from "next/navigation";
import { normalizePath } from "./sections";

/**
 * The current path, like usePathname(). When Next.js regenerates a cached
 * copy of the home page it reports the path as "/index"; this gives "/"
 * again, so the Articles tab, the logo and the rest see the real address.
 */
export function useSitePath(): string {
  return normalizePath(usePathname() ?? "/");
}
