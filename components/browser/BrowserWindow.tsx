"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, ExternalLink, Globe, House, Plus, Search, X } from "lucide-react";
import { GoogleResults } from "@/components/browser/GoogleResults";
import { PageView } from "@/components/browser/PageView";
import { pageHost, resultPageUrl, typedWebAddress } from "@/lib/browser-pages";
import {
  cleanSearch,
  GOOGLE_CSE_ID,
  googleSearchUrl,
  gtaSearch,
  SEARCH_MAX_LENGTH,
  SUGGESTED_SEARCHES,
} from "@/lib/browser-search";
import { SITE } from "@/lib/site";

/** Official places to start from. */
const OFFICIAL_LINKS = [
  { href: "https://www.rockstargames.com/VI", label: "Grand Theft Auto VI", host: "rockstargames.com" },
  { href: "https://www.rockstargames.com/newswire", label: "Rockstar Newswire", host: "rockstargames.com" },
  { href: "https://support.rockstargames.com/", label: "Rockstar Support", host: "support.rockstargames.com" },
] as const;

/** What a tab can be on: its start page, a search, or a page opened from the results. */
type Entry = { kind: "start" } | { kind: "search"; query: string } | { kind: "page"; url: string; title: string };
/** A tab has its own history (Back / Forward) and its own text in the search bar. */
type Tab = { id: number; entries: Entry[]; index: number; draft: string | null };
type Tabs = { tabs: Tab[]; activeId: number; nextId: number };

const MAX_TABS = 8;
const START: Entry = { kind: "start" };
const newTab = (id: number, entries: Entry[] = [START]): Tab => ({ id, entries, index: entries.length - 1, draft: null });

const neverChanges = () => () => {};
/** A search shared in the link (/browser/?q=...), read once the page is in the browser. */
const sharedSearch = () => cleanSearch(new URLSearchParams(window.location.search).get("q") ?? "");

/** The search a tab is showing, or the one behind the page it has open. */
function searchBehind(tab: Tab): string | null {
  for (let i = tab.index; i >= 0; i -= 1) {
    const entry = tab.entries[i];
    if (entry.kind === "search") return entry.query;
    if (entry.kind === "start") return null;
  }
  return null;
}

function tabTitle(tab: Tab): string {
  const entry = tab.entries[tab.index];
  if (entry.kind === "search") return gtaSearch(entry.query);
  if (entry.kind === "page") return entry.title || pageHost(entry.url);
  return "New tab";
}

const toolButton =
  "tap-press grid size-11 shrink-0 place-items-center rounded-full text-white transition-colors hover:bg-white/10 disabled:text-white/30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-white";

/**
 * A browser window inside the site, with tabs. Each tab has a Google search
 * kept to GTA 6; results show in the tab and open there too (videos play in
 * the tab; sites that refuse to be shown inside other websites say so). Back,
 * Forward and Start page move through the tab's own history.
 */
export function BrowserWindow() {
  const router = useRouter();
  const uid = useId();
  const fromLink = useSyncExternalStore(neverChanges, sharedSearch, () => "");
  // Until the visitor does something, there is one tab: the shared search (if any) or the start page.
  const [changed, setChanged] = useState<Tabs | null>(null);
  const state: Tabs =
    changed ?? { tabs: [newTab(1, fromLink ? [START, { kind: "search", query: fromLink }] : [START])], activeId: 1, nextId: 2 };
  const active = state.tabs.find((tab) => tab.id === state.activeId) ?? state.tabs[0];
  const entry = active.entries[active.index];
  const activeSearch = searchBehind(active);
  const inputRef = useRef<HTMLInputElement>(null);
  const stripRef = useRef<HTMLUListElement>(null);
  const inWindow = Boolean(GOOGLE_CSE_ID);
  const tabDomId = (id: number) => `${uid}-tab-${id}`;
  const panelDomId = (id: number) => `${uid}-panel-${id}`;

  // Keep the address shareable: /browser/?q=<the active tab's search>.
  useEffect(() => {
    if (!changed) return;
    window.history.replaceState(null, "", activeSearch ? `/browser/?q=${encodeURIComponent(activeSearch)}` : "/browser/");
  }, [changed, activeSearch]);

  // Keep the tab in front fully in view in the tab strip (it scrolls sideways when full).
  const tabCount = state.tabs.length;
  useEffect(() => {
    const strip = stripRef.current;
    const tab = strip?.querySelector<HTMLElement>("[data-active]");
    if (!strip || !tab) return;
    const left = tab.offsetLeft;
    const right = left + tab.offsetWidth;
    if (left < strip.scrollLeft) strip.scrollLeft = left;
    else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = right - strip.clientWidth;
  }, [state.activeId, tabCount]);

  const updateTab = (id: number, change: (tab: Tab) => Tab) =>
    setChanged({ ...state, tabs: state.tabs.map((tab) => (tab.id === id ? change(tab) : tab)) });
  /** Go somewhere new in a tab (anything after the current place is dropped, like a real browser). */
  const visit = (id: number, next: Entry) =>
    updateTab(id, (tab) => ({ ...tab, entries: [...tab.entries.slice(0, tab.index + 1), next], index: tab.index + 1, draft: null }));
  const step = (by: number) => updateTab(active.id, (tab) => ({ ...tab, index: tab.index + by, draft: null }));

  /** The bar works like a real browser's: a web address opens that site, anything else is a search. */
  function search(text: string) {
    const address = typedWebAddress(text);
    if (address) return openAddress(active.id, address, pageHost(address.href));
    const query = cleanSearch(text);
    if (!query) {
      inputRef.current?.focus();
      return;
    }
    // Engine turned off: Google shows the results in a new tab.
    if (!inWindow) window.open(googleSearchUrl(query), "_blank", "noopener,noreferrer");
    if (entry.kind === "search" && entry.query === query) return updateTab(active.id, (tab) => ({ ...tab, draft: null }));
    visit(active.id, { kind: "search", query });
  }

  /** Open a web address in a tab. Addresses on this site just go to that page. */
  function openAddress(tabId: number, target: URL, title: string) {
    const ownHosts = [SITE.domain, SITE.domain.replace(/^www\./, ""), window.location.hostname];
    if (ownHosts.includes(target.hostname)) {
      router.push(`${target.pathname}${target.search}${target.hash}`);
      return;
    }
    const tab = state.tabs.find((candidate) => candidate.id === tabId);
    const here = tab?.entries[tab.index];
    // Already on that page: nothing new to add to the history.
    if (here?.kind === "page" && here.url === target.href) return updateTab(tabId, (same) => ({ ...same, draft: null }));
    visit(tabId, { kind: "page", url: target.href, title });
  }

  /** Open a clicked link (a search result or an official page) in a tab. */
  function openPage(tabId: number, url: string, title: string) {
    const target = resultPageUrl(url);
    if (target) openAddress(tabId, target, title);
  }

  function addTab() {
    if (state.tabs.length >= MAX_TABS) return;
    setChanged({ tabs: [...state.tabs, newTab(state.nextId)], activeId: state.nextId, nextId: state.nextId + 1 });
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  function closeTab(id: number) {
    const at = state.tabs.findIndex((tab) => tab.id === id);
    const tabs = state.tabs.filter((tab) => tab.id !== id);
    // The window always has a tab: closing the last one leaves a fresh one.
    if (tabs.length === 0) return setChanged({ tabs: [newTab(state.nextId)], activeId: state.nextId, nextId: state.nextId + 1 });
    const activeId = id === state.activeId ? (tabs[at] ?? tabs[at - 1]).id : state.activeId;
    setChanged({ ...state, tabs, activeId });
    requestAnimationFrame(() => document.getElementById(tabDomId(activeId))?.focus());
  }

  function selectTab(id: number, focus = false) {
    setChanged({ ...state, activeId: id });
    if (focus) requestAnimationFrame(() => document.getElementById(tabDomId(id))?.focus());
  }

  // Arrow keys move between tabs; Delete closes the focused one.
  function onTabKeyDown(event: KeyboardEvent, id: number) {
    const at = state.tabs.findIndex((tab) => tab.id === id);
    const last = state.tabs.length - 1;
    const to =
      event.key === "ArrowRight" ? (at === last ? 0 : at + 1) : event.key === "ArrowLeft" ? (at === 0 ? last : at - 1) : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
    if (to !== -1) {
      event.preventDefault();
      selectTab(state.tabs[to].id, true);
    } else if (event.key === "Delete") {
      event.preventDefault();
      closeTab(id);
    }
  }

  // The bar shows where the tab is: the page's address, or the search.
  const barText = active.draft ?? (entry.kind === "page" ? entry.url : (activeSearch ?? ""));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    search(barText);
  }

  return (
    <section
      aria-label="Browser window"
      data-browser-window
      className="browser-window flex flex-col overflow-hidden rounded-3xl border border-white/12 bg-surface shadow-[0_24px_70px_rgb(0_0_0/0.45)]"
    >
      {/* Title bar: the tabs, and a button for a new one. */}
      <div className="flex items-end gap-2 bg-black/55 pt-2 pr-2 pl-4">
        <span aria-hidden className="flex gap-1.5 self-center pb-1 max-[419px]:hidden">
          <i className="size-2.5 rounded-full bg-white/25" />
          <i className="size-2.5 rounded-full bg-white/25" />
          <i className="size-2.5 rounded-full bg-white/25" />
        </span>
        {/* A plain list of buttons (each tab also has a close button, which an ARIA tablist may not contain). */}
        <ul ref={stripRef} aria-label="Browser tabs" className="browser-tabs relative flex min-w-0 items-end gap-1 overflow-x-auto">
          {state.tabs.map((tab) => {
            const selected = tab.id === active.id;
            const title = tabTitle(tab);
            const onPage = tab.entries[tab.index].kind === "page";
            return (
              <li
                key={tab.id}
                data-browser-tab
                data-active={selected ? "" : undefined}
                onAuxClick={(event) => {
                  // Middle-click closes a tab, as in a real browser.
                  if (event.button === 1) closeTab(tab.id);
                }}
                className={`flex h-11 w-48 max-w-[46vw] shrink-0 items-center rounded-t-xl transition-colors ${
                  selected ? "bg-surface text-white" : "text-white/70 hover:bg-white/[0.07] hover:text-white"
                }`}
              >
                <button
                  type="button"
                  id={tabDomId(tab.id)}
                  data-tab-button
                  aria-current={selected ? "true" : undefined}
                  aria-controls={panelDomId(tab.id)}
                  onClick={() => selectTab(tab.id)}
                  onKeyDown={(event) => onTabKeyDown(event, tab.id)}
                  className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-tl-xl pl-3.5 text-left text-[13px] font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
                >
                  {onPage ? (
                    <Globe aria-hidden className={`size-3.5 shrink-0 ${selected ? "text-vice-pink" : ""}`} />
                  ) : (
                    <Search aria-hidden className={`size-3.5 shrink-0 ${selected ? "text-vice-pink" : ""}`} />
                  )}
                  <span className="truncate">{title}</span>
                </button>
                <button
                  type="button"
                  aria-label={`Close tab: ${title}`}
                  onClick={() => closeTab(tab.id)}
                  className="grid size-11 shrink-0 place-items-center rounded-full text-white/60 hover:text-white focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-white"
                >
                  <span className="grid size-6 place-items-center rounded-full hover:bg-white/15">
                    <X aria-hidden className="size-3.5" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        <button
          type="button"
          aria-label="Open a new tab"
          title={state.tabs.length >= MAX_TABS ? `Up to ${MAX_TABS} tabs` : "Open a new tab"}
          disabled={state.tabs.length >= MAX_TABS}
          onClick={addTab}
          className={toolButton}
        >
          <Plus aria-hidden className="size-[18px]" />
        </button>
      </div>

      {/* Toolbar: back, forward, start page and the Google search bar (for the tab in front). */}
      <div className="flex items-center gap-1 border-b border-white/10 px-2 py-2 sm:gap-1.5 sm:px-3">
        <button type="button" aria-label="Back" disabled={active.index === 0} onClick={() => step(-1)} className={toolButton}>
          <ArrowLeft aria-hidden className="size-[18px]" />
        </button>
        <button
          type="button"
          aria-label="Forward"
          disabled={active.index >= active.entries.length - 1}
          onClick={() => step(1)}
          className={`${toolButton} max-[479px]:hidden`}
        >
          <ArrowRight aria-hidden className="size-[18px]" />
        </button>
        <button type="button" aria-label="Start page" disabled={entry.kind === "start"} onClick={() => visit(active.id, START)} className={toolButton}>
          <House aria-hidden className="size-[18px]" />
        </button>
        <form role="search" aria-label="Google search for GTA 6, or a web address" onSubmit={onSubmit} className="ml-1 flex min-w-0 flex-1 items-center gap-2">
          <label className="search-field-plain flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full border border-white/12 bg-black/50 px-3 focus-within:border-white/45 sm:px-4">
            <Search aria-hidden className="size-[18px] shrink-0 text-white/60" />
            <span className="sr-only">Search Google for GTA 6, or type a web address</span>
            <input
              ref={inputRef}
              type="search"
              name="q"
              value={barText}
              onChange={(event) => updateTab(active.id, (tab) => ({ ...tab, draft: event.target.value }))}
              maxLength={SEARCH_MAX_LENGTH}
              placeholder="Search Google or type a web address"
              autoComplete="off"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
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

      {/* Each tab keeps its page (results, video, site) while another tab is in front. */}
      {state.tabs.map((tab) => {
        const selected = tab.id === active.id;
        const at = tab.entries[tab.index];
        const query = searchBehind(tab);
        return (
          <div
            key={tab.id}
            id={panelDomId(tab.id)}
            data-tab-panel
            hidden={!selected}
            className={selected ? "flex min-h-0 flex-1 flex-col" : undefined}
          >
            {at.kind === "start" ? <StartPage onSearch={search} onOpen={inWindow ? (url, title) => openPage(tab.id, url, title) : null} /> : null}
            {/* The results stay in place under an opened page, so Back returns to them as they were. */}
            {inWindow && query ? (
              <GoogleResults query={gtaSearch(query)} hidden={at.kind !== "search"} onOpenPage={(url, title) => openPage(tab.id, url, title)} />
            ) : null}
            {!inWindow && at.kind === "search" ? <OpenedOnGoogle query={at.query} /> : null}
            {at.kind === "page" ? <PageView url={at.url} title={at.title} /> : null}
          </div>
        );
      })}
    </section>
  );
}

function StartPage({
  onSearch,
  onOpen,
}: {
  onSearch: (text: string) => void;
  /** Opens a link in this tab (null: links open on their own site in a new tab). */
  onOpen: ((url: string, title: string) => void) | null;
}) {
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
    </div>
  );
}

/** Shown when results open on google.com (the Google engine is turned off). */
function OpenedOnGoogle({ query }: { query: string }) {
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
