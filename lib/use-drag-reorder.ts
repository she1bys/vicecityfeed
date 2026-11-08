"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";

/** Hold this long (touch) before an item lifts, so a swipe still scrolls. */
const HOLD_MS = 220;

type Drag = {
  key: string;
  pointerId: number;
  /** Where in the item it was grabbed (so it stays under the finger). */
  grabX: number;
  grabY: number;
  x: number;
  y: number;
  /** The cells, measured when the drag started (cells do not move). */
  slots: DOMRect[];
};

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * Drag to reorder a short list of items (photos before posting or sending).
 * Mouse: drag after a few pixels. Touch: press and hold, then drag (a quick
 * swipe still scrolls). The others slide into their new places (FLIP, with
 * transforms only). A grip button moves an item with the arrow keys.
 *
 * Markup: the list gets `ref={listRef}`; each item `data-reorder-key={key}`
 * and `style={liftStyle(key, index)}`; buttons that must not start a drag
 * `data-reorder-ignore`; the keyboard grip `data-reorder-grip`.
 */
export function useDragReorder<T, List extends HTMLElement = HTMLUListElement>({
  items,
  keyOf,
  onChange,
  columns = 1,
  axis,
  noun,
}: {
  items: T[];
  keyOf: (item: T) => string;
  onChange: (items: T[]) => void;
  /** Items per row, for the Up and Down arrow keys (1 = a single row or column). */
  columns?: number;
  /** Lock movement to one direction: "x" for a row, "y" for a list. */
  axis?: "x" | "y";
  /** For announcements, e.g. "Image" or "Photo". */
  noun: string;
}) {
  const listRef = useRef<List>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const itemsRef = useRef(items);
  const keyRef = useRef(keyOf);
  const onChangeRef = useRef(onChange);
  const [settling, setSettling] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  // Positions just before a reorder, to slide the others into their new places.
  const before = useRef<Map<string, DOMRect> | null>(null);
  const sortable = items.length > 1;

  useEffect(() => {
    itemsRef.current = items;
    keyRef.current = keyOf;
    onChangeRef.current = onChange;
  });

  const elements = () =>
    new Map(
      Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-reorder-key]") ?? []).map((el) => [el.dataset.reorderKey!, el]),
    );
  const indexOf = (key: string) => itemsRef.current.findIndex((item) => keyRef.current(item) === key);

  const reorder = (from: number, to: number) => {
    if (from === to) return;
    before.current = new Map(Array.from(elements(), ([key, el]) => [key, el.getBoundingClientRect()]));
    const next = move(itemsRef.current, from, to);
    itemsRef.current = next;
    onChangeRef.current(next);
  };

  // FLIP: each item that changed place starts where it was and glides to its new cell.
  useLayoutEffect(() => {
    const previous = before.current;
    before.current = null;
    if (!previous) return;
    for (const [key, el] of elements()) {
      if (key === dragRef.current?.key) continue;
      const was = previous.get(key);
      if (!was) continue;
      const now = el.getBoundingClientRect();
      const dx = was.left - now.left;
      const dy = was.top - now.top;
      if (!dx && !dy) continue;
      el.style.transition = "none";
      el.style.transform = `translate(${dx}px, ${dy}px)`;
      void el.offsetWidth;
      el.style.transition = "";
      el.style.transform = "";
    }
  }, [items]);

  // While an item is lifted, a touch drag moves it instead of scrolling.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const onTouchMove = (event: TouchEvent) => {
      if (dragRef.current) event.preventDefault();
    };
    list.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => list.removeEventListener("touchmove", onTouchMove);
  }, [sortable]);

  function begin(key: string, pointerId: number, x: number, y: number) {
    const els = elements();
    const el = els.get(key);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const slots = itemsRef.current.map((item) => els.get(keyRef.current(item))!.getBoundingClientRect());
    const next: Drag = { key, pointerId, grabX: x - rect.left, grabY: y - rect.top, x, y, slots };
    dragRef.current = next;
    setDrag(next);
    if (navigator.vibrate) navigator.vibrate(8);
  }

  /**
   * onPointerDown for an item. `immediate`: lift at once on touch too (a small
   * grip); otherwise touch needs a press and hold, so a swipe still scrolls.
   */
  function startDrag(event: ReactPointerEvent<HTMLElement>, key: string, immediate = false) {
    if (!sortable || event.button !== 0 || dragRef.current) return;
    if ((event.target as HTMLElement).closest("[data-reorder-ignore]")) return;
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    const touch = event.pointerType !== "mouse";
    let started = false;
    let timer = 0;
    if (touch && immediate) {
      started = true;
      begin(key, pointerId, startX, startY);
    } else if (touch) {
      timer = window.setTimeout(() => {
        started = true;
        begin(key, pointerId, startX, startY);
      }, HOLD_MS);
    }

    const onMove = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      if (!started) {
        const distance = Math.hypot(e.clientX - startX, e.clientY - startY);
        if (touch) {
          // Moved before the hold: it's a scroll, not a drag.
          if (distance > 8) cleanup();
          return;
        }
        if (distance < 4) return;
        started = true;
        begin(key, pointerId, startX, startY);
      }
      const current = dragRef.current;
      if (!current) return;
      const updated = { ...current, x: e.clientX, y: e.clientY };
      dragRef.current = updated;
      setDrag(updated);
      // Over another item's cell: take its place.
      const to = current.slots.findIndex(
        (slot) =>
          (axis === "y" || (e.clientX >= slot.left && e.clientX <= slot.right)) &&
          (axis === "x" || (e.clientY >= slot.top && e.clientY <= slot.bottom)),
      );
      const from = indexOf(current.key);
      if (to !== -1 && to !== from) reorder(from, to);
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const current = dragRef.current;
      cleanup();
      if (!current) return;
      // The click that ends a drag is not a tap on the item (e.g. play this track).
      const swallow = (click: MouseEvent) => {
        click.preventDefault();
        click.stopPropagation();
      };
      window.addEventListener("click", swallow, { capture: true, once: true });
      window.setTimeout(() => window.removeEventListener("click", swallow, { capture: true }), 0);
      setAnnouncement(`${noun} moved to position ${indexOf(current.key) + 1} of ${itemsRef.current.length}.`);
      // Glide into its cell above the others, then drop the lifted look.
      setSettling(current.key);
      window.setTimeout(() => setSettling((value) => (value === current.key ? null : value)), 260);
    };
    function cleanup() {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
      dragRef.current = null;
      setDrag(null);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
  }

  /** onKeyDown for an item's grip: the arrow keys move it. */
  function onGripKeyDown(event: KeyboardEvent<HTMLElement>, index: number) {
    const step =
      event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" ? -columns : event.key === "ArrowDown" ? columns : 0;
    if (!step) return;
    event.preventDefault();
    const count = itemsRef.current.length;
    const to = Math.min(count - 1, Math.max(0, index + step));
    if (to === index) return;
    const key = keyRef.current(itemsRef.current[index]);
    reorder(index, to);
    setAnnouncement(`${noun} ${index + 1} moved to position ${to + 1} of ${count}.`);
    // Keep focus on the same item's grip after it moves.
    requestAnimationFrame(() => elements().get(key)?.querySelector<HTMLElement>("[data-reorder-grip]")?.focus());
  }

  /** The lifted item follows the pointer; everything else is left to CSS. */
  function liftStyle(key: string, index: number): CSSProperties | undefined {
    if (!drag || drag.key !== key) return undefined;
    const slot = drag.slots[index];
    if (!slot) return undefined;
    const dx = axis === "y" ? 0 : drag.x - drag.grabX - slot.left;
    const dy = axis === "x" ? 0 : drag.y - drag.grabY - slot.top;
    return {
      transform: `translate(${dx}px, ${dy}px) scale(${axis === "y" ? 1.02 : 1.04})`,
      transition: "none",
    };
  }

  return {
    listRef,
    sortable,
    /** Key of the item being dragged, if any. */
    liftedKey: drag?.key ?? null,
    /** Key of the item gliding into place after a drop. */
    settlingKey: settling,
    announcement,
    startDrag,
    onGripKeyDown,
    liftStyle,
  };
}
