"use client";

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Clock,
  Copy,
  CopyPlus,
  ExternalLink,
  House,
  Maximize,
  Minimize,
  Plus,
  RotateCw,
  Search,
  Star,
  Undo2,
  X,
} from "lucide-react";
import { BrowserMenu, type MenuItem } from "@/components/browser/BrowserMenu";
import { GoogleResults } from "@/components/browser/GoogleResults";
import { BookmarksPage, HistoryPage } from "@/components/browser/LibraryPage";
import { PageView } from "@/components/browser/PageView";
import { OpenedOnGoogle, StartPage } from "@/components/browser/StartPage";
import { TabStrip } from "@/components/browser/TabStrip";
import { pageHost, resultPageUrl, typedWebAddress } from "@/lib/browser-pages";
import { cleanSearch, GOOGLE_CSE_ID, googleSearchUrl, gtaSearch, SEARCH_MAX_LENGTH } from "@/lib/browser-search";
import { isBookmarked, recordVisit, saveSession, toggleBookmark, useBookmarks, useSavedSession, type Place } from "@/lib/browser-store";
import {
  activeTab,
  closeOtherTabs,
  closeTab,
  currentEntry,
  duplicateTab,
  initialTabs,
  MAX_TABS,
  openTab,
  reload,
  reopenClosedTab,
  reorderTabs,
  searchBehind,
  select,
  setDraft,
  START,
  step,
  toSession,
  visit,
  type Entry,
  type Tabs,
} from "@/lib/browser-tabs";
import { SITE } from "@/lib/site";
import { usePresentValue } from "@/lib/use-presence";

const neverChanges = () => () => {};
/** A search shared in the link (/browser/?q=...), read once the page is in the browser. */
const sharedSearch = () => cleanSearch(new URLSearchParams(window.location.search).get("q") ?? "");
const canFullscreen = () => document.fullscreenEnabled === true;
const watchFullscreen = (listener: () => void) => {
  document.addEventListener("fullscreenchange", listener);
  return () => document.removeEventListener("fullscreenchange", listener);
};
const isFullscreen = () => document.fullscreenElement?.hasAttribute("data-browser-window") === true;

const toolButton =
  "tap-press grid size-11 shrink-0 place-items-center rounded-full text-white transition-colors hover:bg-white/10 disabled:text-white/30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-white";

/**
 * A browser window inside the site. Tabs (drag to reorder), a bar that takes
 * a Google search kept to GTA 6 or a web address, Back / Forward / Reload /
 * Start page, bookmarks, history, and a menu with the rest. Results and sites
 * open inside the tab; the tabs are remembered on this device.
 */
export function BrowserWindow() {
  const router = useRouter();
  const uid = useId();
  const fromLink = useSyncExternalStore(neverChanges, sharedSearch, () => "");
  const saved = useSavedSession();
  // Until the visitor does something, the window is the saved tabs (plus a search shared in the link).
  const [changed, setChanged] = useState<Tabs | null>(null);
  const opening = useMemo(() => initialTabs(saved, fromLink), [saved, fromLink]);
  const state = changed ?? opening;
  const active = activeTab(state);
  const entry = currentEntry(active);
  const activeSearch = searchBehind(active);
  const bookmarks = useBookmarks();
  const inputRef = useRef<HTMLInputElement>(null);
  const windowRef = useRef<HTMLElement>(null);
  const inWindow = Boolean(GOOGLE_CSE_ID);
  const fullscreenAvailable = useSyncExternalStore(neverChanges, canFullscreen, () => false);
  const fullscreen = useSyncExternalStore(watchFullscreen, isFullscreen, () => false);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeView = usePresentValue(notice);
  const tabDomId = (id: number) => `${uid}-tab-${id}`;
  const panelDomId = (id: number) => `${uid}-panel-${id}`;

  // A tab's page is only loaded once the tab has been in front (restored tabs stay light until opened).
  // Counted from when the saved tabs are known, not from the placeholder tab shown before that.
  const inBrowser = useSyncExternalStore(neverChanges, () => true, () => false);
  const [seen, setSeen] = useState<number[]>([]);
  if (inBrowser && !seen.includes(active.id)) setSeen([...seen, active.id]);

  // Remember the tabs on this device, and keep the address shareable: /browser/?q=<the search in front>.
  useEffect(() => {
    if (!changed) return;
    saveSession(toSession(changed));
    window.history.replaceState(null, "", activeSearch ? `/browser/?q=${encodeURIComponent(activeSearch)}` : "/browser/");
  }, [changed, activeSearch]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2200);
    return () => window.clearTimeout(timer);
  }, [notice]);

  /** Go somewhere in a tab, and note it in the history. */
  function go(tabId: number, next: Entry) {
    setChanged(visit(state, tabId, next));
    if (next.kind === "search" || next.kind === "page") recordVisit(next);
  }

  /** Open a web address in a tab. Addresses on this site just go to that page. */
  function openAddress(tabId: number, target: URL, title: string) {
    const ownHosts = [SITE.domain, SITE.domain.replace(/^www\./, ""), window.location.hostname];
    if (ownHosts.includes(target.hostname)) {
      router.push(`${target.pathname}${target.search}${target.hash}`);
      return;
    }
    go(tabId, { kind: "page", url: target.href, title });
  }

  /** Open a clicked link (a search result, a bookmark, an official page) in a tab. */
  function openPage(tabId: number, url: string, title: string) {
    const target = resultPageUrl(url);
    if (target) openAddress(tabId, target, title);
  }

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
    go(active.id, { kind: "search", query });
  }

  const openPlace = (place: Place) => (place.kind === "search" ? search(place.query) : openPage(active.id, place.url, place.title));

  function addTab() {
    const next = openTab(state);
    if (!next) return;
    setChanged(next);
    requestAnimationFrame(() => inputRef.current?.focus());
  }

  // The bar shows where the tab is: the page's address, or the search.
  const barText = active.draft ?? (entry.kind === "page" ? entry.url : (activeSearch ?? ""));

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    search(barText);
  }

  // The star: what the tab is on (a search or a page) can be bookmarked.
  const place = entry.kind === "search" || entry.kind === "page" ? entry : null;
  const starred = place ? isBookmarked(bookmarks, place) : false;
  function toggleStar() {
    if (!place) return;
    setNotice(toggleBookmark(place) ? "Bookmarked" : "Bookmark removed");
  }

  async function copyLink() {
    const link = entry.kind === "page" ? entry.url : `${window.location.origin}/browser/?q=${encodeURIComponent(activeSearch ?? "")}`;
    try {
      await navigator.clipboard.writeText(link);
      setNotice("Link copied");
    } catch {
      setNotice("Could not copy the link");
    }
  }

  function toggleFullscreen() {
    if (fullscreen) void document.exitFullscreen().catch(() => {});
    else void windowRef.current?.requestFullscreen().catch(() => setNotice("Full screen is not available here"));
  }

  const reopened = reopenClosedTab(state);
  const duplicated = duplicateTab(state, active.id);
  const menu: MenuItem[] = [
    { kind: "action", label: "New tab", icon: <Plus className="size-4" />, onSelect: addTab, disabled: state.tabs.length >= MAX_TABS },
    { kind: "action", label: "Reopen closed tab", icon: <Undo2 className="size-4" />, onSelect: () => reopened && setChanged(reopened), disabled: !reopened },
    { kind: "action", label: "Duplicate tab", icon: <CopyPlus className="size-4" />, onSelect: () => duplicated && setChanged(duplicated), disabled: !duplicated },
    { kind: "action", label: "Close other tabs", icon: <X className="size-4" />, onSelect: () => setChanged(closeOtherTabs(state, active.id)), disabled: state.tabs.length < 2 },
    { kind: "divider" },
    { kind: "action", label: "Reload", icon: <RotateCw className="size-4" />, onSelect: () => setChanged(reload(state, active.id)), disabled: entry.kind !== "search" && entry.kind !== "page" },
    { kind: "action", label: starred ? "Remove bookmark" : "Bookmark this page", icon: <Star className="size-4" />, onSelect: toggleStar, disabled: !place },
    { kind: "action", label: "Bookmarks", icon: <Bookmark className="size-4" />, onSelect: () => go(active.id, { kind: "bookmarks" }) },
    { kind: "action", label: "History", icon: <Clock className="size-4" />, onSelect: () => go(active.id, { kind: "history" }) },
    { kind: "divider" },
    { kind: "action", label: "Copy link", icon: <Copy className="size-4" />, onSelect: () => void copyLink(), disabled: !place },
    ...(entry.kind === "page" ? [{ kind: "link", label: "Open in a new browser tab", icon: <ExternalLink className="size-4" />, href: entry.url } as const] : []),
    ...(fullscreenAvailable
      ? [
          {
            kind: "action",
            label: fullscreen ? "Exit full screen" : "Full screen",
            icon: fullscreen ? <Minimize className="size-4" /> : <Maximize className="size-4" />,
            onSelect: toggleFullscreen,
          } as const,
        ]
      : []),
  ];

  return (
    <section
      ref={windowRef}
      aria-label="Browser window"
      data-browser-window
      className="browser-window docked-window relative flex flex-col overflow-hidden rounded-3xl border border-white/12 bg-surface shadow-[0_24px_70px_rgb(0_0_0/0.45)]"
    >
      {/* Title bar: the tabs, and a button for a new one. */}
      <div className="flex shrink-0 items-end gap-2 bg-black/55 pt-2 pr-2 pl-4">
        <span aria-hidden className="flex gap-1.5 self-center pb-1 max-[419px]:hidden">
          <i className="size-2.5 rounded-full bg-white/25" />
          <i className="size-2.5 rounded-full bg-white/25" />
          <i className="size-2.5 rounded-full bg-white/25" />
        </span>
        <TabStrip
          tabs={state.tabs}
          activeId={active.id}
          tabDomId={tabDomId}
          panelDomId={panelDomId}
          onSelect={(id) => setChanged(select(state, id))}
          onClose={(id) => setChanged(closeTab(state, id))}
          onAdd={addTab}
          onReorder={(order) => setChanged(reorderTabs(state, order))}
        />
      </div>

      {/* Toolbar (for the tab in front): back, forward, reload, start page, the bar, the star and the menu. */}
      <div className="relative z-30 flex shrink-0 items-center gap-1 border-b border-white/10 px-2 py-2 sm:gap-1.5 sm:px-3">
        <button type="button" aria-label="Back" disabled={active.index === 0} onClick={() => setChanged(step(state, active.id, -1))} className={toolButton}>
          <ArrowLeft aria-hidden className="size-[18px]" />
        </button>
        <button
          type="button"
          aria-label="Forward"
          disabled={active.index >= active.entries.length - 1}
          onClick={() => setChanged(step(state, active.id, 1))}
          className={`${toolButton} max-[479px]:hidden`}
        >
          <ArrowRight aria-hidden className="size-[18px]" />
        </button>
        <button
          type="button"
          aria-label="Reload"
          disabled={entry.kind !== "search" && entry.kind !== "page"}
          onClick={() => setChanged(reload(state, active.id))}
          className={`${toolButton} max-sm:hidden`}
        >
          <RotateCw aria-hidden className="size-[17px]" />
        </button>
        <button type="button" aria-label="Start page" disabled={entry.kind === "start"} onClick={() => go(active.id, START)} className={toolButton}>
          <House aria-hidden className="size-[18px]" />
        </button>
        <form role="search" aria-label="Google search for GTA 6, or a web address" onSubmit={onSubmit} className="ml-1 flex min-w-0 flex-1 items-center gap-1.5">
          <label className="search-field-plain flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-full border border-white/12 bg-black/50 px-3 focus-within:border-white/45 sm:px-4">
            <Search aria-hidden className="size-[18px] shrink-0 text-white/60" />
            <span className="sr-only">Search Google for GTA 6, or type a web address</span>
            <input
              ref={inputRef}
              type="search"
              name="q"
              value={barText}
              onChange={(event) => setChanged(setDraft(state, active.id, event.target.value))}
              onKeyDown={(event) => {
                // Escape puts the bar back to where the tab is.
                if (event.key === "Escape" && active.draft !== null) setChanged(setDraft(state, active.id, null));
              }}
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
            type="button"
            aria-label={starred ? "Remove bookmark" : "Bookmark this page"}
            aria-pressed={starred}
            disabled={!place}
            onClick={toggleStar}
            className={`${toolButton} max-sm:hidden ${starred ? "text-vice-pink" : ""}`}
          >
            <Star aria-hidden className="size-[18px]" fill={starred ? "currentColor" : "none"} />
          </button>
          <button
            type="submit"
            className="tap-press hidden min-h-11 shrink-0 items-center rounded-full bg-vice-pink px-5 text-sm font-bold text-accent-ink hover:bg-white hover:text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:inline-flex"
          >
            Search
          </button>
        </form>
        <BrowserMenu items={menu} />
      </div>

      {/* Each tab keeps its page (results, video, site), and its place on it, while another tab is in front. */}
      <div className="relative min-h-0 flex-1">
        {state.tabs.map((tab) => {
          const selected = tab.id === active.id;
          const at = currentEntry(tab);
          const query = searchBehind(tab);
          const scroller = "absolute inset-0 overflow-y-auto overscroll-contain";
          return (
            <div
              key={tab.id}
              id={panelDomId(tab.id)}
              data-tab-panel
              data-active={selected ? "" : undefined}
              inert={!selected}
              className={`absolute inset-0 ${selected ? "" : "invisible"}`}
            >
              {!selected && !seen.includes(tab.id) ? null : (
                <>
                  {/* The results stay in place under an opened page, so Back returns to them as they were. */}
                  {inWindow && query ? (
                    <div className={`${scroller} ${at.kind === "search" ? "" : "invisible"}`} inert={at.kind !== "search"}>
                      <GoogleResults query={gtaSearch(query)} reloads={tab.reloads} onOpenPage={(url, title) => openPage(tab.id, url, title)} />
                    </div>
                  ) : null}
                  {at.kind === "start" || at.kind === "bookmarks" || at.kind === "history" || (!inWindow && at.kind === "search") ? (
                    <div key={tab.index} className={scroller}>
                      {at.kind === "start" ? (
                        <StartPage
                          onSearch={search}
                          onOpen={inWindow ? (url, title) => openPage(tab.id, url, title) : null}
                          onShowBookmarks={() => go(tab.id, { kind: "bookmarks" })}
                          onShowHistory={() => go(tab.id, { kind: "history" })}
                        />
                      ) : at.kind === "bookmarks" ? (
                        <BookmarksPage onOpen={openPlace} />
                      ) : at.kind === "history" ? (
                        <HistoryPage onOpen={openPlace} />
                      ) : at.kind === "search" ? (
                        <OpenedOnGoogle query={at.query} />
                      ) : null}
                    </div>
                  ) : null}
                  {at.kind === "page" ? <PageView url={at.url} title={at.title} reloads={tab.reloads} /> : null}
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Short confirmations ("Bookmarked", "Link copied"). */}
      <div className="pointer-events-none absolute inset-x-0 bottom-4 z-40 flex justify-center px-4" role="status" aria-live="polite">
        {noticeView.item ? (
          <p data-state={noticeView.state} className="fx fx-rise rounded-full bg-white px-4 py-2 text-sm font-bold text-black shadow-[0_10px_30px_rgb(0_0_0/0.5)]">
            {noticeView.item}
          </p>
        ) : null}
      </div>
    </section>
  );
}
