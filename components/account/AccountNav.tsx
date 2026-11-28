"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSitePath } from "@/lib/use-site-path";
import { UserRound } from "lucide-react";
import { AccountMenuList } from "@/components/account/AccountMenu";
import { useAccount } from "@/lib/use-account";
import { usePresence } from "@/lib/use-presence";
import { useUnreadMessages, useUnreadNotifications } from "@/lib/use-unread";

/** Header account control (tablet and desktop; on phones the Account tab opens the same menu). */
export function AccountNav() {
  const state = useAccount();
  const pathname = useSitePath();
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelId = useId();
  const panel = usePresence(open);
  const unreadMessages = useUnreadMessages(state.userId);
  const unreadNotifications = useUnreadNotifications(state.userId);

  // Close on navigation (a link was followed), outside taps and Escape.
  const [seenPath, setSeenPath] = useState(pathname);
  if (pathname !== seenPath) {
    setSeenPath(pathname);
    if (open) setOpen(false);
  }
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

  if (state.profile) {
    const { handle, displayName, avatarUrl } = state.profile;
    const close = () => setOpen(false);
    const unreadTotal = unreadMessages + unreadNotifications;
    return (
      <div ref={rootRef} className="relative" data-account-nav="signed-in">
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`Your account, @${handle}${unreadTotal ? `, ${unreadTotal} unread` : ""}`}
          onClick={() => setOpen((value) => !value)}
          className="group relative inline-flex size-12 shrink-0 items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
        >
          <span
            className={`inline-flex size-12 rounded-full ring-2 transition-[box-shadow] duration-200 ${
              open ? "ring-white" : "ring-transparent group-hover:ring-white/60"
            }`}
          >
            {avatarUrl ? (
              <Image
                src={avatarUrl}
                alt={`${displayName}'s avatar`}
                width={48}
                height={48}
                sizes="48px"
                className="size-12 rounded-full object-cover"
              />
            ) : (
              <span aria-hidden className="inline-flex size-12 items-center justify-center rounded-full bg-raised text-base font-bold text-white">
                {displayName.slice(0, 1).toUpperCase()}
              </span>
            )}
          </span>
          {unreadTotal ? (
            <span aria-hidden className="absolute top-0 right-0 size-3 rounded-full border-2 border-black bg-vice-pink" />
          ) : null}
        </button>

        {panel.mounted ? (
          <div
            id={panelId}
            data-state={panel.state}
            data-account-menu
            className="fx fx-drop absolute top-full right-0 z-[60] mt-3 w-72 origin-top-right overflow-hidden rounded-xl border border-white/10 bg-surface shadow-[0_18px_50px_rgb(0_0_0/0.55)]"
          >
            <AccountMenuList
              handle={handle}
              unreadMessages={unreadMessages}
              unreadNotifications={unreadNotifications}
              onNavigate={close}
            />
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <Link
      href={state.userId ? "/settings/profile/" : "/login/"}
      aria-label={state.userId ? "Your account" : "Sign in or join"}
      data-account-nav="signed-out"
      className="tap-press inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-white px-4 md:h-10 text-sm font-bold text-black transition-colors hover:bg-vice-pink hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
    >
      <UserRound className="size-4 shrink-0" aria-hidden />
      <span>
        {state.userId ? "Account" : "Sign in"}
      </span>
    </Link>
  );
}
