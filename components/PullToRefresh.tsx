"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { RotateCw } from "lucide-react";

/** How far (after resistance) a pull must go to refresh. */
const THRESHOLD = 64;
const MAX_PULL = 110;
const HOLD = 52;

/** The nearest scrollable ancestor that is not at its top, if any. */
function scrolledAncestor(target: EventTarget | null): boolean {
  let node = target instanceof Element ? target : null;
  while (node && node !== document.body) {
    const style = getComputedStyle(node);
    if (/(auto|scroll)/.test(style.overflowY) && node.scrollHeight > node.clientHeight && node.scrollTop > 0) return true;
    node = node.parentElement;
  }
  return window.scrollY > 0;
}

/**
 * Pull down from the top of the page to refresh it (phones and tablets).
 * Only the spinner moves (transform and opacity), so the page never shifts.
 * The browser's own pull-to-reload is turned off while this is on the page.
 */
export function PullToRefresh() {
  const router = useRouter();
  const [pull, setPull] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [pending, startTransition] = useTransition();
  const [holding, setHolding] = useState(false);
  const gesture = useRef<{ x: number; y: number; active: boolean } | null>(null);
  const pullRef = useRef(0);

  useEffect(() => {
    if (!window.matchMedia("(pointer: coarse)").matches) return;

    const onStart = (event: TouchEvent) => {
      if (event.touches.length !== 1 || document.querySelector("dialog[open]") || scrolledAncestor(event.target)) {
        gesture.current = null;
        return;
      }
      const touch = event.touches[0];
      gesture.current = { x: touch.clientX, y: touch.clientY, active: false };
    };
    const onMove = (event: TouchEvent) => {
      const start = gesture.current;
      if (!start) return;
      const touch = event.touches[0];
      const dy = touch.clientY - start.y;
      const dx = Math.abs(touch.clientX - start.x);
      if (!start.active) {
        // Only a mostly vertical, downward drag counts.
        if (dy < 8 || dx > dy) {
          if (dy < -4 || dx > 12) gesture.current = null;
          return;
        }
        start.active = true;
        setDragging(true);
      }
      event.preventDefault();
      // Resistance: the further it goes, the harder it pulls.
      const next = Math.min(MAX_PULL, (dy - 8) * 0.5);
      pullRef.current = Math.max(0, next);
      setPull(pullRef.current);
    };
    const onEnd = () => {
      const start = gesture.current;
      gesture.current = null;
      if (!start?.active) return;
      setDragging(false);
      if (pullRef.current >= THRESHOLD) {
        setHolding(true);
        if (navigator.vibrate) navigator.vibrate(8);
        startTransition(() => router.refresh());
        // Keep the spinner up for a beat even when the refresh is instant.
        window.setTimeout(() => setHolding(false), 600);
      }
      pullRef.current = 0;
      setPull(0);
    };

    window.addEventListener("touchstart", onStart, { passive: true });
    window.addEventListener("touchmove", onMove, { passive: false });
    window.addEventListener("touchend", onEnd);
    window.addEventListener("touchcancel", onEnd);
    return () => {
      window.removeEventListener("touchstart", onStart);
      window.removeEventListener("touchmove", onMove);
      window.removeEventListener("touchend", onEnd);
      window.removeEventListener("touchcancel", onEnd);
    };
  }, [router]);

  const refreshing = pending || holding;
  const offset = refreshing ? HOLD : pull;
  const progress = Math.min(1, pull / THRESHOLD);

  return (
    <div data-pull-refresh className="pull-refresh pointer-events-none fixed inset-x-0 z-40 flex justify-center md:hidden">
      <span
        data-dragging={dragging ? "" : undefined}
        data-refreshing={refreshing ? "" : undefined}
        data-ready={!refreshing && progress >= 1 ? "" : undefined}
        className={`pull-refresh-spinner grid size-10 place-items-center rounded-full border border-white/12 bg-raised shadow-[0_8px_24px_rgb(0_0_0/0.5)] ${!refreshing && progress >= 1 ? "text-vice-pink" : "text-white"}`}
        style={{
          transform: `translate3d(0, ${offset - 48}px, 0)`,
          opacity: refreshing ? 1 : progress,
        }}
      >
        <RotateCw
          aria-hidden
          className={`size-5 ${refreshing ? "animate-spin" : ""}`}
          style={refreshing ? undefined : { transform: `rotate(${Math.round(progress * 270)}deg)` }}
        />
      </span>
      <span role="status" className="sr-only">
        {refreshing ? "Refreshing…" : ""}
      </span>
    </div>
  );
}
