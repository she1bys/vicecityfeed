"use client";

import { useEffect, useState } from "react";
import { ExternalLink, Globe, Loader2, Lock } from "lucide-react";
import { pageHost, youtubeEmbedUrl, type Frameable } from "@/lib/browser-pages";

/** Asks our server whether the site lets itself be shown in a frame. */
async function askFrameable(url: string, signal: AbortSignal): Promise<Frameable> {
  try {
    // (Trailing slash: the site serves every address with one, so this avoids a redirect.)
    const response = await fetch(`/api/browser/frameable/?url=${encodeURIComponent(url)}`, { signal });
    if (!response.ok) return "unknown";
    const data = (await response.json()) as { frameable?: Frameable };
    return data.frameable === "yes" || data.frameable === "no" ? data.frameable : "unknown";
  } catch {
    return "unknown";
  }
}

/**
 * A site opened inside a browser tab (it covers the tab's results, which stay
 * in place underneath).
 *  - YouTube videos play in YouTube's embedded player.
 *  - Sites that allow it are shown in a frame.
 *  - Sites that refuse to be shown inside other websites (their own security
 *    setting, which browsers enforce) get a notice with a button to open them.
 * `reloads` goes up when Reload is pressed: the page loads again.
 */
export function PageView({ url, title, reloads = 0 }: { url: string; title: string; reloads?: number }) {
  const host = pageHost(url);
  const player = youtubeEmbedUrl(url);
  const secure = url.startsWith("https://");
  // Videos need no check; a page that is not https cannot be shown on an https site.
  const [answer, setAnswer] = useState<{ url: string; frameable: Frameable } | null>(null);
  const known = player ? "yes" : !secure ? "no" : answer?.url === url ? answer.frameable : null;
  // Which load of the frame has finished (a thin bar shows until it has).
  const frameKey = `${url}#${reloads}`;
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const loading = known === null || (known !== "no" && loadedKey !== frameKey);

  useEffect(() => {
    if (player || !secure) return;
    const controller = new AbortController();
    void askFrameable(url, controller.signal).then((frameable) => {
      if (!controller.signal.aborted) setAnswer({ url, frameable });
    });
    return () => controller.abort();
  }, [url, player, secure]);

  return (
    <div data-page-view className="absolute inset-0 z-10 flex flex-col bg-surface">
      {/* Address strip: where you are, and a way out to the site itself. */}
      <div className="relative flex min-h-11 shrink-0 items-center gap-2.5 border-b border-white/10 bg-black/35 px-3 text-[13px] sm:px-4">
        {secure ? <Lock aria-hidden className="size-3.5 shrink-0 text-white/60" /> : <Globe aria-hidden className="size-3.5 shrink-0 text-white/60" />}
        <p className="min-w-0 flex-1 truncate text-white/75" title={url}>
          <span className="font-semibold text-white">{host}</span>
          <span className="sr-only">: {title}</span>
        </p>
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="tap-press inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-2.5 font-semibold text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
        >
          <span className="max-sm:sr-only">Open site</span>
          <ExternalLink aria-hidden className="size-4" />
          <span className="sr-only">(opens in a new tab)</span>
        </a>
        {loading ? <span aria-hidden data-page-loading className="browser-progress" /> : null}
      </div>

      {known === null ? (
        <p role="status" className="flex flex-1 items-center justify-center gap-2.5 py-16 text-sm text-white/75">
          <Loader2 aria-hidden className="size-4 animate-spin" />
          Opening {host}…
        </p>
      ) : known === "no" ? (
        <div role="status" className="min-h-0 flex-1 overflow-y-auto">
          <div className="mx-auto w-full max-w-2xl px-5 py-12 sm:py-16">
            <h2 className="font-display text-2xl leading-tight font-extrabold tracking-tight break-words text-white">
              {host} can&apos;t be shown inside this window
            </h2>
            <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-white/75">
              {secure
                ? "This site doesn't allow other websites to display its pages. That is the site's own security setting, and every browser enforces it."
                : "This page doesn't use a secure (https) connection, so browsers won't display it inside a secure site."}{" "}
              You can open it in a new tab and come back to your results here.
            </p>
            <p className="mt-4 text-sm font-semibold break-words text-white">{title}</p>
            <a
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              className="tap-press mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-black hover:bg-vice-pink hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              Open {host}
              <ExternalLink aria-hidden className="size-4" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </div>
        </div>
      ) : (
        <iframe
          key={frameKey}
          src={player ?? url}
          title={title}
          onLoad={() => setLoadedKey(frameKey)}
          // The page runs as itself, but cannot take over this window or the site around it.
          sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-presentation"
          allow={player ? "autoplay; encrypted-media; picture-in-picture; fullscreen" : "fullscreen"}
          allowFullScreen
          referrerPolicy="strict-origin-when-cross-origin"
          className={`browser-frame min-h-0 w-full flex-1 border-0 ${player ? "bg-black" : "bg-white"}`}
        />
      )}
    </div>
  );
}
