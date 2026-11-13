"use client";

import { useEffect, type KeyboardEvent } from "react";
import { Bookmark, Clock, Globe, Plus, Search, X } from "lucide-react";
import { currentEntry, MAX_TABS, tabTitle, type Tab } from "@/lib/browser-tabs";
import { useDragReorder } from "@/lib/use-drag-reorder";

const ICONS = { start: Search, search: Search, page: Globe, bookmarks: Bookmark, history: Clock } as const;

/**
 * The window's tabs. Click one to bring it to the front, drag it left or
 * right to move it (press and hold on touch screens), close it with its X or
 * a middle-click. Keyboard: arrow keys switch tabs, Shift + arrow moves the
 * tab, Delete closes it.
 */
export function TabStrip({
  tabs,
  activeId,
  tabDomId,
  panelDomId,
  onSelect,
  onClose,
  onAdd,
  onReorder,
}: {
  tabs: Tab[];
  activeId: number;
  tabDomId: (id: number) => string;
  panelDomId: (id: number) => string;
  onSelect: (id: number) => void;
  onClose: (id: number) => void;
  onAdd: () => void;
  onReorder: (order: number[]) => void;
}) {
  const { listRef, liftedKey, settlingKey, announcement, startDrag, onGripKeyDown, liftStyle } = useDragReorder({
    items: tabs,
    keyOf: (tab) => String(tab.id),
    onChange: (next) => onReorder(next.map((tab) => tab.id)),
    axis: "x",
    noun: "Tab",
  });

  // Keep the tab in front fully in view (the strip scrolls sideways when full).
  const count = tabs.length;
  useEffect(() => {
    const strip = listRef.current;
    const tab = strip?.querySelector<HTMLElement>("[data-active]");
    if (!strip || !tab) return;
    const left = tab.offsetLeft;
    const right = left + tab.offsetWidth;
    if (left < strip.scrollLeft) strip.scrollLeft = left;
    else if (right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = right - strip.clientWidth;
  }, [listRef, activeId, count]);

  const focusTab = (id: number) => requestAnimationFrame(() => document.getElementById(tabDomId(id))?.focus());

  function onKeyDown(event: KeyboardEvent<HTMLElement>, id: number, index: number) {
    if (event.shiftKey && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
      // Shift + arrow moves the tab itself.
      onGripKeyDown(event, index);
      return;
    }
    const last = tabs.length - 1;
    const to =
      event.key === "ArrowRight" ? (index === last ? 0 : index + 1) : event.key === "ArrowLeft" ? (index === 0 ? last : index - 1) : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
    if (to !== -1) {
      event.preventDefault();
      onSelect(tabs[to].id);
      focusTab(tabs[to].id);
    } else if (event.key === "Delete") {
      event.preventDefault();
      const neighbour = tabs[index + 1] ?? tabs[index - 1];
      onClose(id);
      if (neighbour) focusTab(neighbour.id);
    }
  }

  return (
    <>
      {/* A plain list of buttons (each tab also has a close button, which an ARIA tablist may not contain). */}
      <ul
        ref={listRef}
        aria-label="Browser tabs"
        data-dragging={liftedKey ? "" : undefined}
        className="browser-tabs relative flex min-w-0 items-end gap-1 overflow-x-auto"
      >
        {tabs.map((tab, index) => {
          const selected = tab.id === activeId;
          const title = tabTitle(tab);
          const Icon = ICONS[currentEntry(tab).kind];
          const key = String(tab.id);
          const lifted = liftedKey === key;
          return (
            <li
              key={tab.id}
              data-browser-tab
              data-reorder-key={key}
              data-active={selected ? "" : undefined}
              data-lifted={lifted ? "" : undefined}
              style={liftStyle(key, index)}
              onPointerDown={(event) => {
                // With a mouse, pressing a tab brings it to the front at once (so a dragged tab is the one in front).
                if (event.pointerType === "mouse" && event.button === 0 && !(event.target as Element).closest("[data-reorder-ignore]")) onSelect(tab.id);
                startDrag(event, key);
              }}
              onAuxClick={(event) => {
                // Middle-click closes a tab, as in a real browser.
                if (event.button === 1) onClose(tab.id);
              }}
              className={`browser-tab flex h-11 w-48 max-w-[46vw] shrink-0 items-center rounded-t-xl select-none ${
                selected ? "bg-surface text-white" : "text-white/70 hover:bg-white/[0.07] hover:text-white"
              } ${lifted ? "z-20 bg-raised shadow-[0_10px_26px_rgb(0_0_0/0.55)]" : settlingKey === key ? "z-10" : ""}`}
            >
              <button
                type="button"
                id={tabDomId(tab.id)}
                data-tab-button
                data-reorder-grip
                aria-current={selected ? "true" : undefined}
                aria-controls={panelDomId(tab.id)}
                aria-keyshortcuts="Shift+ArrowLeft Shift+ArrowRight Delete"
                onClick={() => onSelect(tab.id)}
                onKeyDown={(event) => onKeyDown(event, tab.id, index)}
                className="flex h-full min-w-0 flex-1 items-center gap-2 rounded-tl-xl pl-3.5 text-left text-[13px] font-semibold focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
              >
                <Icon aria-hidden className={`size-3.5 shrink-0 ${selected ? "text-vice-pink" : ""}`} />
                <span className="truncate">{title}</span>
              </button>
              <button
                type="button"
                data-reorder-ignore
                aria-label={`Close tab: ${title}`}
                onClick={() => onClose(tab.id)}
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
        title={tabs.length >= MAX_TABS ? `Up to ${MAX_TABS} tabs` : "Open a new tab"}
        disabled={tabs.length >= MAX_TABS}
        onClick={onAdd}
        className="tap-press grid size-11 shrink-0 place-items-center rounded-full text-white transition-colors hover:bg-white/10 disabled:text-white/30 disabled:hover:bg-transparent focus-visible:outline-2 focus-visible:outline-white"
      >
        <Plus aria-hidden className="size-[18px]" />
      </button>
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  );
}
