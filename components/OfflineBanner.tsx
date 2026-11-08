"use client";

import { useEffect, useState } from "react";
import { Wifi, WifiOff } from "lucide-react";
import { useOnline } from "@/lib/use-online";
import { usePresentValue } from "@/lib/use-presence";

type Notice = "offline" | "back";

/**
 * "You're offline" while the connection is down, then "Back online" for a
 * moment. Slides in and out; never moves the page.
 */
export function OfflineBanner() {
  const online = useOnline();
  const [back, setBack] = useState(false);
  const [wasOffline, setWasOffline] = useState(false);
  if (!online && !wasOffline) setWasOffline(true);
  if (online && wasOffline) {
    setWasOffline(false);
    setBack(true);
  }
  useEffect(() => {
    if (!back) return;
    const timer = window.setTimeout(() => setBack(false), 2500);
    return () => window.clearTimeout(timer);
  }, [back]);

  const notice: Notice | null = !online ? "offline" : back ? "back" : null;
  const { item, state } = usePresentValue(notice);

  return (
    <div className="offline-banner-wrap pointer-events-none fixed z-[85]" role="status" aria-live="polite">
      {item ? (
        <p
          data-state={state}
          data-offline={item === "offline" ? "" : undefined}
          className="fx fx-rise mx-auto flex w-max max-w-full items-center gap-2 rounded-full border border-white/12 bg-raised px-4 py-2.5 text-sm font-semibold text-white shadow-[0_10px_30px_rgb(0_0_0/0.5)]"
        >
          {item === "offline" ? (
            <>
              <WifiOff aria-hidden className="size-4 shrink-0 text-[#ffb36b]" />
              You&apos;re offline. Messages will send when you&apos;re back.
            </>
          ) : (
            <>
              <Wifi aria-hidden className="size-4 shrink-0 text-[#5ee8a0]" />
              Back online
            </>
          )}
        </p>
      ) : null}
    </div>
  );
}
