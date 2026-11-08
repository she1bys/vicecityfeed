"use client";

import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import Image from "next/image";
import { GripVertical, X } from "lucide-react";
import type { PreparedImage } from "@/components/social/prepare-image";

export type AttachedImage = PreparedImage & { alt: string };

/** Hold this long (touch) before a photo lifts, so a swipe still scrolls the page. */
const HOLD_MS = 220;

type Drag = {
  key: string;
  pointerId: number;
  /** Where in the photo it was grabbed (so it stays under the finger). */
  grabX: number;
  grabY: number;
  x: number;
  y: number;
  /** The grid cells, measured when the drag started (cells do not move). */
  slots: DOMRect[];
};

function move<T>(list: T[], from: number, to: number): T[] {
  const next = [...list];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

/**
 * The photos attached to a new post. Drag one to change the order (press and
 * hold on touch screens); the others slide out of the way. The grip button
 * moves a photo with the arrow keys.
 */
export function AttachedImages({
  images,
  onChange,
  onRemove,
}: {
  images: AttachedImage[];
  onChange: (images: AttachedImage[]) => void;
  onRemove: (index: number) => void;
}) {
  const listRef = useRef<HTMLUListElement>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const dragRef = useRef<Drag | null>(null);
  const imagesRef = useRef(images);
  const [settling, setSettling] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  // Positions just before a reorder, to slide the others into their new places.
  const before = useRef<Map<string, DOMRect> | null>(null);
  const sortable = images.length > 1;

  useEffect(() => {
    imagesRef.current = images;
  }, [images]);

  const items = () =>
    new Map(
      Array.from(listRef.current?.querySelectorAll<HTMLElement>("[data-image-key]") ?? []).map((el) => [el.dataset.imageKey!, el]),
    );

  const reorder = (from: number, to: number) => {
    if (from === to) return;
    before.current = new Map(Array.from(items(), ([key, el]) => [key, el.getBoundingClientRect()]));
    const next = move(imagesRef.current, from, to);
    imagesRef.current = next;
    onChange(next);
  };

  // FLIP: each photo that changed place starts where it was and glides to its new cell.
  useLayoutEffect(() => {
    const previous = before.current;
    before.current = null;
    if (!previous) return;
    for (const [key, el] of items()) {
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
  }, [images]);

  // While a photo is lifted, a touch drag moves it instead of scrolling the page.
  useEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const onTouchMove = (event: TouchEvent) => {
      if (dragRef.current) event.preventDefault();
    };
    list.addEventListener("touchmove", onTouchMove, { passive: false });
    return () => list.removeEventListener("touchmove", onTouchMove);
  }, []);

  function begin(key: string, pointerId: number, x: number, y: number) {
    const els = items();
    const el = els.get(key);
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const slots = imagesRef.current.map((image) => els.get(image.preview)!.getBoundingClientRect());
    const next: Drag = { key, pointerId, grabX: x - rect.left, grabY: y - rect.top, x, y, slots };
    dragRef.current = next;
    setDrag(next);
    if (navigator.vibrate) navigator.vibrate(8);
  }

  function onPointerDown(event: ReactPointerEvent<HTMLElement>, key: string, fromHandle: boolean) {
    if (!sortable || event.button !== 0 || dragRef.current) return;
    if ((event.target as HTMLElement).closest("[data-remove-image]")) return;
    const pointerId = event.pointerId;
    const startX = event.clientX;
    const startY = event.clientY;
    const touch = event.pointerType !== "mouse";
    let started = false;
    let timer = 0;
    if (touch && fromHandle) {
      // The grip lifts at once.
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
      // Over another photo's cell: take its place.
      const from = imagesRef.current.findIndex((image) => image.preview === current.key);
      const to = current.slots.findIndex(
        (slot) => e.clientX >= slot.left && e.clientX <= slot.right && e.clientY >= slot.top && e.clientY <= slot.bottom,
      );
      if (to !== -1 && to !== from) reorder(from, to);
    };
    const onUp = (e: PointerEvent) => {
      if (e.pointerId !== pointerId) return;
      const current = dragRef.current;
      cleanup();
      if (!current) return;
      const index = imagesRef.current.findIndex((image) => image.preview === current.key);
      setAnnouncement(`Image moved to position ${index + 1} of ${imagesRef.current.length}.`);
      // Glide into its cell, then drop the lifted look.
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

  function onHandleKey(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const columns = images.length > 1 ? 2 : 1;
    const step =
      event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : event.key === "ArrowUp" ? -columns : event.key === "ArrowDown" ? columns : 0;
    if (!step) return;
    event.preventDefault();
    const to = Math.min(images.length - 1, Math.max(0, index + step));
    if (to === index) return;
    reorder(index, to);
    setAnnouncement(`Image ${index + 1} moved to position ${to + 1} of ${images.length}.`);
    // Keep focus on the same photo's grip after it moves.
    const key = images[index].preview;
    requestAnimationFrame(() => items().get(key)?.querySelector<HTMLButtonElement>("[data-image-grip]")?.focus());
  }

  return (
    <>
      <ul
        ref={listRef}
        className={`mt-2 grid gap-2 ${images.length > 1 ? "grid-cols-2" : ""}`}
        aria-label="Attached images"
        data-dragging={drag ? "" : undefined}
      >
        {images.map((image, index) => {
          const lifted = drag?.key === image.preview;
          const slot = lifted ? drag.slots[index] : null;
          const style =
            lifted && slot
              ? {
                  transform: `translate(${drag.x - drag.grabX - slot.left}px, ${drag.y - drag.grabY - slot.top}px) scale(1.04)`,
                  transition: "none",
                }
              : undefined;
          return (
            <li
              key={image.preview}
              data-image-key={image.preview}
              data-lifted={lifted ? "" : undefined}
              style={style}
              className={`attached-image relative rounded-2xl ${
                lifted ? "z-20" : settling === image.preview ? "z-10" : ""
              }`}
            >
              {/* The entry animation lives on this inner box, so it never holds the drag transform. */}
              <div
                className={`fx-enter overflow-hidden rounded-2xl border bg-raised ${
                  lifted ? "border-white/40 shadow-[0_18px_40px_rgb(0_0_0/0.6)]" : "border-white/10"
                }`}
              >
              <div
                className={`relative aspect-video select-none ${sortable ? (lifted ? "cursor-grabbing" : "cursor-grab") : ""}`}
                onPointerDown={(event) => onPointerDown(event, image.preview, false)}
                onContextMenu={(event) => {
                  // Press and hold lifts the photo; don't open the image menu too.
                  if (sortable) event.preventDefault();
                }}
              >
                <Image
                  src={image.preview}
                  alt={image.alt || `Attached image ${index + 1}`}
                  fill
                  unoptimized
                  sizes="300px"
                  draggable={false}
                  className="pointer-events-none object-cover [-webkit-touch-callout:none]"
                />
                {sortable ? (
                  <button
                    type="button"
                    data-image-grip
                    aria-label={`Move image ${index + 1} of ${images.length}. Drag, or use the arrow keys.`}
                    onKeyDown={(event) => onHandleKey(event, index)}
                    onPointerDown={(event) => {
                      event.stopPropagation();
                      onPointerDown(event, image.preview, true);
                    }}
                    className="absolute top-1.5 left-1.5 inline-flex size-9 touch-none items-center justify-center rounded-full bg-black/75 text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-white"
                  >
                    <GripVertical aria-hidden className="size-4" />
                  </button>
                ) : null}
                <span
                  aria-hidden
                  className="absolute bottom-1.5 left-1.5 grid h-6 min-w-6 place-items-center rounded-full bg-black/75 px-1.5 text-xs font-bold text-white tabular-nums"
                  hidden={!sortable}
                >
                  {index + 1}
                </span>
                <button
                  type="button"
                  data-remove-image
                  onClick={() => onRemove(index)}
                  aria-label={`Remove image ${index + 1}`}
                  className="absolute top-1.5 right-1.5 inline-flex size-9 items-center justify-center rounded-full bg-black/75 text-white hover:bg-black focus-visible:outline-2 focus-visible:outline-white"
                >
                  <X aria-hidden className="size-4" />
                </button>
              </div>
              <label className="block px-2 py-1.5">
                <span className="sr-only">Describe image {index + 1}</span>
                <input
                  value={image.alt}
                  maxLength={420}
                  onChange={(event) => {
                    const alt = event.target.value;
                    onChange(images.map((item, i) => (i === index ? { ...item, alt } : item)));
                  }}
                  placeholder="Describe this image (for screen readers)"
                  className="min-h-9 w-full bg-transparent text-sm text-white placeholder:text-white/45 focus-visible:outline-none"
                />
              </label>
              </div>
            </li>
          );
        })}
      </ul>
      {sortable ? (
        <p className="mt-1.5 px-1 text-xs text-white/55">Drag photos to change their order.</p>
      ) : null}
      <p role="status" className="sr-only">
        {announcement}
      </p>
    </>
  );
}
