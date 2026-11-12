/**
 * Opening a search result inside the Browser window.
 *
 * A website decides whether other sites may show it in a frame (the
 * X-Frame-Options and Content-Security-Policy headers), and browsers enforce
 * that. So a result opens in one of three ways:
 *  - "video": YouTube links play in YouTube's official embedded player;
 *  - "frame": sites that allow it are shown in the window;
 *  - otherwise the window says so and offers to open the site itself.
 */

export type Frameable = "yes" | "no" | "unknown";

const YOUTUBE_HOSTS = new Set(["youtube.com", "www.youtube.com", "m.youtube.com", "music.youtube.com", "youtu.be"]);
const VIDEO_ID = /^[A-Za-z0-9_-]{11}$/;
const GOOGLE_HOST = /(^|\.)google\.[a-z.]+$/i;

/** A result link we may open in the window: a web address that is not Google's own. */
export function resultPageUrl(raw: string | null | undefined): URL | null {
  if (!raw) return null;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (GOOGLE_HOST.test(url.hostname)) return null;
  return url;
}

const DOMAIN = /^([a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(:\d{1,5})?([/?#].*)?$/i;

/**
 * What was typed in the bar, if it is a web address rather than a search:
 * "rockstargames.com/VI" or "https://ign.com". Anything with spaces, or
 * without a dot and a real ending (".com", ".net"...), is a search.
 */
export function typedWebAddress(text: string): URL | null {
  const typed = text.trim();
  if (!typed || /\s/.test(typed)) return null;
  const withScheme = /^https?:\/\//i.test(typed) ? typed : DOMAIN.test(typed) ? `https://${typed}` : null;
  if (!withScheme) return null;
  try {
    const url = new URL(withScheme);
    return url.hostname.includes(".") && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

/** The embedded-player address for a YouTube video link, or null for anything else. */
export function youtubeEmbedUrl(raw: string): string | null {
  const url = resultPageUrl(raw);
  if (!url || !YOUTUBE_HOSTS.has(url.hostname.toLowerCase())) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  let id: string | null = null;
  if (url.hostname.toLowerCase() === "youtu.be") id = parts[0] ?? null;
  else if (parts[0] === "watch") id = url.searchParams.get("v");
  else if (["shorts", "live", "embed"].includes(parts[0] ?? "")) id = parts[1] ?? null;
  if (!id || !VIDEO_ID.test(id)) return null;
  // The privacy-enhanced player: no cookies until the video is played.
  return `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
}

/** "rockstargames.com" for a link, for labels. */
export function pageHost(raw: string): string {
  try {
    return new URL(raw).hostname.replace(/^www\./, "");
  } catch {
    return raw;
  }
}

/**
 * Whether a page's own headers let another site show it in a frame.
 * frame-ancestors (CSP) wins over X-Frame-Options when both are sent.
 */
export function frameVerdict(headers: { xFrameOptions: string | null; contentSecurityPolicy: string | null }): "yes" | "no" {
  const ancestors: string[][] = [];
  // Several policies can arrive joined by commas; each is a list of directives.
  for (const policy of (headers.contentSecurityPolicy ?? "").split(",")) {
    for (const directive of policy.split(";")) {
      const words = directive.trim().split(/\s+/);
      if (words[0]?.toLowerCase() === "frame-ancestors") ancestors.push(words.slice(1).map((word) => word.toLowerCase()));
    }
  }
  if (ancestors.length) {
    // Every policy must allow any https site ("*" or "https:").
    return ancestors.every((sources) => sources.includes("*") || sources.includes("https:")) ? "yes" : "no";
  }
  const option = headers.xFrameOptions?.split(",")[0]?.trim().toLowerCase();
  return option === "deny" || option === "sameorigin" ? "no" : "yes";
}

/**
 * A public https address the server may look at (never an IP address or an
 * internal name). Used before the server asks a site for its headers.
 */
export function publicPageUrl(raw: string): URL | null {
  const url = resultPageUrl(raw);
  if (!url || url.protocol !== "https:" || url.username || url.password) return null;
  if (url.port && url.port !== "443") return null;
  const host = url.hostname.toLowerCase();
  const looksLikeAddress = /^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[");
  const internalName = !host.includes(".") || /\.(local|localhost|internal|lan|home|corp|test|invalid)$/.test(host);
  return looksLikeAddress || internalName ? null : url;
}

/** Private, loopback, link-local and other non-public addresses (IPv4 and IPv6). */
export function isPrivateAddress(address: string): boolean {
  const text = address.toLowerCase();
  const mapped = text.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  const v4 = mapped ? mapped[1] : /^\d+\.\d+\.\d+\.\d+$/.test(text) ? text : null;
  if (v4) {
    const [a, b] = v4.split(".").map(Number);
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 192 && b === 0) ||
      (a === 198 && (b === 18 || b === 19)) ||
      a >= 224
    );
  }
  // IPv6: unspecified, loopback, unique local (fc00::/7), link-local (fe80::/10), multicast.
  return text === "::" || text === "::1" || /^f[cd]/.test(text) || /^fe[89ab]/.test(text) || text.startsWith("ff");
}
