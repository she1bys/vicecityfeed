import type { LucideIcon } from "lucide-react";

/**
 * A phone app icon: a rounded glass square with a white glyph, like the apps
 * on the in-game phone. Optional badge (unread count).
 */
export function AppIcon({ Icon, size = "md", badge = 0, className = "" }: { Icon: LucideIcon; size?: "sm" | "md"; badge?: number; className?: string }) {
  const box = size === "sm" ? "size-10 rounded-[0.8rem]" : "size-[3.6rem] rounded-[1.1rem]";
  const glyph = size === "sm" ? "size-5" : "size-7";
  return (
    <span aria-hidden className={`app-icon relative grid shrink-0 place-items-center text-white ${box} ${className}`}>
      <Icon className={glyph} strokeWidth={1.9} />
      {badge > 0 ? (
        <span className="absolute -top-1.5 -right-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-vice-pink px-1 text-[11px] font-bold text-accent-ink tabular-nums ring-2 ring-black">
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </span>
  );
}
