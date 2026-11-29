"use client";

import { useEffect, useState, type ReactNode } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import mapPreview from "@/public/map/leonida-preview.webp";
import { OFFICIAL_PLACES } from "@/lib/map-places";
import {
  levelFor,
  reputationPoints,
  statsFromRow,
  TOWN_KEYS,
  type ReputationStats,
} from "@/lib/reputation";
import { loadSupabase } from "@/lib/supabase";
import { useAccount } from "@/lib/use-account";

type Progress = { found: number; total: number; stats: ReputationStats | null };

const tile =
  "postcard-card group relative flex min-h-56 flex-col overflow-hidden rounded-2xl border border-white/10 bg-surface p-5 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white sm:p-6";
const go = "mt-auto inline-flex items-center gap-1.5 pt-5 text-sm font-bold text-white underline-offset-4 group-hover:underline";
const number = (value: number) => value.toLocaleString("en-US");

function MapArt() {
  return (
    <>
      <Image src={mapPreview} alt="" fill sizes="(min-width: 768px) 50vw, 100vw" className="postcard-art object-cover object-[50%_40%] opacity-35" />
      <span aria-hidden className="absolute inset-0 bg-linear-to-r from-surface via-surface/85 to-surface/30" />
    </>
  );
}

function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const percent = max > 0 ? Math.round((Math.min(value, max) / max) * 100) : 0;
  return (
    <span
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
      className="relative mt-4 block h-2.5 overflow-hidden rounded-full bg-white/15"
    >
      <span className="block h-full rounded-full bg-vice-pink" style={{ width: `${percent}%` }} />
    </span>
  );
}

function Heading({ title }: { title: string }) {
  return (
    <>
      <p className="leonida-kicker">Your Leonida</p>
      <h2 id="progress-title" className="poster-title mt-2 text-5xl text-white sm:text-6xl">
        {title}
      </h2>
      <span aria-hidden className="title-rule mt-4" />
    </>
  );
}

/** Not signed in: where to start. */
function Invite() {
  return (
    <>
      <Heading title="Make your mark" />
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Link href="/map/" className={tile}>
          <MapArt />
          <span className="relative flex flex-1 flex-col">
            <span className="poster-title text-4xl text-white">{OFFICIAL_PLACES.length} places to find</span>
            <span className="mt-2 max-w-sm text-base text-white/85">Explore Rockstar&apos;s map of Leonida and tick places off as you find them.</span>
            <span className={go}>
              Open the Map <ArrowRight aria-hidden className="size-4" />
            </span>
          </span>
        </Link>
        <Link href="/signup/" className={tile}>
          <span className="poster-title text-4xl text-white">Earn rep and badges</span>
          <span className="mt-2 max-w-sm text-base text-white/85">
            Join Vice City Feed to level up for posting, getting likes and exploring the Map.
          </span>
          <span className={go}>
            Join <ArrowRight aria-hidden className="size-4" />
          </span>
        </Link>
      </div>
    </>
  );
}

/**
 * Home: your progress (places found on the Map, your level), or for visitors
 * an invitation to start. Rendered in the browser, so the cached home page
 * stays the same for everyone.
 */
export function HomeProgress() {
  const { userId, profile, ready } = useAccount();
  const [progress, setProgress] = useState<Progress | null>(null);

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;
    void loadSupabase().then(async (supabase) => {
      if (!supabase) return;
      const [found, staff, reputation] = await Promise.all([
        supabase.from("map_found").select("*", { count: "exact", head: true }).eq("user_id", userId),
        supabase.from("map_locations").select("*", { count: "exact", head: true }),
        supabase.rpc("member_reputation", { p_member: userId, p_town_keys: TOWN_KEYS }),
      ]);
      if (cancelled) return;
      const total = OFFICIAL_PLACES.length + (staff.count ?? 0);
      setProgress({
        found: Math.min(found.count ?? 0, total),
        total,
        stats: reputation.error ? null : statsFromRow(reputation.data),
      });
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  const section = (children: ReactNode) => (
    <section aria-labelledby="progress-title" className="mx-auto max-w-7xl px-4 pt-14 sm:pt-20 md:px-6" data-home-progress>
      {children}
    </section>
  );

  // Signed out (or an old sign-in cookie).
  if (ready && !userId) return section(<Invite />);

  if (!progress) {
    // Before we know: visitors see the invitation, members a placeholder the
    // same size (CSS picks from the first frame, so nothing jumps).
    return section(
      <>
        <div className="signed-out-only">
          <Invite />
        </div>
        <div aria-hidden className="signed-in-only">
          <span className="skeleton block h-3 w-28 rounded-full" />
          <span className="skeleton mt-4 block h-12 w-72 max-w-full rounded-xl" />
          <div className="mt-10 grid gap-4 md:grid-cols-2">
            <span className="skeleton block h-56 rounded-2xl" />
            <span className="skeleton block h-56 rounded-2xl" />
          </div>
        </div>
      </>,
    );
  }

  const level = progress.stats ? levelFor(reputationPoints(progress.stats)) : null;
  return section(
    <>
      <Heading title="Your progress" />
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        <Link href="/map/" className={tile} data-progress-map>
          <MapArt />
          <span className="relative flex flex-1 flex-col">
            <span className="text-sm font-semibold text-white/85">Map progress</span>
            <span className="mt-1 text-white">
              <span className="poster-title text-5xl tabular-nums">{number(progress.found)}</span>
              <span className="ml-2 text-base text-white/85">of {number(progress.total)} places found</span>
            </span>
            <Bar value={progress.found} max={progress.total} label="Places found on the Map" />
            <span className={go}>
              {progress.found === 0 ? "Start exploring" : "Keep exploring"} <ArrowRight aria-hidden className="size-4" />
            </span>
          </span>
        </Link>
        {level ? (
          <Link href={profile ? `/u/${profile.handle}/#profile-reputation` : "/map/"} className={tile} data-progress-level>
            <span className="text-sm font-semibold text-white/85">Reputation</span>
            <span className="mt-1 flex items-baseline gap-3 text-white">
              <span className="poster-title text-5xl">Level {level.level}</span>
              <span className="text-base font-semibold">{level.title}</span>
            </span>
            <Bar value={level.points - level.floor} max={level.next - level.floor} label={`Progress to level ${level.level + 1}`} />
            <span className="mt-2 text-sm text-white/80">
              {number(level.points)} rep · {number(level.next - level.points)} to level {level.level + 1}
            </span>
            <span className={go}>
              See your badges <ArrowRight aria-hidden className="size-4" />
            </span>
          </Link>
        ) : null}
      </div>
    </>,
  );
}
