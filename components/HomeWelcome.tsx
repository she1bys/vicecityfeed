"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Avatar } from "@/components/account/Avatar";
import { useAccount } from "@/lib/use-account";

/**
 * Signed-in members see their avatar and name at the top of the home page.
 * Rendered in the browser so the cached home page stays the same for everyone.
 */
export function HomeWelcome() {
  const { profile, ready, userId } = useAccount();
  // Signed out after all (an old cookie): nothing to keep space for.
  if (ready && !userId) return null;

  if (!profile) {
    // Shown only to signed-in visitors (CSS, from the first frame) while the
    // profile loads, at the card's exact size, so nothing below moves.
    return (
      <div aria-hidden className="signed-in-only mx-auto max-w-7xl px-4 pt-4 md:px-6">
        <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-surface px-4 py-3.5 sm:px-5">
          <span className="skeleton size-[60px] shrink-0 rounded-full" />
          <span className="flex min-w-0 flex-1 flex-col gap-2">
            <span className="skeleton block h-5 w-48 max-w-full rounded-full" />
            <span className="skeleton block h-3.5 w-24 rounded-full" />
          </span>
        </div>
      </div>
    );
  }

  return (
    <section aria-label="Your account" className="mx-auto max-w-7xl px-4 pt-4 md:px-6">
      <Link
        href="/settings/profile/"
        className="flex items-center gap-4 rounded-2xl border border-white/10 bg-surface px-4 py-3.5 transition-colors hover:border-white/25 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white sm:px-5"
      >
        <Avatar
          displayName={profile.displayName}
          avatarUrl={profile.avatarUrl}
          size={56}
          className="ring-2 ring-vice-pink ring-offset-2 ring-offset-surface"
        />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-lg font-bold text-white">
            Welcome back, {profile.displayName}
          </span>
          <span className="block truncate text-sm text-white/75">
            @{profile.handle}
            {profile.avatarUrl ? "" : " · Choose an avatar for your profile"}
          </span>
        </span>
        <ChevronRight aria-hidden className="size-5 shrink-0 text-white/80" />
      </Link>
    </section>
  );
}
