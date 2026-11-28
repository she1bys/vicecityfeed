"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ChevronsUp, X } from "lucide-react";
import { BadgeIcon } from "@/components/reputation/BadgeIcon";
import { PROGRESS_EVENT, takeExpectedProgress } from "@/lib/progress-events";
import { loadSupabase } from "@/lib/supabase";
import {
  newAchievements,
  statsFromRow,
  TOWN_KEYS,
  type Achievement,
  type SeenAchievements,
} from "@/lib/reputation";
import { useAccount } from "@/lib/use-account";
import { useSitePath } from "@/lib/use-site-path";

const SHOW_MS = 6000;
const LEAVE_MS = 350;
// Re-check on page changes at most this often (posts liked by others, approved suggestions).
const RECHECK_MS = 30_000;

const storageKey = (userId: string) => `vcf-achievements:${userId}`;

function readSeen(userId: string): SeenAchievements | null {
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    if (!raw) return null;
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object") return null;
    const { badges, level } = value as { badges?: unknown; level?: unknown };
    if (!Array.isArray(badges) || typeof level !== "number") return null;
    return { badges: badges.filter((id): id is string => typeof id === "string"), level };
  } catch {
    return null;
  }
}

function writeSeen(userId: string, seen: SeenAchievements) {
  try {
    window.localStorage.setItem(storageKey(userId), JSON.stringify(seen));
  } catch {
    // Private mode or storage full: the banner just may show again later.
  }
}

/**
 * The "mission complete" moment: when a signed-in member earns a badge or a
 * new level, a wide band crosses the screen with its name. It closes by
 * itself (it waits while you point at or focus it) or with the close button.
 */
export function AchievementBanner() {
  const { userId, profile } = useAccount();
  const pathname = useSitePath();
  const [queue, setQueue] = useState<Achievement[]>([]);
  const [phase, setPhase] = useState<"in" | "out">("in");
  const [paused, setPaused] = useState(false);
  const lastCheck = useRef(0);
  const inFlight = useRef(false);
  const disabled = useRef(false);

  const check = useCallback(async (force: boolean) => {
    if (!userId || disabled.current || inFlight.current) return;
    if (!force && Date.now() - lastCheck.current < RECHECK_MS) return;
    inFlight.current = true;
    lastCheck.current = Date.now();
    try {
      const supabase = await loadSupabase();
      if (!supabase) return;
      const { data, error, status } = await supabase.rpc("member_reputation", { p_member: userId, p_town_keys: TOWN_KEYS });
      if (error) {
        // The database function isn't there yet (run supabase/schema.sql): stop asking.
        if (status === 404 || error.code === "PGRST202") disabled.current = true;
        return;
      }
      const stats = statsFromRow(data);
      if (!stats) return;
      const { announce, seen } = newAchievements(readSeen(userId), stats);
      writeSeen(userId, seen);
      if (announce.length > 0) setQueue((current) => [...current, ...announce]);
    } finally {
      inFlight.current = false;
    }
  }, [userId]);

  // On sign-in and on page changes (throttled).
  useEffect(() => {
    void check(takeExpectedProgress());
  }, [check, pathname]);

  // Straight after something that can earn rep (a post, a place found).
  useEffect(() => {
    let timer = 0;
    const onProgress = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => void check(true), 400);
    };
    window.addEventListener(PROGRESS_EVENT, onProgress);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(PROGRESS_EVENT, onProgress);
    };
  }, [check]);

  const current = queue[0] ?? null;

  const leaving = useRef(false);
  const dismiss = useCallback(() => {
    if (leaving.current) return;
    leaving.current = true;
    setPhase("out");
    window.setTimeout(() => {
      leaving.current = false;
      setQueue((items) => items.slice(1));
      setPhase("in");
      setPaused(false);
    }, LEAVE_MS);
  }, []);

  useEffect(() => {
    if (!current || paused || phase === "out") return;
    const timer = window.setTimeout(dismiss, SHOW_MS);
    return () => window.clearTimeout(timer);
  }, [current, paused, phase, dismiss]);

  if (!userId) return null;

  const kicker = current?.kind === "level" ? "Level up" : "Badge earned";
  const title = current ? (current.kind === "level" ? `Level ${current.level.level}` : current.badge.title) : "";
  const detail = current
    ? current.kind === "level"
      ? `You're now a ${current.level.title}.`
      : current.badge.description
    : "";
  const key = current ? (current.kind === "level" ? `level-${current.level.level}` : current.badge.id) : "";

  return (
    <div role="status" aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[30%] z-[90]">
      {current ? (
        <div
          key={key}
          data-achievement={key}
          data-state={phase}
          className="achievement-band pointer-events-auto relative border-y border-white/30 bg-black shadow-[0_0_60px_rgb(0_0_0/0.6)] px-4 py-6 sm:py-8"
          onPointerEnter={() => setPaused(true)}
          onPointerLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
        >
          <div className="mx-auto flex max-w-3xl items-center gap-4 pr-10 sm:gap-6">
            <span className="achievement-medal inline-flex size-14 shrink-0 items-center justify-center rounded-full bg-vice-pink text-accent-ink sm:size-20">
              {current.kind === "level" ? (
                <ChevronsUp aria-hidden className="size-7 sm:size-10" />
              ) : (
                <BadgeIcon icon={current.badge.icon} className="size-7 sm:size-10" />
              )}
            </span>
            <div className="achievement-text min-w-0">
              <p className="leonida-kicker">{kicker}</p>
              <p className="poster-title mt-1 text-4xl break-words text-white sm:text-6xl">{title}</p>
              <p className="mt-2 text-sm text-white/85 sm:text-base">
                {detail}
                {profile ? (
                  <>
                    {" "}
                    <Link
                      href={`/u/${profile.handle}/#profile-reputation`}
                      onClick={dismiss}
                      className="font-semibold text-white underline underline-offset-4 hover:text-vice-pink focus-visible:outline-2 focus-visible:outline-white"
                    >
                      See your badges
                    </Link>
                  </>
                ) : null}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Close"
            className="absolute top-2 right-2 inline-flex size-11 items-center justify-center rounded-full text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
          >
            <X aria-hidden className="size-5" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
