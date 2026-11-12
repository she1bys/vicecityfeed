"use client";

import { useEffect, useId, useRef, useState, type MouseEvent } from "react";
import { ExternalLink, Loader2 } from "lucide-react";
import { pageHost, resultPageUrl } from "@/lib/browser-pages";
import { GOOGLE_CSE_ID, googleSearchUrl } from "@/lib/browser-search";

type SearchElement = { execute: (query: string) => void };
type SearchElementApi = {
  render: (options: { div: string; tag: "searchresults-only"; gname: string; attributes?: Record<string, string | boolean> }) => void;
  getElement: (gname: string) => SearchElement | null;
};

declare global {
  interface Window {
    __gcse?: { parsetags: "explicit"; initializationCallback: () => void };
    google?: { search?: { cse?: { element?: SearchElementApi } } };
  }
}

const LOAD_TIMEOUT_MS = 12_000;
let loading: Promise<SearchElementApi> | null = null;

/** Loads Google's search script once (only when someone searches). */
function loadGoogleSearch(): Promise<SearchElementApi> {
  const ready = window.google?.search?.cse?.element;
  if (ready) return Promise.resolve(ready);
  loading ??= new Promise<SearchElementApi>((resolve, reject) => {
    const fail = () => {
      loading = null;
      reject(new Error("Google search did not load"));
    };
    const timer = window.setTimeout(fail, LOAD_TIMEOUT_MS);
    window.__gcse = {
      // We place the results ourselves, inside the browser window.
      parsetags: "explicit",
      initializationCallback: () => {
        window.clearTimeout(timer);
        const api = window.google?.search?.cse?.element;
        if (api) resolve(api);
        else fail();
      },
    };
    const script = document.createElement("script");
    script.src = `https://cse.google.com/cse.js?cx=${encodeURIComponent(GOOGLE_CSE_ID)}`;
    script.async = true;
    script.onerror = () => {
      window.clearTimeout(timer);
      script.remove();
      fail();
    };
    document.head.appendChild(script);
  });
  return loading;
}

/**
 * Google's results for a search, shown inside the browser window (Google
 * Programmable Search). A clicked result is handed to the window to open
 * there (onOpenPage); Ctrl/Cmd-click still opens a new tab. If Google's
 * script is blocked or slow, a link to the same search on google.com is
 * offered.
 */
export function GoogleResults({
  query,
  hidden = false,
  onOpenPage,
}: {
  query: string;
  /** Kept on the page (with its place) while a result is open on top of it. */
  hidden?: boolean;
  onOpenPage: (url: string, title: string) => void;
}) {
  const id = `google-results-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  const rendered = useRef(false);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");

  useEffect(() => {
    let cancelled = false;
    loadGoogleSearch().then(
      (api) => {
        if (cancelled) return;
        if (!rendered.current) {
          api.render({
            div: id,
            tag: "searchresults-only",
            gname: id,
            // overlayResults: keep results in this box even when the engine's
            // own layout (in Google's control panel) is "Overlay".
            attributes: { linkTarget: "_blank", overlayResults: false },
          });
          rendered.current = true;
        }
        api.getElement(id)?.execute(query);
        setStatus("ready");
      },
      () => {
        if (!cancelled) setStatus("failed");
      },
    );
    return () => {
      cancelled = true;
    };
  }, [id, query]);

  // A plain click on a result opens it in this window, not a new tab. Google's
  // own controls (page numbers, image previews, its "on Google" link) and its
  // ads are left exactly as Google handles them.
  function onClick(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const anchor = (event.target as Element).closest<HTMLAnchorElement>("a[href]");
    if (!anchor) return;
    // data-ctorig is the result's real address (the href may be Google's redirect).
    const url = resultPageUrl(anchor.dataset.ctorig ?? anchor.href);
    if (!url) return;
    event.preventDefault();
    const title =
      anchor.textContent?.trim() ||
      anchor.closest(".gsc-result")?.querySelector("a.gs-title")?.textContent?.trim() ||
      pageHost(url.href);
    onOpenPage(url.href, title);
  }

  return (
    // A readable column, centred in the full-width window.
    <div hidden={hidden} onClick={onClick} className="browser-results mx-auto w-full max-w-4xl px-4 py-4 sm:px-6 sm:py-5">
      {status === "loading" ? (
        <p role="status" className="flex items-center gap-2.5 py-10 text-sm text-white/75">
          <Loader2 aria-hidden className="size-4 animate-spin" />
          Loading results from Google…
        </p>
      ) : null}
      {status === "failed" ? (
        <div role="alert" className="py-8">
          <p className="text-base font-bold text-white">Google&apos;s results could not load here</p>
          <p className="mt-1.5 max-w-prose text-sm leading-relaxed text-white/75">
            A content blocker or a slow connection may be in the way. You can open the same search on Google.
          </p>
          <a
            href={googleSearchUrl(query)}
            target="_blank"
            rel="noopener noreferrer"
            className="tap-press mt-4 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-black hover:bg-vice-pink hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
          >
            Open on Google
            <ExternalLink aria-hidden className="size-4" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        </div>
      ) : null}
      {/* Google fills this box; React leaves its contents alone. */}
      <div id={id} hidden={status !== "ready"} />
    </div>
  );
}
