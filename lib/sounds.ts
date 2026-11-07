"use client";

/**
 * Message sound: a short two-note chime made with the Web Audio API (no file
 * to download). Browsers only allow sound after the person has interacted
 * with the page, so the audio is unlocked on the first tap or key press.
 * The on/off switch lives on this device (Settings > Preferences).
 */
const SETTING_KEY = "vcf-message-sound";
let context: AudioContext | null = null;
let unlockInstalled = false;

export function messageSoundEnabled(): boolean {
  try {
    return localStorage.getItem(SETTING_KEY) !== "off";
  } catch {
    return true;
  }
}

export function setMessageSoundEnabled(on: boolean): void {
  try {
    if (on) localStorage.removeItem(SETTING_KEY);
    else localStorage.setItem(SETTING_KEY, "off");
  } catch {
    // Storage can be unavailable; the sound then stays on.
  }
}

function audio(): AudioContext | null {
  if (typeof window === "undefined" || typeof AudioContext === "undefined") return null;
  context ??= new AudioContext();
  if (context.state === "suspended") void context.resume().catch(() => undefined);
  return context;
}

/** Call once (e.g. from a component mounted on every page). */
export function installSoundUnlock(): void {
  if (unlockInstalled || typeof window === "undefined") return;
  unlockInstalled = true;
  const unlock = () => {
    audio();
    window.removeEventListener("pointerdown", unlock);
    window.removeEventListener("keydown", unlock);
  };
  window.addEventListener("pointerdown", unlock, { passive: true });
  window.addEventListener("keydown", unlock);
}

let lastPlayed = 0;

/** A soft rising chime; quieter inside an open chat. Several messages at once play it once. */
export function playMessageSound(volume: "banner" | "chat" = "banner"): void {
  if (!messageSoundEnabled()) return;
  const now = Date.now();
  if (now - lastPlayed < 400) return;
  lastPlayed = now;
  const ctx = audio();
  if (!ctx || ctx.state !== "running") return;
  const peak = volume === "chat" ? 0.06 : 0.11;
  const start = ctx.currentTime + 0.01;
  const notes: [number, number][] = [
    [880, 0],
    [1318.5, 0.085],
  ];
  for (const [frequency, offset] of notes) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(frequency, start + offset);
    gain.gain.setValueAtTime(0.0001, start + offset);
    gain.gain.exponentialRampToValueAtTime(peak, start + offset + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + 0.22);
    osc.connect(gain).connect(ctx.destination);
    osc.start(start + offset);
    osc.stop(start + offset + 0.25);
  }
}
