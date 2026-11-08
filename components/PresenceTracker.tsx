"use client";

import { useShowActivity } from "@/lib/activity-status";
import { usePresence } from "@/lib/presence";
import { useAccount } from "@/lib/use-account";

/**
 * Shares "I'm on the site" for signed-in members (see lib/presence.ts), unless
 * they turned off "Show activity status"; then they don't see others' either.
 */
export function PresenceTracker() {
  const { userId } = useAccount();
  const showActivity = useShowActivity(userId);
  usePresence(showActivity ? userId : null);
  return null;
}
