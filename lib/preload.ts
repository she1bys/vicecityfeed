/**
 * Spread onto a next/link <Link> so it loads the page's data as soon as it is
 * hovered or touched, not just the page frame (needs `dynamicOnHover` in
 * next.config). next/link reads `unstable_dynamicOnHover` but leaves it out of
 * its public types, hence the plain object type.
 */
export const preloadOnIntent: object = { unstable_dynamicOnHover: true };
