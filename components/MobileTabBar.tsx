"use client";

import { useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { Mail, Newspaper, Search, UserRound, UsersRound } from "lucide-react";
import { openSearch, useSearchOpen } from "@/lib/search-store";
import { useAccount } from "@/lib/use-account";
import { AccountSheet } from "@/components/account/AccountMenu";
import { usePresence } from "@/lib/use-presence";
import { useUnreadMessages, useUnreadNotifications } from "@/lib/use-unread";
import { useActivePath } from "@/lib/pending-nav";
import { preloadOnIntent } from "@/lib/preload";

const itemClass =
  "tap-press relative flex h-full min-h-14 w-full flex-col items-center justify-center gap-1 rounded-xl text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-white";

function tone(active: boolean) {
  return active ? "bg-white/10 text-vice-pink" : "text-white/80 active:bg-white/5 active:text-white";
}

/**
 * Thumb-reachable navigation for phones (hidden from md up). Sits above the
 * iPhone home indicator using the bottom safe-area inset.
 */
export function MobileTabBar() {
  // The page being opened counts as current at once (highlights on tap).
  const pathname = useActivePath();
  const { userId, profile } = useAccount();
  const searchOpen = useSearchOpen();
  const unread = useUnreadMessages(userId);
  const unreadNotifications = useUnreadNotifications(userId);
  // Signed in, the Account tab opens the account menu as a sheet.
  const [menuOpen, setMenuOpen] = useState(false);
  const menu = usePresence(menuOpen);
  const [seenPath, setSeenPath] = useState(pathname);
  if (pathname !== seenPath) {
    setSeenPath(pathname);
    if (menuOpen) setMenuOpen(false);
  }

  const articlesActive =
    pathname === "/" || pathname.startsWith("/feed") || pathname.startsWith("/posts/");
  const messagesActive = pathname.startsWith("/social/messages");
  // Messages lives under /social but has its own tab: only one is highlighted.
  const socialActive = pathname.startsWith("/social") && !messagesActive;
  const accountActive =
    pathname.startsWith("/settings") || (profile ? pathname === `/u/${profile.handle}/` : false);
  const accountHref = userId ? "/settings/profile/" : "/login/";
  const accountLabel = userId ? "Account" : "Sign in";

  return (
    <>
      <nav
        aria-label="Primary"
        data-mobile-tab-bar
        className="mobile-tab-bar fixed inset-x-0 bottom-0 z-50 border-t border-white/10 md:hidden"
      >
        <ul className="mx-auto grid max-w-lg grid-cols-5 gap-0.5 px-1.5 pt-1">
          <li>
            <Link {...preloadOnIntent} href="/" aria-current={articlesActive ? "page" : undefined} className={`${itemClass} ${tone(articlesActive)}`}>
              <Newspaper aria-hidden className="size-6" strokeWidth={articlesActive ? 2.4 : 1.8} />
              Articles
            </Link>
          </li>
          <li>
            <Link {...preloadOnIntent} href="/social/" aria-current={socialActive ? "page" : undefined} className={`${itemClass} ${tone(socialActive)}`}>
              <UsersRound aria-hidden className="size-6" strokeWidth={socialActive ? 2.4 : 1.8} />
              Snapmatic
            </Link>
          </li>
          <li>
            <button
              type="button"
              aria-haspopup="dialog"
              aria-expanded={searchOpen}
              onClick={openSearch}
              className={`${itemClass} ${tone(searchOpen)}`}
            >
              <Search aria-hidden className="size-6" strokeWidth={1.8} />
              Search
            </button>
          </li>
          <li>
            <Link
              {...preloadOnIntent}
              href={userId ? "/social/messages/" : "/login/?next=/social/messages/"}
              aria-current={messagesActive ? "page" : undefined}
              aria-label={unread > 0 ? `Messages, ${unread} unread` : undefined}
              className={`${itemClass} ${tone(messagesActive)}`}
            >
              <span className="relative">
                <Mail aria-hidden className="size-6" strokeWidth={messagesActive ? 2.4 : 1.8} />
                {unread > 0 ? (
                  <span aria-hidden className="reaction-pop absolute -top-1.5 -right-2.5 min-w-5 rounded-full bg-vice-pink px-1 text-center text-[11px] leading-5 font-bold text-accent-ink tabular-nums">
                    {unread > 9 ? "9+" : unread}
                  </span>
                ) : null}
              </span>
              Messages
            </Link>
          </li>
          <li>
            {profile ? (
              <button
                type="button"
                aria-haspopup="dialog"
                aria-expanded={menuOpen}
                aria-label={unreadNotifications > 0 ? `Account, ${unreadNotifications} unread notifications` : "Account"}
                onClick={() => setMenuOpen(true)}
                className={`${itemClass} ${tone(accountActive || menuOpen)}`}
              >
                <AccountIcon active={accountActive || menuOpen} profile={profile} dot={unreadNotifications > 0} />
                {accountLabel}
              </button>
            ) : (
              <Link
                href={accountHref}
                aria-current={accountActive ? "page" : undefined}
                className={`${itemClass} ${tone(accountActive)}`}
              >
                <AccountIcon active={accountActive} profile={null} dot={false} />
                {accountLabel}
              </Link>
            )}
          </li>
        </ul>
      </nav>
      {menu.mounted && profile ? (
        <AccountSheet
          handle={profile.handle}
          displayName={profile.displayName}
          avatarUrl={profile.avatarUrl}
          unreadMessages={unread}
          unreadNotifications={unreadNotifications}
          closing={menu.state === "closed"}
          onClose={() => setMenuOpen(false)}
        />
      ) : null}
    </>
  );
}

function AccountIcon({
  active,
  profile,
  dot,
}: {
  active: boolean;
  profile: { displayName: string; avatarUrl: string | null } | null;
  dot: boolean;
}) {
  let icon: ReactNode;
  if (profile?.avatarUrl) {
    icon = (
      <Image
        src={profile.avatarUrl}
        alt=""
        width={26}
        height={26}
        sizes="26px"
        className={`size-[26px] rounded-full object-cover ${active ? "ring-2 ring-vice-pink" : ""}`}
      />
    );
  } else if (profile) {
    icon = (
      <span
        aria-hidden
        className={`inline-flex size-[26px] items-center justify-center rounded-full text-xs font-bold ${
          active ? "bg-vice-pink text-accent-ink" : "bg-white/15 text-white"
        }`}
      >
        {profile.displayName.slice(0, 1).toUpperCase()}
      </span>
    );
  } else {
    icon = <UserRound aria-hidden className="size-6" strokeWidth={active ? 2.4 : 1.8} />;
  }
  return (
    <span className="relative">
      {icon}
      {dot ? <span aria-hidden className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-black bg-vice-pink" /> : null}
    </span>
  );
}
