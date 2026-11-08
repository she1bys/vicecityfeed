"use client";

import { useState } from "react";
import { Activity } from "lucide-react";
import { saveShowActivity } from "@/app/actions/preferences";
import { setShowActivityLocal, useShowActivity } from "@/lib/activity-status";
import { useAccount } from "@/lib/use-account";

/** On/off switch for "Active now" and "In the chat", saved to the account. */
export function ActivityStatusToggle() {
  const { userId } = useAccount();
  const value = useShowActivity(userId);
  const [error, setError] = useState(false);
  const on = value !== false;

  return (
    <div className="py-4 md:py-6">
      <div className="flex items-center justify-between gap-4 rounded-2xl bg-surface p-4">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/[0.07]">
            <Activity aria-hidden className={`size-5 ${on ? "text-white" : "text-white/60"}`} />
          </span>
          <div className="min-w-0">
            <p id="activity-status-label" className="text-[15px] font-bold text-white">
              Show activity status
            </p>
            <p id="activity-status-hint" className="text-sm text-white/65">
              Let people you message see when you&apos;re active or in your chat. When it&apos;s off, you won&apos;t see theirs either.
            </p>
          </div>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="activity-status-label"
          aria-describedby="activity-status-hint"
          disabled={!userId || value === null}
          onClick={async () => {
            if (!userId) return;
            const next = !on;
            setError(false);
            setShowActivityLocal(userId, next);
            const result = await saveShowActivity(next).catch(() => ({ ok: false }));
            if (!result.ok) {
              setShowActivityLocal(userId, !next);
              setError(true);
            }
          }}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors disabled:opacity-60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
            on ? "bg-vice-pink" : "bg-white/20"
          }`}
        >
          <span
            aria-hidden
            className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform duration-200 ${on ? "translate-x-5" : ""}`}
          />
        </button>
      </div>
      <p role="status" className="mt-2 min-h-5 px-1 text-sm text-[#ff8a8a]">
        {error ? "Couldn't save that. Try again." : ""}
      </p>
    </div>
  );
}
