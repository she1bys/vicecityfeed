import { pageHost } from "./browser-pages";
import { cleanSearch, gtaSearch } from "./browser-search";

/**
 * The Browser window's tabs, as plain data and pure functions (no React), so
 * every move (open, close, reorder, back, forward...) is easy to test.
 */

/** What a tab can be on. "bookmarks" and "history" are the browser's own pages. */
export type Entry =
  | { kind: "start" }
  | { kind: "search"; query: string }
  | { kind: "page"; url: string; title: string }
  | { kind: "bookmarks" }
  | { kind: "history" };

export type Tab = {
  id: number;
  /** The tab's own history; `index` is where it is now (Back / Forward move it). */
  entries: Entry[];
  index: number;
  /** Text being typed in the bar, until it is submitted. */
  draft: string | null;
  /** Goes up with each Reload, so the page in the tab loads again. */
  reloads: number;
};

export type Tabs = {
  tabs: Tab[];
  activeId: number;
  nextId: number;
  /** Recently closed tabs, newest last ("Reopen closed tab"). */
  closed: { tab: Tab; at: number }[];
};

export const MAX_TABS = 8;
const MAX_ENTRIES = 50;
const MAX_CLOSED = 10;

export const START: Entry = { kind: "start" };

export function makeTab(id: number, entries: Entry[] = [START], index = entries.length - 1): Tab {
  return { id, entries, index, draft: null, reloads: 0 };
}

export const currentEntry = (tab: Tab): Entry => tab.entries[tab.index] ?? START;
export const activeTab = (state: Tabs): Tab => state.tabs.find((tab) => tab.id === state.activeId) ?? state.tabs[0];

/** The search a tab is showing, or the one behind the page it has open. */
export function searchBehind(tab: Tab): string | null {
  for (let i = tab.index; i >= 0; i -= 1) {
    const entry = tab.entries[i];
    if (entry.kind === "search") return entry.query;
    if (entry.kind !== "page") return null;
  }
  return null;
}

export function entryTitle(entry: Entry): string {
  if (entry.kind === "search") return gtaSearch(entry.query);
  if (entry.kind === "page") return entry.title || pageHost(entry.url);
  if (entry.kind === "bookmarks") return "Bookmarks";
  if (entry.kind === "history") return "History";
  return "New tab";
}
export const tabTitle = (tab: Tab): string => entryTitle(currentEntry(tab));

const sameEntry = (a: Entry, b: Entry) =>
  a.kind === b.kind &&
  (a.kind === "search" ? a.query === (b as typeof a).query : a.kind === "page" ? a.url === (b as typeof a).url : true);

const mapTab = (state: Tabs, id: number, change: (tab: Tab) => Tab): Tabs => ({
  ...state,
  tabs: state.tabs.map((tab) => (tab.id === id ? change(tab) : tab)),
});

/** Go somewhere new in a tab. Anything after the current place is dropped, like a real browser. */
export function visit(state: Tabs, id: number, entry: Entry): Tabs {
  return mapTab(state, id, (tab) => {
    // Already there: nothing new for the history.
    if (sameEntry(currentEntry(tab), entry)) return { ...tab, draft: null };
    const entries = [...tab.entries.slice(0, tab.index + 1), entry].slice(-MAX_ENTRIES);
    return { ...tab, entries, index: entries.length - 1, draft: null };
  });
}

/** Back (-1) or Forward (+1) in a tab's history. */
export function step(state: Tabs, id: number, by: number): Tabs {
  return mapTab(state, id, (tab) => ({ ...tab, index: Math.min(tab.entries.length - 1, Math.max(0, tab.index + by)), draft: null }));
}

export const setDraft = (state: Tabs, id: number, draft: string | null): Tabs => mapTab(state, id, (tab) => ({ ...tab, draft }));
export const reload = (state: Tabs, id: number): Tabs => mapTab(state, id, (tab) => ({ ...tab, reloads: tab.reloads + 1, draft: null }));
export const select = (state: Tabs, id: number): Tabs => (state.tabs.some((tab) => tab.id === id) ? { ...state, activeId: id } : state);

/** A new tab at the end, in front. Null when the window is full. */
export function openTab(state: Tabs, entries: Entry[] = [START]): Tabs | null {
  if (state.tabs.length >= MAX_TABS) return null;
  return { ...state, tabs: [...state.tabs, makeTab(state.nextId, entries)], activeId: state.nextId, nextId: state.nextId + 1 };
}

/** A copy of a tab (with its history) right after it, in front. */
export function duplicateTab(state: Tabs, id: number): Tabs | null {
  const at = state.tabs.findIndex((tab) => tab.id === id);
  if (at === -1 || state.tabs.length >= MAX_TABS) return null;
  const copy = makeTab(state.nextId, state.tabs[at].entries, state.tabs[at].index);
  return { ...state, tabs: [...state.tabs.slice(0, at + 1), copy, ...state.tabs.slice(at + 1)], activeId: copy.id, nextId: state.nextId + 1 };
}

/** Closed tabs worth bringing back (an untouched "New tab" is not), with where each one was. */
const remember = (state: Tabs, closing: Tab[]) =>
  [
    ...state.closed,
    ...closing
      .filter((tab) => tab.entries.length > 1 || currentEntry(tab).kind !== "start")
      .map((tab) => ({ tab, at: state.tabs.indexOf(tab) })),
  ].slice(-MAX_CLOSED);

/** Close a tab. The window always keeps one: closing the last leaves a fresh tab. */
export function closeTab(state: Tabs, id: number): Tabs {
  const at = state.tabs.findIndex((tab) => tab.id === id);
  if (at === -1) return state;
  const tabs = state.tabs.filter((tab) => tab.id !== id);
  const closed = remember(state, [state.tabs[at]]);
  if (tabs.length === 0) {
    return { tabs: [makeTab(state.nextId)], activeId: state.nextId, nextId: state.nextId + 1, closed };
  }
  // The neighbour on the right comes to the front (or the left one at the end).
  const activeId = id === state.activeId ? (tabs[at] ?? tabs[at - 1]).id : state.activeId;
  return { ...state, tabs, activeId, closed };
}

export function closeOtherTabs(state: Tabs, id: number): Tabs {
  const keep = state.tabs.find((tab) => tab.id === id);
  if (!keep) return state;
  return { ...state, tabs: [keep], activeId: id, closed: remember(state, state.tabs.filter((tab) => tab.id !== id)) };
}

/** Bring back the most recently closed tab, where it was. Null if there is none (or no room). */
export function reopenClosedTab(state: Tabs): Tabs | null {
  const last = state.closed.at(-1);
  if (!last || state.tabs.length >= MAX_TABS) return null;
  const tab = { ...last.tab, id: state.nextId, draft: null };
  const at = Math.min(last.at, state.tabs.length);
  return {
    tabs: [...state.tabs.slice(0, at), tab, ...state.tabs.slice(at)],
    activeId: tab.id,
    nextId: state.nextId + 1,
    closed: state.closed.slice(0, -1),
  };
}

/** The tabs in a new order (drag to reorder). Unknown or missing tabs are ignored. */
export function reorderTabs(state: Tabs, order: number[]): Tabs {
  const byId = new Map(state.tabs.map((tab) => [tab.id, tab]));
  const tabs = order.map((id) => byId.get(id)).filter((tab): tab is Tab => Boolean(tab));
  return tabs.length === state.tabs.length ? { ...state, tabs } : state;
}

/** What is saved between visits: each tab's history and which tab was in front. */
export type SavedSession = { tabs: { entries: Entry[]; index: number }[]; active: number };

export function toSession(state: Tabs): SavedSession {
  return {
    tabs: state.tabs.map((tab) => ({ entries: tab.entries, index: tab.index })),
    active: Math.max(0, state.tabs.findIndex((tab) => tab.id === state.activeId)),
  };
}

/**
 * The window as it opens: the saved tabs (if any), plus a search shared in the
 * page's link (/browser/?q=...), which opens in front in its own tab unless
 * the tab in front is already on it.
 */
export function initialTabs(saved: SavedSession | null, sharedQuery: string): Tabs {
  const restored = (saved?.tabs ?? [])
    .filter((tab) => tab.entries.length > 0)
    .slice(0, MAX_TABS)
    .map((tab, i) => makeTab(i + 1, tab.entries.slice(-MAX_ENTRIES), Math.min(tab.entries.length - 1, Math.max(0, tab.index))));
  let state: Tabs = restored.length
    ? { tabs: restored, activeId: restored[Math.min(restored.length - 1, Math.max(0, saved?.active ?? 0))].id, nextId: restored.length + 1, closed: [] }
    : { tabs: [makeTab(1)], activeId: 1, nextId: 2, closed: [] };
  const query = cleanSearch(sharedQuery);
  if (!query) return state;
  const front = activeTab(state);
  if (searchBehind(front) === query) return state;
  // An untouched start page takes the search; otherwise it gets a tab of its own.
  if (front.entries.length === 1 && currentEntry(front).kind === "start") return visit(state, front.id, { kind: "search", query });
  state = openTab(state, [START, { kind: "search", query }]) ?? visit(state, front.id, { kind: "search", query });
  return state;
}
