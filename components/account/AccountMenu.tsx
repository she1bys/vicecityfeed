"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { ChevronDown, Loader2 } from "lucide-react";
import { useFormStatus } from "react-dom";
import { signOut } from "@/app/actions/auth";
import { Avatar } from "@/components/account/Avatar";
import { releaseModal, usePresence } from "@/lib/use-presence";
import { preloadOnIntent } from "@/lib/preload";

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
      <Link {...preloadOnIntent} href={href} onClick={onNavigate} className={subRowClass}>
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

type MenuProps = {
  handle: string;
  unreadMessages: number;
  unreadNotifications: number;
  /** Called when a link is followed (to close the menu). */
  onNavigate: () => void;
  /** Shown beside the handle (the phone sheet; on desktop the avatar is the button). */
  avatar?: ReactNode;
};

/**
 * The account menu's items, shared by the header dropdown (tablet and
 * desktop) and the Account tab's sheet (phones).
 */
export function AccountMenuList({ handle, unreadMessages, unreadNotifications, onNavigate, avatar }: MenuProps) {
  // One section open at a time.
  const [section, setSection] = useState<"account" | "friends" | null>(null);
  const toggle = (name: "account" | "friends") => setSection((current) => (current === name ? null : name));
  const close = onNavigate;
  return (
    <nav aria-label="Account">
      <ul className="divide-y divide-white/10">
        <li>
          <Link
            {...preloadOnIntent}
            href={`/u/${handle}/`}
            onClick={close}
            aria-label={`${handle}, view your profile`}
            className="tap-press flex min-h-[3.5rem] items-center gap-3 px-5 text-[15px] font-extrabold tracking-wide text-vice-pink uppercase transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.08] focus-visible:outline-none"
          >
            {avatar}
            <span className="truncate">{handle}</span>
          </Link>
        </li>
        <Section title="Account" open={section === "account"} onToggle={() => toggle("account")}>
          <SubLink href="/settings/profile/" onNavigate={close}>Edit profile</SubLink>
          <SubLink href="/settings/preferences/" onNavigate={close}>Preferences</SubLink>
          <SubLink href="/settings/security/" onNavigate={close}>Security</SubLink>
        </Section>
        <li>
          <Link {...preloadOnIntent} href="/social/notifications/" onClick={close} className={rowClass}>
            Notifications
            <Count value={unreadNotifications} label="unread" />
          </Link>
        </li>
        <li>
          <Link {...preloadOnIntent} href="/social/messages/" onClick={close} className={rowClass}>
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
          <Link {...preloadOnIntent} href="/social/bookmarks/" onClick={close} className={rowClass}>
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
  );
}

/** Phones: the account menu as a bottom sheet (from the Account tab). */
export function AccountSheet({
  displayName,
  avatarUrl,
  closing = false,
  onClose,
  ...menu
}: Omit<MenuProps, "onNavigate"> & {
  displayName: string;
  avatarUrl: string | null;
  /** Playing its exit animation (the parent unmounts it right after). */
  closing?: boolean;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // As it animates out, the page behind is usable straight away.
  useEffect(() => {
    if (closing) releaseModal(ref.current);
  }, [closing]);

  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    panelRef.current?.focus({ preventScroll: true });
  }, []);

  return (
    <dialog
      ref={ref}
      aria-label="Account menu"
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
      data-closing={closing ? "true" : undefined}
      className="message-sheet motion-dialog m-0 mt-auto w-full max-w-none bg-transparent p-0 text-white backdrop:bg-transparent"
    >
      <div aria-hidden className="dialog-scrim" onClick={onClose} />
      <div
        ref={panelRef}
        tabIndex={-1}
        data-account-sheet
        className="message-sheet-panel motion-dialog-panel max-h-[85dvh] overflow-y-auto overscroll-contain rounded-t-[1.75rem] border border-white/10 bg-surface pb-[max(0.75rem,env(safe-area-inset-bottom))] outline-none"
      >
        <div aria-hidden className="mx-auto mt-2.5 mb-1 h-1 w-10 rounded-full bg-white/25" />
        <AccountMenuList
          {...menu}
          onNavigate={onClose}
          avatar={<Avatar displayName={displayName} avatarUrl={avatarUrl} size={40} />}
        />
        <div className="px-3 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="tap-press min-h-12 w-full rounded-2xl bg-white/[0.08] text-[15px] font-bold text-white focus-visible:outline-2 focus-visible:outline-white"
          >
            Cancel
          </button>
        </div>
      </div>
    </dialog>
  );
}
