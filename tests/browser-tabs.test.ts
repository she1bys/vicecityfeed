import test from "node:test";
import assert from "node:assert/strict";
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
  step,
  tabTitle,
  toSession,
  visit,
  type Entry,
  type Tabs,
} from "../lib/browser-tabs";

const search = (query: string): Entry => ({ kind: "search", query });
const page = (url: string, title = "A page"): Entry => ({ kind: "page", url, title });
const titles = (state: Tabs) => state.tabs.map(tabTitle);
const fresh = () => initialTabs(null, "");

test("a tab has its own history: visit, back, forward", () => {
  let state = fresh();
  const id = state.activeId;
  state = visit(state, id, search("map"));
  state = visit(state, id, page("https://example.com/a", "Example"));
  assert.equal(tabTitle(activeTab(state)), "Example");
  // The search stays behind the page (so the results can be kept under it).
  assert.equal(searchBehind(activeTab(state)), "map");
  state = step(state, id, -1);
  assert.deepEqual(currentEntry(activeTab(state)), search("map"));
  // Going somewhere new drops what was ahead.
  state = visit(state, id, search("cars"));
  assert.equal(activeTab(state).entries.length, 3);
  state = step(state, id, 5);
  assert.deepEqual(currentEntry(activeTab(state)), search("cars"));
  state = step(state, id, -9);
  assert.equal(currentEntry(activeTab(state)).kind, "start");
  // Visiting where you already are adds nothing.
  state = visit(state, id, { kind: "start" });
  assert.equal(activeTab(state).entries.length, 3);
});

test("the browser's own pages have no search behind them", () => {
  let state = visit(fresh(), 1, search("map"));
  state = visit(state, 1, { kind: "history" });
  assert.equal(searchBehind(activeTab(state)), null);
  assert.equal(tabTitle(activeTab(state)), "History");
});

test("tabs open at the end, up to the limit, and close onto their neighbour", () => {
  let state = visit(fresh(), 1, search("one"));
  for (const query of ["two", "three"]) state = visit(openTab(state)!, openTab(state)!.activeId, search(query));
  assert.deepEqual(titles(state), ["one GTA 6", "two GTA 6", "three GTA 6"]);
  // Closing the tab in front shows the one to its right; at the end, the one to its left.
  state = select(state, state.tabs[1].id);
  state = closeTab(state, state.activeId);
  assert.equal(tabTitle(activeTab(state)), "three GTA 6");
  state = closeTab(state, state.activeId);
  assert.equal(tabTitle(activeTab(state)), "one GTA 6");
  // Closing the last tab leaves a fresh one.
  state = closeTab(state, state.activeId);
  assert.deepEqual(titles(state), ["New tab"]);
  let full = fresh();
  while (full.tabs.length < MAX_TABS) full = openTab(full)!;
  assert.equal(openTab(full), null);
  assert.equal(duplicateTab(full, full.activeId), null);
});

test("reopen closed tab brings it back where it was, with its history", () => {
  let state = visit(fresh(), 1, search("one"));
  state = visit(openTab(state)!, 2, search("two"));
  state = visit(state, 2, page("https://example.com/two", "Two"));
  state = openTab(state)!;
  state = closeTab(state, 2);
  assert.deepEqual(titles(state), ["one GTA 6", "New tab"]);
  state = reopenClosedTab(state)!;
  assert.deepEqual(titles(state), ["one GTA 6", "Two", "New tab"]);
  assert.equal(tabTitle(activeTab(state)), "Two");
  assert.equal(activeTab(state).entries.length, 3);
  // Nothing more to reopen; an untouched "New tab" is not kept.
  assert.equal(reopenClosedTab(state), null);
  state = closeTab(state, state.tabs[2].id);
  assert.equal(reopenClosedTab(state), null);
});

test("duplicate, close others, reorder and reload", () => {
  let state = visit(fresh(), 1, search("one"));
  state = visit(openTab(state)!, 2, search("two"));
  state = duplicateTab(state, 1)!;
  assert.deepEqual(titles(state), ["one GTA 6", "one GTA 6", "two GTA 6"]);
  assert.equal(state.activeId, state.tabs[1].id);
  // Drag the last tab to the front.
  const order = [state.tabs[2].id, state.tabs[0].id, state.tabs[1].id];
  state = reorderTabs(state, order);
  assert.deepEqual(titles(state), ["two GTA 6", "one GTA 6", "one GTA 6"]);
  assert.deepEqual(reorderTabs(state, [1, 2]).tabs, state.tabs);
  assert.equal(reload(state, state.activeId).tabs.find((tab) => tab.id === state.activeId)!.reloads, 1);
  state = closeOtherTabs(state, state.tabs[0].id);
  assert.deepEqual(titles(state), ["two GTA 6"]);
  // The closed ones can come back.
  assert.equal(reopenClosedTab(state)!.tabs.length, 2);
});

test("tabs are saved and restored; a shared search opens in front", () => {
  let state = visit(fresh(), 1, search("one"));
  state = visit(openTab(state)!, 2, page("https://example.com/", "Example"));
  state = select(state, 1);
  const saved = toSession(state);
  const restored = initialTabs(saved, "");
  assert.deepEqual(titles(restored), ["one GTA 6", "Example"]);
  assert.equal(tabTitle(activeTab(restored)), "one GTA 6");
  // A link to a search: a new tab in front, unless the tab in front is already on it.
  const linked = initialTabs(saved, "trailer 3");
  assert.deepEqual(titles(linked), ["one GTA 6", "Example", "trailer 3 GTA 6"]);
  assert.equal(tabTitle(activeTab(linked)), "trailer 3 GTA 6");
  assert.deepEqual(titles(initialTabs(saved, "one")), ["one GTA 6", "Example"]);
  // No saved tabs: the shared search goes in the first tab.
  assert.deepEqual(titles(initialTabs(null, "map")), ["map GTA 6"]);
  assert.equal(initialTabs(null, "map").tabs[0].entries.length, 2);
  // Broken saved data falls back to a fresh window.
  assert.deepEqual(titles(initialTabs({ tabs: [], active: 4 }, "")), ["New tab"]);
});
