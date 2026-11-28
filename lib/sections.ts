/** Site areas that behave like apps: no footer, and the logo reloads the area. */
/** Member profiles (/u/<handle>) belong to Social too. */
const SOCIAL_PREFIXES = ["/social", "/u"];

/** Next.js names the home page "/index" when it regenerates a cached copy: that is "/". */
export function normalizePath(pathname: string): string {
  return pathname === "/index" || pathname === "/index/" ? "/" : pathname;
}

export function sectionHome(pathname: string): string {
  if (SOCIAL_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return "/social/";
  }
  if (pathname === "/map" || pathname.startsWith("/map/")) return "/map/";
  if (pathname === "/album" || pathname.startsWith("/album/")) return "/album/";
  if (pathname === "/browser" || pathname.startsWith("/browser/")) return "/browser/";
  return "/";
}

/** The area's name, for the logo's label ("reload Social"). */
export function sectionName(home: string): string {
  if (home === "/social/") return "Snapmatic";
  if (home === "/map/") return "Map";
  if (home === "/album/") return "Album";
  if (home === "/browser/") return "Browser";
  return "Articles";
}

/** Article pages also go without the footer (their logo still goes to Articles). */
const NO_FOOTER_PREFIXES = ["/posts"];

export function hidesFooter(pathname: string): boolean {
  return (
    sectionHome(pathname) !== "/" ||
    NO_FOOTER_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))
  );
}

export function samePath(a: string, b: string): boolean {
  const clean = (path: string) => (path.length > 1 ? path.replace(/\/+$/, "") : path);
  return clean(a) === clean(b);
}
