"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { EllipsisVertical } from "lucide-react";
import { usePresence } from "@/lib/use-presence";

export type MenuItem =
  | { kind: "action"; label: string; icon: ReactNode; onSelect: () => void; disabled?: boolean; hint?: string }
  | { kind: "link"; label: string; icon: ReactNode; href: string }
  | { kind: "divider" };

const rowClass =
  "tap-press flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm font-semibold text-white transition-colors hover:bg-white/[0.07] focus-visible:bg-white/[0.1] focus-visible:outline-none disabled:text-white/35 disabled:hover:bg-transparent";

/**
 * The browser's menu (the three dots at the end of the toolbar): tab tools,
 * bookmarks, history and more. Closes on a choice, an outside click or Escape
 * (focus then returns to the button).
 */
export function BrowserMenu({ items }: { items: MenuItem[] }) {
  const [open, setOpen] = useState(false);
  const view = usePresence(open);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();

  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={rootRef} className="relative shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Browser menu"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((value) => !value)}
        className={`tap-press grid size-11 place-items-center rounded-full text-white transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white ${open ? "bg-white/10" : ""}`}
      >
        <EllipsisVertical aria-hidden className="size-[18px]" />
      </button>
      {view.mounted ? (
        <div
          id={panelId}
          data-state={view.state}
          data-browser-menu
          className="fx fx-drop absolute top-full right-0 z-40 mt-2 w-64 origin-top-right overflow-hidden rounded-2xl border border-white/12 bg-raised py-1.5 shadow-[0_18px_50px_rgb(0_0_0/0.6)]"
        >
          <ul aria-label="Browser menu">
            {items.map((item, index) =>
              item.kind === "divider" ? (
                <li key={`divider-${index}`} aria-hidden className="my-1.5 border-t border-white/10" />
              ) : item.kind === "link" ? (
                <li key={item.label}>
                  <a href={item.href} target="_blank" rel="noopener noreferrer" onClick={() => setOpen(false)} className={rowClass}>
                    <span aria-hidden className="grid size-5 shrink-0 place-items-center text-white/75">
                      {item.icon}
                    </span>
                    {item.label}
                    <span className="sr-only">(opens in a new tab)</span>
                  </a>
                </li>
              ) : (
                <li key={item.label}>
                  <button
                    type="button"
                    disabled={item.disabled}
                    onClick={() => {
                      setOpen(false);
                      item.onSelect();
                    }}
                    className={rowClass}
                  >
                    <span aria-hidden className="grid size-5 shrink-0 place-items-center text-white/75">
                      {item.icon}
                    </span>
                    <span className="min-w-0 flex-1">{item.label}</span>
                    {item.hint ? <span className="text-xs font-medium text-white/50">{item.hint}</span> : null}
                  </button>
                </li>
              ),
            )}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
