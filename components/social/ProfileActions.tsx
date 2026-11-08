"use client";

import { useState } from "react";
import Link from "next/link";
import { Ban, Mail } from "lucide-react";
import { startConversation } from "@/app/actions/messages";
import { FollowButton } from "@/components/social/FollowButton";
import { BlockConfirmDialog, useProfileBlock } from "@/components/social/ProfileBlock";
import { outlinePillClass } from "@/components/pills";
import { useAccount } from "@/lib/use-account";
import { usePresence } from "@/lib/use-presence";

/** Edit profile for the owner; Message, Block and Follow for everyone else. */
export function ProfileActions({ profileId, handle }: { profileId: string; handle: string }) {
  const { userId } = useAccount();
  const { iBlocked, blockedMe, pending, change } = useProfileBlock();
  const [confirming, setConfirming] = useState(false);
  const confirmView = usePresence(confirming);

  if (userId === profileId) {
    return (
      <Link href="/settings/profile/" className={outlinePillClass("px-4 text-sm font-semibold")}>
        Edit profile
      </Link>
    );
  }

  if (iBlocked) {
    return (
      <button
        type="button"
        disabled={pending}
        onClick={() => change(false)}
        aria-label={`Unblock @${handle}`}
        className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#ff8a8a]/60 px-5 text-sm font-bold text-[#ff8a8a] transition-colors hover:bg-[#ff8a8a]/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white disabled:opacity-70"
      >
        Unblock
      </button>
    );
  }
  // They blocked you: nothing to offer.
  if (blockedMe) return null;

  return (
    <div className="flex gap-2">
      {userId ? (
        <>
          <form action={startConversation.bind(null, profileId)}>
            <button type="submit" aria-label={`Message @${handle}`} className={outlinePillClass("size-11")}>
              <Mail aria-hidden className="size-5" />
            </button>
          </form>
          <button
            type="button"
            onClick={() => setConfirming(true)}
            aria-label={`Block @${handle}`}
            className={outlinePillClass("size-11")}
          >
            <Ban aria-hidden className="size-5" />
          </button>
        </>
      ) : null}
      <FollowButton profileId={profileId} handle={handle} />
      {confirmView.mounted ? (
        <BlockConfirmDialog
          handle={handle}
          closing={confirmView.state === "closed"}
          onClose={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false);
            change(true);
          }}
        />
      ) : null}
    </div>
  );
}
