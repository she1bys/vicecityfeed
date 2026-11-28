"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useSitePath } from "@/lib/use-site-path";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { X } from "lucide-react";
import { Avatar } from "@/components/account/Avatar";
import { DM_MUTED_EVENT, DM_RECEIVED_EVENT, type DmNotice } from "@/lib/dm-live";
import { installSoundUnlock, playMessageSound } from "@/lib/sounds";
import { loadSupabase } from "@/lib/supabase";
import { useAccount } from "@/lib/use-account";
import { refreshUnreadMessages } from "@/lib/use-unread";

/**
 * Listens on your private `user:<id>` channel for new messages, so the unread
 * badge, the inbox and a small banner update the moment someone hits Send,
 * on any page (not only inside that chat).
 */
export function MessageNotifier() {
  const { userId } = useAccount();
  const pathname = useSitePath();
  const router = useRouter();
  const [banner, setBanner] = useState<DmNotice | null>(null);
  // "in" while showing, "out" while animating away.
  const [phase, setPhase] = useState<"in" | "out">("in");
  // Changes for each banner shown (restarts the animation, timer and chime).
  const [shownAt, setShownAt] = useState(0);
  const [paused, setPaused] = useState(false);
  const [drag, setDrag] = useState(0);
  const dragStart = useRef<number | null>(null);
  const [muted, setMuted] = useState<Set<string>>(() => new Set());

  // Muted conversations get no banner.
  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void loadSupabase().then(async (supabase) => {
      if (!supabase || cancelled) return;
      const { data } = await supabase.from("conversation_members").select("conversation_id").eq("user_id", userId).eq("muted", true);
      if (!cancelled) setMuted(new Set((data ?? []).map((row) => row.conversation_id as string)));
    });
    const onMuted = (event: Event) => {
      const { conversationId, muted: on } = (event as CustomEvent<{ conversationId: string; muted: boolean }>).detail;
      setMuted((set) => {
        const next = new Set(set);
        if (on) next.add(conversationId);
        else next.delete(conversationId);
        return next;
      });
    };
    window.addEventListener(DM_MUTED_EVENT, onMuted);
    return () => {
      cancelled = true;
      window.removeEventListener(DM_MUTED_EVENT, onMuted);
    };
  }, [userId]);

  const [notice, setNotice] = useState<DmNotice | null>(null);

  useEffect(() => {
    if (!userId) return;
    let channel: RealtimeChannel | null = null;
    let cancelled = false;
    void loadSupabase().then((supabase) => {
      if (!supabase || cancelled) return;
      channel = supabase
        .channel(`user:${userId}`, { config: { private: true } })
        .on("broadcast", { event: "message" }, ({ payload }) => {
          const incoming = payload as DmNotice;
          if (!incoming?.conversationId || incoming.senderId === userId) return;
          // The notice arrives before the message is saved: count again shortly after.
          for (const delay of [0, 700, 1600, 4000]) window.setTimeout(refreshUnreadMessages, delay);
          window.dispatchEvent(new CustomEvent(DM_RECEIVED_EVENT, { detail: incoming }));
          setNotice(incoming);
        })
        .subscribe();
    });
    return () => {
      cancelled = true;
      if (channel) void channel.unsubscribe();
    };
  }, [userId]);

  // Show a banner (and chime) unless you are already in that chat (or muted it).
  const [seenNotice, setSeenNotice] = useState<DmNotice | null>(null);
  if (notice !== seenNotice) {
    setSeenNotice(notice);
    const inThatChat = notice && pathname.replace(/\/$/, "") === `/social/messages/${notice.conversationId}`;
    if (notice && !inThatChat && !muted.has(notice.conversationId)) {
      setBanner(notice);
      setPhase("in");
      setShownAt((value) => value + 1);
    }
  }

  useEffect(() => {
    installSoundUnlock();
  }, []);
  // The chime plays once per banner shown.
  useEffect(() => {
    if (shownAt) playMessageSound("banner");
  }, [shownAt]);

  // Auto-hide after a few seconds (paused while hovered or focused).
  useEffect(() => {
    if (!banner || phase !== "in" || paused) return;
    const timer = window.setTimeout(() => setPhase("out"), 5000);
    return () => window.clearTimeout(timer);
  }, [banner, phase, paused, shownAt]);

  // Let the exit animation finish, then remove it.
  useEffect(() => {
    if (phase !== "out") return;
    const timer = window.setTimeout(() => {
      setBanner(null);
      setDrag(0);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [phase]);

  if (!banner) return null;
  return (
    <div className="dm-banner-wrap pointer-events-none fixed z-[80]" role="status" aria-live="polite">
      <div
        key={shownAt}
        data-phase={phase}
        onMouseEnter={() => setPaused(true)}
        onMouseLeave={() => setPaused(false)}
        onFocus={() => setPaused(true)}
        onBlur={() => setPaused(false)}
        onPointerDown={(event) => {
          if (event.pointerType !== "touch") return;
          dragStart.current = event.clientX;
        }}
        onPointerMove={(event) => {
          if (dragStart.current === null) return;
          setDrag(Math.min(0, event.clientX - dragStart.current));
        }}
        onPointerUp={() => {
          if (dragStart.current === null) return;
          dragStart.current = null;
          if (drag < -70) setPhase("out");
          else setDrag(0);
        }}
        onPointerCancel={() => {
          dragStart.current = null;
          setDrag(0);
        }}
        style={drag ? { transform: `translateX(${drag}px)`, opacity: Math.max(0.2, 1 + drag / 220), transition: "none" } : undefined}
        className="dm-banner pointer-events-auto flex w-full touch-pan-y items-center gap-3 rounded-2xl border border-white/10 bg-surface/95 p-2.5 pr-1.5 shadow-[0_16px_40px_rgb(0_0_0/0.6)] backdrop-blur-xl"
      >
        <button
          type="button"
          onClick={() => {
            setPhase("out");
            router.push(`/social/messages/${banner.conversationId}/`);
          }}
          className="flex min-w-0 flex-1 items-center gap-3 rounded-xl text-left focus-visible:outline-2 focus-visible:outline-white"
        >
          <Avatar displayName={banner.senderName} avatarUrl={banner.senderAvatar} size={40} />
          <span className="min-w-0">
            <span className="flex items-baseline gap-1.5">
              <span className="truncate text-sm font-bold text-white">{banner.senderName}</span>
              <span className="shrink-0 text-[11px] font-semibold text-white/50">now</span>
            </span>
            <span className="line-clamp-2 text-sm leading-snug break-words text-white/80">{banner.preview}</span>
          </span>
        </button>
        <button
          type="button"
          onClick={() => setPhase("out")}
          aria-label="Dismiss"
          className="grid size-9 shrink-0 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
        >
          <X aria-hidden className="size-4" />
        </button>
      </div>
    </div>
  );
}
