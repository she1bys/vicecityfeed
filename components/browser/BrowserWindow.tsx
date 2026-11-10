"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { ArrowLeft, ArrowRight, ExternalLink, House, Search } from "lucide-react";
import { GoogleResults } from "@/components/browser/GoogleResults";
import {
  cleanSearch,
  GOOGLE_CSE_ID,
  googleSearchUrl,
  gtaSearch,
  SEARCH_MAX_LENGTH,
  SUGGESTED_SEARCHES,
} from "@/lib/browser-search";

/** Official places to start from. They open in a new tab. */
const OFFICIAL_LINKS = [
  { href: "https://www.rockstargames.com/VI", label: "Grand Theft Auto VI", host: "rockstargames.com" },
  { href: "https://www.rockstargames.com/newswire", label: "Rockstar Newswire", host: "rockstargames.com" },
  { href: "https://support.rockstargames.com/", label: "Rockstar Support", host: "support.rockstargames.com" },
] as const;

/** The window's own history: "" is the start page, anything else a search. */
type History = { entries: string[]; index: number };
const START: History = { entries: [""], index: 0 };

const neverChanges = () => () => {};
/** A search shared in the link (/browser/?q=...), read once the page is in the browser. */
const sharedSearch = () => cleanSearch(new URLSearchParams(window.location.search).get("q") ?? "");

const toolButton =
  "tap-press grid size-11 shrink-0 place-items-center rounded-full text-white transition-colors hover:bg-white/10 disabled:text-white/30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-white";

/**
 * A browser window inside the site: a Google search bar kept to GTA 6, with
 * the results shown in the window (or on google.com in a new tab until a
 * Google engine ID is set). Back, Forward and Home move through the searches
 * made in this window.
 */
export function BrowserWindow() {
  const fromLink = useSyncExternalStore(neverChanges, sharedSearch, () => "");
  // Until the visitor does something, the history is just the shared search (if any).
  const [moved, setMoved] = useState<History | null>(null);
  const history = moved ?? (fromLink ? { entries: ["", fromLink], index: 1 } : START);
  const current = history.entries[history.index];
  const [draft, setDraft] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inWindow = Boolean(GOOGLE_CSE_ID);

  // Keep the address shareable: /browser/?q=<search>.
  useEffect(() => {
    if (!moved) return;
    window.history.replaceState(null, "", current ? `/browser/?q=${encodeURIComponent(current)}` : "/browser/");
  }, [moved, current]);

  function go(next: History) {
    setMoved(next);
    setDraft(null);
  }

  function search(text: string) {
    const query = cleanSearch(text);
    if (!query) {
      inputRef.current?.focus();
      return;
    }
    // No engine ID yet: Google shows the results in a new tab.
    if (!inWindow) window.open(googleSearchUrl(query), "_blank", "noopener,noreferrer");
    if (query === current) return go(history);
    go({ entries: [...history.entries.slice(0, history.index + 1), query], index: history.index + 1 });
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    search(draft ?? current);
  }

  const shownQuery = current ? gtaSearch(current) : "";

  return (
    <section
      aria-label="Browser window"
      data-browser-window
      className="browser-window flex flex-col overflow-hidden rounded-3xl border border-white/12 bg-surface shadow-[0_24px_70px_rgb(0_0_0/0.45)]"
    >
      {/* Title bar: the tab shows what this window is on. */}
      <div className="flex items-center gap-3 bg-black/55 px-4 pt-3">
        <span aria-hidden className="flex gap-1.5 pb-3">
          <i className="size-2.5 rounded-full bg-white/25" />
          <i className="size-2.5 rounded-full bg-white/25" />
          <i className="size-2.5 rounded-full bg-white/25" />
        </span>
        <p
          data-browser-tab
          className="flex max-w-[16rem] min-w-0 items-center gap-2 rounded-t-xl bg-surface px-3.5 py-2 text-[13px] font-semibold text-white"
        >
          <Search aria-hidden className="size-3.5 shrink-0 text-vice-pink" />
          <span className="truncate">{current ? shownQuery : "New tab"}</span>
        </p>
      </div>

      {/* Toolbar: back, forward, home and the Google search bar. */}
      <div className="flex items-center gap-1 border-b border-white/10 px-2 py-2 sm:gap-1.5 sm:px-3">
        <button
          type="button"
          aria-label="Back"
          disabled={history.index === 0}
          onClick={() => go({ ...history, index: history.index - 1 })}
          className={toolButton}
        >
          <ArrowLeft aria-hidden className="size-[18px]" />
        </button>
        <button
          type="button"
          aria-label="Forward"
          disabled={history.index >= history.entries.length - 1}
          onClick={() => go({ ...history, index: history.index + 1 })}
          className={`${toolButton} max-[479px]:hidden`}
        >
          <ArrowRight aria-hidden className="size-[18px]" />
        </button>
        <button
          type="button"
          aria-label="Start page"
          disabled={!current}
          onClick={() => go({ entries: [...history.entries.slice(0, history.index + 1), ""], index: history.index + 1 })}
          className={toolButton}
        >
          <House aria-hidden className="size-[18px]" />
        </button>
        <form role="search" aria-label="Google search for GTA 6" onSubmit={onSubmit} className="ml-1 flex min-w-0 flex-1 items-center gap-2">
          <label className="search-field-plain flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full border border-white/12 bg-black/50 px-3 focus-within:border-white/45 sm:px-4">
            <Search aria-hidden className="size-[18px] shrink-0 text-white/60" />
            <span className="sr-only">Search Google for GTA 6</span>
            <input
              ref={inputRef}
              type="search"
              name="q"
              value={draft ?? current}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={SEARCH_MAX_LENGTH}
              placeholder="Search Google for GTA 6"
              autoComplete="off"
              autoCapitalize="none"
              enterKeyHint="search"
              className="min-w-0 flex-1 bg-transparent text-base text-ellipsis text-white placeholder:text-white/50 focus-visible:outline-none md:text-[15px]"
            />
          </label>
          <button
            type="submit"
            className="tap-press hidden min-h-11 shrink-0 items-center rounded-full bg-vice-pink px-5 text-sm font-bold text-accent-ink hover:bg-white hover:text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:inline-flex"
          >
            Search
          </button>
        </form>
      </div>

      {/* The page inside the window (it takes all the height the window has). */}
      <div className="flex-1">
        {!current ? (
          <StartPage onSearch={search} />
        ) : inWindow ? (
          <GoogleResults query={shownQuery} />
        ) : (
          <OpenedOnGoogle query={current} />
        )}
      </div>
    </section>
  );
}

function StartPage({ onSearch }: { onSearch: (text: string) => void }) {
  return (
    <div className="mx-auto max-w-2xl px-5 py-10 sm:py-14">
      <h2 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-white sm:text-3xl">
        Search the web for GTA 6
      </h2>
      <p className="mt-2 max-w-prose text-[15px] leading-relaxed text-white/75">
        Type anything in the bar above. Every search is kept to Grand Theft Auto VI, and the results come from Google.
      </p>

      <h3 className="mt-8 text-sm font-bold text-white">Popular searches</h3>
      <ul className="mt-3 flex flex-wrap gap-2">
        {SUGGESTED_SEARCHES.map((text) => (
          <li key={text}>
            <button
              type="button"
              onClick={() => onSearch(text)}
              className="tap-press inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 px-4 text-sm font-semibold text-white transition-colors hover:border-white/45 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-white"
            >
              <Search aria-hidden className="size-3.5 text-white/60" />
              {text}
            </button>
          </li>
        ))}
      </ul>

      <h3 className="mt-8 text-sm font-bold text-white">Official pages</h3>
      <ul className="mt-3 divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10">
        {OFFICIAL_LINKS.map((link) => (
          <li key={link.href}>
            <a
              href={link.href}
              target="_blank"
              rel="noopener noreferrer"
              className="flex min-h-14 items-center gap-3 px-4 py-2.5 transition-colors hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold text-white">{link.label}</span>
                <span className="block truncate text-[13px] text-white/60">{link.host}</span>
              </span>
              <ExternalLink aria-hidden className="size-4 shrink-0 text-white/60" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Shown when results open on google.com (no Google engine ID set yet). */
function OpenedOnGoogle({ query }: { query: string }) {
  return (
    <div className="mx-auto max-w-2xl px-5 py-10 sm:py-14" role="status">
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
