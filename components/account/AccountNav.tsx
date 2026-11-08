"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChevronDown, Loader2, UserRound } from "lucide-react";
import { useFormStatus } from "react-dom";
import { signOut } from "@/app/actions/auth";
import { useAccount } from "@/lib/use-account";
import { usePresence } from "@/lib/use-presence";
import { useUnreadMessages, useUnreadNotifications } from "@/lib/use-unread";

const rowClass =
  "tap-press flex min-h-[3.25rem] w-full items-center gap-3 px-5 text-left text-[15px] font-semibold text-white transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.08] focus-visible:outline-none";
const subRowClass =
  "tap-press flex min-h-11 w-full items-center px-5 pl-8 text-sm font-medium text-white/80 transition-colors hover:bg-white/[0.06] hover:text-white focus-visible:bg-white/[0.08] focus-visible:text-white focus-visible:outline-none";

function Count({ value, label }: { value: number; label: string }) {
  if (!value) return null;
  return (
    <span className="ml-auto grid h-5 min-w-5 place-items-center rounded-full bg-vice-pink px-1.5 text-[11px] font-bold text-accent-ink tabular-nums">
      <span aria-hidden>{value > 99 ? "99+" : value}</span>
      <span className="sr-only">
        {value} {label}
      </span>
    </span>
  );
}

/** A row that opens a few links below it (Account, Friends). */
function Section({
  title,
  open,
  onToggle,
  children,
}: {
  title: string;
  open: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const id = useId();
  const view = usePresence(open);
  return (
    <li>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className={rowClass}>
        {title}
        <ChevronDown
          aria-hidden
          className={`ml-auto size-4 text-white/80 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
        />
      </button>
      {view.mounted ? (
        <ul id={id} data-state={view.state} className="fx fx-drop pb-2">
          {children}
        </ul>
      ) : null}
    </li>
  );
}

function SubLink({ href, children, onNavigate }: { href: string; children: ReactNode; onNavigate: () => void }) {
  return (
    <li>
      <Link href={href} onClick={onNavigate} className={subRowClass}>
        {children}
      </Link>
    </li>
  );
}

function LogOutButton() {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={`${rowClass} disabled:opacity-70`}>
      Log Out
      {pending ? <Loader2 aria-label="Logging out" className="ml-auto size-4 animate-spin text-white/70" /> : null}
    </button>
  );
}

/** Header account control (tablet and desktop; phones use the tab bar). */
export function AccountNav() {
  const state = useAccount();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [section, setSection] = useState<"account" | "friends" | null>(null);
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
    const toggle = (name: "account" | "friends") => setSection((current) => (current === name ? null : name));
    const unreadTotal = unreadMessages + unreadNotifications;
    return (
      <div ref={rootRef} className="relative" data-account-nav="signed-in">
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-controls={panelId}
          aria-label={`Your account, @${handle}${unreadTotal ? `, ${unreadTotal} unread` : ""}`}
          onClick={() => {
            setOpen((value) => !value);
            setSection(null);
          }}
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
            <nav aria-label="Account">
              <ul className="divide-y divide-white/10">
                <li>
                  <Link
                    href={`/u/${handle}/`}
                    onClick={close}
                    aria-label={`${handle}, view your profile`}
                    className="tap-press flex min-h-[3.5rem] items-center px-5 text-[15px] font-extrabold tracking-wide text-vice-pink uppercase transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.08] focus-visible:outline-none"
                  >
                    <span className="truncate">{handle}</span>
                  </Link>
                </li>
                <Section title="Account" open={section === "account"} onToggle={() => toggle("account")}>
                  <SubLink href="/settings/profile/" onNavigate={close}>Edit profile</SubLink>
                  <SubLink href="/settings/preferences/" onNavigate={close}>Preferences</SubLink>
                  <SubLink href="/settings/security/" onNavigate={close}>Security</SubLink>
                </Section>
                <li>
                  <Link href="/social/notifications/" onClick={close} className={rowClass}>
                    Notifications
                    <Count value={unreadNotifications} label="unread" />
                  </Link>
                </li>
                <li>
                  <Link href="/social/messages/" onClick={close} className={rowClass}>
                    Messages
                    <Count value={unreadMessages} label="unread" />
                  </Link>
                </li>
                <Section title="Friends" open={section === "friends"} onToggle={() => toggle("friends")}>
                  <SubLink href="/settings/social/#followers" onNavigate={close}>Followers</SubLink>
                  <SubLink href="/settings/social/#following" onNavigate={close}>Following</SubLink>
                  <SubLink href="/social/connect/" onNavigate={close}>Find people</SubLink>
                </Section>
                <li>
                  <Link href="/social/bookmarks/" onClick={close} className={rowClass}>
                    Bookmarks
                  </Link>
                </li>
                <li>
                  <form action={signOut}>
                    <LogOutButton />
                  </form>
                </li>
              </ul>
            </nav>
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
