"use client";

import { ArrowRight, Bookmark, Clock, ExternalLink, Globe, Search } from "lucide-react";
import { pageHost } from "@/lib/browser-pages";
import { googleSearchUrl, gtaSearch, SUGGESTED_SEARCHES } from "@/lib/browser-search";
import { placeKey, useBookmarks, type Place } from "@/lib/browser-store";

/** Official places to start from. */
const OFFICIAL_LINKS = [
  { href: "https://www.rockstargames.com/VI", label: "Grand Theft Auto VI", host: "rockstargames.com" },
  { href: "https://www.rockstargames.com/newswire", label: "Rockstar Newswire", host: "rockstargames.com" },
  { href: "https://support.rockstargames.com/", label: "Rockstar Support", host: "support.rockstargames.com" },
] as const;

const chipClass =
  "tap-press inline-flex min-h-11 max-w-full items-center gap-2 rounded-full border border-white/15 px-4 text-sm font-semibold text-white transition-colors hover:border-white/45 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-white";

/** A new tab's page: popular searches, your bookmarks, official pages. */
export function StartPage({
  onSearch,
  onOpen,
  onShowBookmarks,
  onShowHistory,
}: {
  onSearch: (text: string) => void;
  /** Opens a link in this tab (null: links open on their own site in a new browser tab). */
  onOpen: ((url: string, title: string) => void) | null;
  onShowBookmarks: () => void;
  onShowHistory: () => void;
}) {
  const bookmarks = useBookmarks();
  const openPlace = (place: Place) => (place.kind === "search" ? onSearch(place.query) : onOpen ? onOpen(place.url, place.title) : window.open(place.url, "_blank", "noopener,noreferrer"));

  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-10 sm:py-14">
      <h2 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-white sm:text-3xl">
        Search the web for GTA 6
      </h2>
      <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-white/75">
        Type a search in the bar above, or a web address to open that site. Every search is kept to Grand Theft Auto
        VI, and the results come from Google.
      </p>

      <h3 className="mt-8 text-sm font-bold text-white">Popular searches</h3>
      <ul className="mt-3 flex flex-wrap gap-2">
        {SUGGESTED_SEARCHES.map((text) => (
          <li key={text}>
            <button type="button" onClick={() => onSearch(text)} className={chipClass}>
              <Search aria-hidden className="size-3.5 shrink-0 text-white/60" />
              {text}
            </button>
          </li>
        ))}
      </ul>

      {bookmarks.length > 0 ? (
        <>
          <h3 className="mt-8 text-sm font-bold text-white">Your bookmarks</h3>
          <ul aria-label="Your bookmarks" className="mt-3 flex flex-wrap gap-2">
            {bookmarks.slice(0, 8).map((place) => (
              <li key={placeKey(place)} className="max-w-full">
                <button type="button" onClick={() => openPlace(place)} className={chipClass}>
                  {place.kind === "search" ? (
                    <Search aria-hidden className="size-3.5 shrink-0 text-white/60" />
                  ) : (
                    <Globe aria-hidden className="size-3.5 shrink-0 text-white/60" />
                  )}
                  <span className="truncate">{place.kind === "search" ? gtaSearch(place.query) : place.title || pageHost(place.url)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}

      <h3 className="mt-8 text-sm font-bold text-white">Official pages</h3>
      <ul className="mt-3 divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10">
        {OFFICIAL_LINKS.map((link) => (
          <li key={link.href}>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              onClick={(event) => {
                // A plain click opens it in this tab; Ctrl/Cmd-click still opens a new browser tab.
                if (!onOpen || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                event.preventDefault();
                onOpen(link.href, link.label);
              }}
              className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-white">{link.label}</span>
                <span className="block truncate text-[13px] text-white/60">{link.host}</span>
              </span>
              {onOpen ? (
                <ArrowRight aria-hidden className="size-4 shrink-0 text-white/60" />
              ) : (
                <>
                  <ExternalLink aria-hidden className="size-4 shrink-0 text-white/60" />
                  <span className="sr-only">(opens in a new tab)</span>
                </>
              )}
            </a>
          </li>
        ))}
      </ul>

      <div className="mt-8 flex flex-wrap gap-2">
        <button type="button" onClick={onShowBookmarks} className={chipClass}>
          <Bookmark aria-hidden className="size-3.5 shrink-0 text-white/60" />
          Bookmarks
        </button>
        <button type="button" onClick={onShowHistory} className={chipClass}>
          <Clock aria-hidden className="size-3.5 shrink-0 text-white/60" />
          History
        </button>
      </div>
    </div>
  );
}

/** Shown when results open on google.com (the Google engine is turned off). */
export function OpenedOnGoogle({ query }: { query: string }) {
  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-10 sm:py-14" role="status">
      <h2 className="font-display text-2xl leading-tight font-extrabold tracking-tight break-words text-white">
        Results for “{gtaSearch(query)}” opened on Google
      </h2>
      <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-white/75">
        They opened in a new tab. If nothing opened, your browser may have blocked the new tab. Use the button to open
        it.
      </p>
      <a
        href={googleSearchUrl(query)}
        target="_blank"
        rel="noopener noreferrer"
        className="tap-press mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-white px-5 text-sm font-bold text-black hover:bg-vice-pink hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
      >
        Open the results on Google
        <ExternalLink aria-hidden className="size-4" />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    </div>
  );
}
