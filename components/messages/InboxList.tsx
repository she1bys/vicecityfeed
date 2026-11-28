"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { BellOff, CheckCheck, MessageCircle, Search, SquarePen, X } from "lucide-react";
import { AppIcon } from "@/components/phone/AppIcon";
import { Avatar } from "@/components/account/Avatar";
import { NewMessageDialog } from "@/components/messages/NewMessageDialog";
import { PullToRefresh } from "@/components/PullToRefresh";
import { RelativeTime } from "@/components/social/RelativeTime";
import { DM_RECEIVED_EVENT, DM_SENT_EVENT, type DmNotice } from "@/lib/dm-live";
import { useIsOnline } from "@/lib/presence";
import { usePresence } from "@/lib/use-presence";
import { useActivePath } from "@/lib/pending-nav";
import { preloadOnIntent } from "@/lib/preload";

export type InboxRow = {
  conversationId: string;
  otherId: string;
  lastMessageAt: string;
  handle: string;
  displayName: string;
  avatarUrl: string | null;
  lastBody: string | null;
  lastFromMe: boolean;
  lastSeen: boolean;
  unread: boolean;
  unreadCount: number;
  muted: boolean;
  blocked: boolean;
};

/** Avatar with a green dot while that member has the site open. */
function InboxAvatar({ entry }: { entry: InboxRow }) {
  const online = useIsOnline(entry.otherId) && !entry.blocked;
  return (
    <span className="relative shrink-0">
      <Avatar displayName={entry.displayName} avatarUrl={entry.avatarUrl} size={52} />
      {online ? (
        <span className="absolute right-0.5 bottom-0.5 size-3.5 rounded-full border-[2.5px] border-black bg-[#5ee8a0]">
          <span className="sr-only">Active now</span>
        </span>
      ) : null}
    </span>
  );
}

/**
 * The conversation list: search, unread counts, "Seen", and New message.
 * Used as the Messages page and as the desktop sidebar beside a chat.
 */
export function InboxList({ entries: serverEntries, variant }: { entries: InboxRow[]; variant: "page" | "sidebar" }) {
  // The page being opened counts as current at once (highlights on tap).
  const pathname = useActivePath();
  const router = useRouter();
  const [query, setQuery] = useState("");

  // New messages update the list the moment they are sent (see MessageNotifier),
  // until the next server copy of the inbox arrives.
  const [live, setLive] = useState<Map<string, Partial<InboxRow>>>(() => new Map());
  const [seenEntries, setSeenEntries] = useState(serverEntries);
  if (serverEntries !== seenEntries) {
    setSeenEntries(serverEntries);
    if (live.size) setLive(new Map());
  }
  useEffect(() => {
    const onReceived = (event: Event) => {
      const notice = (event as CustomEvent<DmNotice>).detail;
      if (!serverEntries.some((entry) => entry.conversationId === notice.conversationId)) {
        router.refresh();
        return;
      }
      // Reading it right now in the chat next to this list: not unread.
      const open = window.location.pathname.replace(/\/$/, "") === `/social/messages/${notice.conversationId}`;
      setLive((map) => {
        const before = map.get(notice.conversationId);
        const base = serverEntries.find((entry) => entry.conversationId === notice.conversationId)!;
        const count = (before?.unreadCount ?? (base.unread ? base.unreadCount : 0)) + 1;
        return new Map(map).set(notice.conversationId, {
          lastBody: notice.preview,
          lastMessageAt: notice.createdAt,
          lastFromMe: false,
          lastSeen: false,
          unread: !open,
          unreadCount: open ? 0 : count,
        });
      });
    };
    const onSent = (event: Event) => {
      const sent = (event as CustomEvent<{ conversationId: string; preview: string; createdAt: string }>).detail;
      setLive((map) =>
        new Map(map).set(sent.conversationId, {
          lastBody: sent.preview,
          lastMessageAt: sent.createdAt,
          lastFromMe: true,
          lastSeen: false,
          unread: false,
          unreadCount: 0,
        }),
      );
    };
    window.addEventListener(DM_RECEIVED_EVENT, onReceived);
    window.addEventListener(DM_SENT_EVENT, onSent);
    return () => {
      window.removeEventListener(DM_RECEIVED_EVENT, onReceived);
      window.removeEventListener(DM_SENT_EVENT, onSent);
    };
  }, [serverEntries, router]);
  const entries = live.size
    ? serverEntries
        .map((entry) => (live.has(entry.conversationId) ? { ...entry, ...live.get(entry.conversationId) } : entry))
        .sort((a, b) => (a.lastMessageAt < b.lastMessageAt ? 1 : -1))
    : serverEntries;
  const [composing, setComposing] = useState(false);
  const composeView = usePresence(composing);
  const Heading = variant === "page" ? "h1" : "h2";

  // Keep the list fresh while it is the page being looked at.
  useEffect(() => {
    if (variant !== "page") return;
    const refresh = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const timer = window.setInterval(refresh, 20_000);
    window.addEventListener("focus", refresh);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", refresh);
    };
  }, [variant, router]);

  const needle = query.trim().toLowerCase().replace(/^@/, "");
  const shown = needle
    ? entries.filter((entry) =>
        [entry.displayName, entry.handle, entry.lastBody ?? ""].some((text) => text.toLowerCase().includes(needle)),
      )
    : entries;
  const unreadTotal = entries.filter((entry) => entry.unread && !entry.muted && !entry.blocked).length;

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col">
      {variant === "page" ? <PullToRefresh /> : null}
      <div className="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
        <div className="flex min-w-0 items-center gap-3">
          {/* Phones: the Messages app's icon, like the phone's texts app. */}
          <AppIcon Icon={MessageCircle} size="sm" className="md:hidden" />
          <div className="min-w-0">
            <Heading className="font-display text-2xl font-extrabold tracking-tight text-white md:text-[1.7rem]">Messages</Heading>
            <p className="text-sm text-white/65">
              {unreadTotal ? `${unreadTotal} unread ${unreadTotal === 1 ? "conversation" : "conversations"}` : "Private conversations with members"}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setComposing(true)}
          aria-label="New message"
          className="tap-press grid size-11 shrink-0 place-items-center rounded-full bg-vice-pink text-accent-ink shadow-[0_0_18px_rgb(var(--accent-rgb)/0.35)] transition-transform hover:scale-105 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          <SquarePen aria-hidden className="size-5" />
        </button>
      </div>

      {entries.length > 0 ? (
        <div className="px-4 pt-1 pb-3">
          <label className="search-field-plain flex h-11 items-center gap-2.5 rounded-full border border-white/10 bg-raised px-4 outline-none focus-within:border-white/40">
            <Search aria-hidden className="size-[18px] shrink-0 text-white/55" />
            <span className="sr-only">Search conversations</span>
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search conversations"
              autoComplete="off"
              enterKeyHint="search"
              className="min-w-0 flex-1 bg-transparent text-base text-white placeholder:text-white/45 focus-visible:outline-none md:text-[15px]"
            />
            {query ? (
              <button type="button" onClick={() => setQuery("")} aria-label="Clear search" className="grid size-7 place-items-center rounded-full text-white/70 hover:bg-white/10">
                <X aria-hidden className="size-4" />
              </button>
            ) : null}
          </label>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        {entries.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <p className="text-lg font-bold text-white">No messages yet</p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-white/70">Start a private conversation with anyone on Vice City Feed.</p>
            <button
              type="button"
              onClick={() => setComposing(true)}
              className="mt-5 inline-flex min-h-11 items-center gap-2 rounded-full bg-vice-pink px-5 text-sm font-bold text-accent-ink hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
            >
              <SquarePen aria-hidden className="size-4" />
              New message
            </button>
          </div>
        ) : shown.length === 0 ? (
          <p role="status" className="px-6 py-10 text-center text-sm text-white/65">
            No conversations match “{query.trim()}”.
          </p>
        ) : (
          <ul aria-label="Conversations" className="pb-4">
            {shown.map((entry) => {
              const href = `/social/messages/${entry.conversationId}/`;
              const active = pathname === href || pathname === href.slice(0, -1);
              return (
                <li key={entry.conversationId}>
                  <Link
                    {...preloadOnIntent}
                    href={href}
                    aria-current={active ? "page" : undefined}
                    className={`tap-press mx-2 flex items-center gap-3 rounded-2xl px-2.5 py-2.5 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white ${
                      active ? "bg-white/[0.09]" : "hover:bg-white/[0.05]"
                    }`}
                  >
                    <InboxAvatar entry={entry} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-baseline gap-1.5">
                        <span className={`truncate text-[15px] text-white ${entry.unread ? "font-extrabold" : "font-bold"}`}>
                          {entry.displayName}
                        </span>
                        <span className="hidden truncate text-sm text-white/55 sm:inline">@{entry.handle}</span>
                        {entry.muted ? <BellOff aria-label="Muted" className="size-3.5 shrink-0 text-white/50" /> : null}
                        <RelativeTime
                          iso={entry.lastMessageAt}
                          className={`ml-auto shrink-0 text-xs ${entry.unread ? "font-bold text-vice-pink" : "text-white/55"}`}
                        />
                      </span>
                      <span className="mt-0.5 flex items-center gap-2">
                        <span className={`min-w-0 flex-1 truncate text-sm ${entry.unread && !entry.blocked ? "font-semibold text-white" : "text-white/65"}`}>
                          {entry.blocked ? (
                            <span className="font-semibold text-[#ff8a8a]">Blocked</span>
                          ) : entry.lastBody ? (
                            `${entry.lastFromMe ? "You: " : ""}${entry.lastBody}`
                          ) : (
                            "No messages yet"
                          )}
                        </span>
                        {entry.lastFromMe && entry.lastSeen ? (
                          <CheckCheck aria-label="Seen" className="size-4 shrink-0 text-vice-pink" />
                        ) : null}
                        {entry.unread && !entry.blocked ? (
                          <span
                            className={`grid h-5 min-w-5 shrink-0 place-items-center rounded-full px-1.5 text-[11px] font-bold tabular-nums ${
                              entry.muted ? "bg-white/25 text-white" : "bg-vice-pink text-accent-ink"
                            }`}
                          >
                            <span aria-hidden>{entry.unreadCount > 99 ? "99+" : entry.unreadCount}</span>
                            <span className="sr-only">{entry.unreadCount} unread</span>
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {composeView.mounted ? <NewMessageDialog closing={composeView.state === "closed"} onClose={() => setComposing(false)} /> : null}
    </div>
  );
}
