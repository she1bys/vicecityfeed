"use client";

import { useCallback, useEffect, useRef, useState } from "react";

/** Matches --dur in globals.css (enter/exit transitions). */
export const PRESENCE_MS = 220;

/**
 * Keeps an element mounted long enough to animate out, and lets it animate in.
 * Put `data-state={state}` on the element with an `fx` class (globals.css):
 * it renders "closed", switches to "open" on the next frame (enter), and back
 * to "closed" for PRESENCE_MS before unmounting (exit). Nothing snaps.
 */
export function usePresence(show: boolean, duration = PRESENCE_MS) {
  const [mounted, setMounted] = useState(show);
  const [visible, setVisible] = useState(show);
  if (show && !mounted) setMounted(true);
  if (!show && visible) setVisible(false);

  useEffect(() => {
    if (show) {
      if (visible) return;
      let inner = 0;
      // Two frames: the "closed" styles must be painted before "open" applies.
      const outer = requestAnimationFrame(() => {
        inner = requestAnimationFrame(() => setVisible(true));
      });
      return () => {
        cancelAnimationFrame(outer);
        cancelAnimationFrame(inner);
      };
    }
    if (!mounted) return;
    const timer = window.setTimeout(() => setMounted(false), duration);
    return () => window.clearTimeout(timer);
  }, [show, visible, mounted, duration]);

  return { mounted, state: (visible ? "open" : "closed") as "open" | "closed" };
}

/**
 * Like usePresence for a value (a toast message, the message being replied
 * to...): while it animates out, the last value stays on screen.
 */
export function usePresentValue<T>(value: T | null, duration = PRESENCE_MS) {
  const { mounted, state } = usePresence(value !== null, duration);
  const [last, setLast] = useState<T | null>(value);
  if (value !== null && value !== last) setLast(value);
  return { item: mounted ? (value ?? last) : null, state };
}

/**
 * For modal <dialog>s that the parent unmounts on close: plays the exit
 * animation (data-closing on the dialog) and then calls onClose.
 */
export function useDialogExit(onClose: () => void, duration = PRESENCE_MS) {
  const [closing, setClosing] = useState(false);
  const done = useRef(onClose);
  useEffect(() => {
    done.current = onClose;
  }, [onClose]);
  useEffect(() => {
    if (!closing) return;
    const timer = window.setTimeout(() => done.current(), duration);
    return () => window.clearTimeout(timer);
  }, [closing, duration]);
  const requestClose = useCallback(() => setClosing(true), []);
  return { closing, requestClose };
}

/**
 * Closes an always-mounted <dialog> after its exit animation (data-closing,
 * see .motion-dialog in globals.css) instead of snapping it shut.
 */
export function closeDialogSmoothly(dialog: HTMLDialogElement | null, duration = PRESENCE_MS): void {
  if (!dialog?.open || dialog.dataset.closing === "true") return;
  dialog.dataset.closing = "true";
  window.setTimeout(() => {
    dialog.close();
    delete dialog.dataset.closing;
  }, duration);
}

/**
 * As a modal dialog starts its exit animation, stop it being modal (the page
 * behind becomes usable at once) while it stays visible to animate out.
 */
export function releaseModal(dialog: HTMLDialogElement | null): void {
  if (!dialog?.open || !dialog.matches(":modal")) return;
  dialog.close();
  dialog.show();
}
