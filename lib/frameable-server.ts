import "server-only";
import { lookup } from "node:dns/promises";
import { frameVerdict, isPrivateAddress, publicPageUrl, type Frameable } from "./browser-pages";

const MAX_REDIRECTS = 4;
const TIMEOUT_MS = 5000;

/** The host must resolve to public addresses only (no reaching into private networks). */
async function resolvesPublicly(hostname: string): Promise<boolean | null> {
  try {
    const addresses = await lookup(hostname, { all: true });
    return addresses.length > 0 && addresses.every((entry) => !isPrivateAddress(entry.address));
  } catch {
    return null;
  }
}

/**
 * Asks a site for its headers to learn whether it lets other sites show it in
 * a frame. Only public https addresses are contacted, redirects are followed
 * by hand (each hop is checked the same way), and the page body is never read.
 * "unknown" means the site could not be asked (slow, or it turns robots away).
 */
export async function checkFrameable(raw: string): Promise<Frameable> {
  const first = publicPageUrl(raw);
  if (!first) return "no";
  let url: URL = first;
  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const isPublic = await resolvesPublicly(url.hostname);
    if (isPublic === null) return "unknown";
    if (!isPublic) return "no";
    let response: Response;
    try {
      response = await fetch(url, {
        redirect: "manual",
        headers: { "User-Agent": "Mozilla/5.0 (compatible; ViceCityFeedBrowser/1.0; +https://www.vicecityfeed.com/browser/)", Accept: "text/html" },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      return "unknown";
    }
    await response.body?.cancel().catch(() => {});
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      const next: URL | null = location ? publicPageUrl(new URL(location, url).href) : null;
      if (!next) return "no";
      url = next;
      continue;
    }
    const verdict = frameVerdict({
      xFrameOptions: response.headers.get("x-frame-options"),
      contentSecurityPolicy: response.headers.get("content-security-policy"),
    });
    // A refusal counts even on an error page (sites that turn robots away
    // still send it). An error page with no refusal tells us nothing.
    if (verdict === "no") return "no";
    return response.ok ? "yes" : "unknown";
  }
  return "unknown";
}
