"use client";

import { useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";
import { messageSoundEnabled, playMessageSound, setMessageSoundEnabled } from "@/lib/sounds";

const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** On/off switch for the new-message sound (saved on this device). */
export function MessageSoundToggle() {
  const on = useSyncExternalStore(subscribe, messageSoundEnabled, () => true);
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl bg-surface p-4">
      <div className="flex min-w-0 items-center gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white/[0.07]">
          {on ? <Volume2 aria-hidden className="size-5 text-white" /> : <VolumeX aria-hidden className="size-5 text-white/70" />}
        </span>
        <div className="min-w-0">
          <p id="message-sound-label" className="text-[15px] font-bold text-white">
            Message sound
          </p>
          <p className="text-sm text-white/65">Play a chime when a new message arrives.</p>
        </div>
      </div>
      <div className="flex shrink-0 items-center gap-2">
        <button
          type="button"
          onClick={() => playMessageSound()}
          disabled={!on}
          className="min-h-9 rounded-full px-3 text-sm font-semibold text-white/80 hover:bg-white/10 hover:text-white disabled:opacity-40 focus-visible:outline-2 focus-visible:outline-white"
        >
          Play
        </button>
        <button
          type="button"
          role="switch"
          aria-checked={on}
          aria-labelledby="message-sound-label"
          onClick={() => {
            setMessageSoundEnabled(!on);
            for (const listener of listeners) listener();
            if (!on) playMessageSound();
          }}
          className={`relative h-7 w-12 shrink-0 rounded-full transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
            on ? "bg-vice-pink" : "bg-white/20"
          }`}
        >
          <span
            aria-hidden
            className={`absolute top-1 left-1 size-5 rounded-full bg-white shadow transition-transform duration-200 ${on ? "translate-x-5" : ""}`}
          />
        </button>
      </div>
    </div>
  );
}
