"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import {
  BatteryFull,
  Bell,
  Bookmark,
  Compass,
  Globe,
  LogIn,
  Map as MapIcon,
  MessageCircle,
  Newspaper,
  Radio,
  Search,
  Settings,
  Signal,
  UserRound,
  UsersRound,
  Wifi,
  X,
  type LucideIcon,
} from "lucide-react";
import { AppIcon } from "@/components/phone/AppIcon";
import { SocialGlyph } from "@/components/SocialGlyph";
import { isLiveSocialHref, SOCIAL_LINKS } from "@/lib/site";
import { openSearch } from "@/lib/search-store";
import { useAccount } from "@/lib/use-account";
import { usePresence } from "@/lib/use-presence";
import { useUnreadMessages, useUnreadNotifications } from "@/lib/use-unread";
import wallpaper from "@/public/art/phone-wallpaper.jpg";

type App = { label: string; Icon: LucideIcon; href?: string; onOpen?: () => void; badge?: number };

const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });
const dateFormat = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" });

/** The time, kept current while the phone is open. */
function useNow() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(timer);
  }, []);
  return now;
}

function AppTile({ app, onDone }: { app: App; onDone: () => void }) {
  const label = app.badge ? `${app.label}, ${app.badge} new` : app.label;
  const body = (
    <>
      <AppIcon Icon={app.Icon} badge={app.badge} />
      <span className="max-w-full truncate text-[12px] font-semibold text-white [text-shadow:0_1px_3px_rgb(0_0_0/0.8)]">{app.label}</span>
    </>
  );
  const tileClass =
    "tap-press flex w-full flex-col items-center gap-1.5 rounded-2xl py-1.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";
  if (app.href) {
    return (
      <Link href={app.href} aria-label={label} onClick={onDone} className={tileClass}>
        {body}
      </Link>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      onClick={() => {
        onDone();
        app.onOpen?.();
      }}
      className={tileClass}
    >
      {body}
    </button>
  );
}

function PhoneScreen({ state, onClose }: { state: "open" | "closed"; onClose: () => void }) {
  const now = useNow();
  const { profile, userId } = useAccount();
  const messages = useUnreadMessages(userId);
  const notifications = useUnreadNotifications(userId);
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  // Focus starts on Close; Tab stays inside the phone; Escape closes it.
  useEffect(() => {
    closeRef.current?.focus();
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !dialogRef.current) return;
      const focusable = [...dialogRef.current.querySelectorAll<HTMLElement>("a[href], button:not([disabled])")];
      const first = focusable[0];
      const last = focusable.at(-1);
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }
    document.addEventListener("keydown", onKey);
    return () => {
      root.style.overflow = before;
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const apps: App[] = [
    { label: "Articles", Icon: Newspaper, href: "/" },
    { label: "Browser", Icon: Globe, href: "/browser/" },
    { label: "Alerts", Icon: Bell, href: "/social/notifications/", badge: notifications },
    { label: "Saved", Icon: Bookmark, href: "/saved/" },
    { label: "Explore", Icon: Compass, href: "/social/search/" },
    { label: "Search", Icon: Search, onOpen: openSearch },
    { label: "Settings", Icon: Settings, href: "/settings/preferences/" },
    profile
      ? { label: "Profile", Icon: UserRound, href: `/u/${profile.handle}/` }
      : { label: "Sign in", Icon: LogIn, href: "/login/" },
  ];
  const dock: App[] = [
    { label: "Snapmatic", Icon: UsersRound, href: "/social/" },
    { label: "Messages", Icon: MessageCircle, href: "/social/messages/", badge: messages },
    { label: "Map", Icon: MapIcon, href: "/map/" },
    { label: "Radio", Icon: Radio, href: "/album/" },
  ];
  const links = SOCIAL_LINKS.filter((link) => link.href.endsWith("/rss.xml") || isLiveSocialHref(link.href));

  return (
    <div
      ref={dialogRef}
      role="dialog"
      aria-modal="true"
      aria-label="Phone"
      data-phone-home
      data-state={state}
      className="phone-home fx fx-rise fixed inset-0 z-[80] overflow-hidden bg-black"
    >
      <Image
        src={wallpaper}
        alt="Jason and Lucia on a Vice City rooftop at dusk, official Grand Theft Auto VI artwork"
        fill
        sizes="100vw"
        quality={70}
        placeholder="blur"
        className="-z-10 object-cover"
      />
      <div aria-hidden className="phone-home-shade absolute inset-0 -z-10" />

      {/* Scrolls on short screens instead of squeezing the apps. */}
      <div className="absolute inset-0 overflow-y-auto overscroll-contain">
      <div className="flex min-h-full flex-col [&>*]:shrink-0">
      {/* Status bar (decoration) and Close. */}
      <div className="flex items-center justify-between px-5 pt-[max(0.6rem,env(safe-area-inset-top))]">
        <span aria-hidden className="text-sm font-bold text-white tabular-nums">
          {timeFormat.format(now)}
        </span>
        <span aria-hidden className="flex items-center gap-1.5 text-white">
          <Signal className="size-4" />
          <Wifi className="size-4" />
          <BatteryFull className="size-5" />
        </span>
      </div>
      <div className="flex justify-end px-3">
        <button
          ref={closeRef}
          type="button"
          onClick={onClose}
          aria-label="Close phone"
          className="tap-press grid size-11 place-items-center rounded-full bg-black/35 text-white focus-visible:outline-2 focus-visible:outline-white"
        >
          <X aria-hidden className="size-5" />
        </button>
      </div>

      {/* Clock widget. */}
      <div className="px-6 pt-2 text-center">
        <p className="poster-title text-[clamp(3.2rem,11svh,4.6rem)] text-white tabular-nums [text-shadow:0_2px_24px_rgb(0_0_0/0.45)]">{timeFormat.format(now).replace(/\s?[AP]M$/, "")}</p>
        <p className="mt-1 text-sm font-semibold text-white/90">{dateFormat.format(now)} · Leonida</p>
      </div>

      <nav aria-label="Apps" className="mt-auto px-4">
        <ul className="grid grid-cols-4 gap-x-2 gap-y-4">
          {apps.map((app) => (
            <li key={app.label}>
              <AppTile app={app} onDone={onClose} />
            </li>
          ))}
        </ul>
        {links.length > 0 ? (
          <div className="mt-5 flex items-center justify-center gap-2">
            <span className="text-xs font-semibold text-white/80">Follow us</span>
            {links.map((link) => {
              const external = !link.href.startsWith("/");
              return (
                <a
                  key={link.label}
                  href={link.href}
                  aria-label={link.label}
                  {...(external ? { target: "_blank", rel: "noreferrer noopener" } : {})}
                  className="tap-press grid size-11 place-items-center rounded-full bg-black/35 text-white focus-visible:outline-2 focus-visible:outline-white"
                >
                  <SocialGlyph label={link.label} />
                </a>
              );
            })}
          </div>
        ) : null}
      </nav>

      {/* Dock. */}
      <nav aria-label="Favourite apps" className="phone-dock mx-3 mt-4 mb-[max(0.75rem,env(safe-area-inset-bottom))] rounded-[1.75rem] px-2 py-2.5">
        <ul className="grid grid-cols-4 gap-x-2">
          {dock.map((app) => (
            <li key={app.label}>
              <AppTile app={app} onDone={onClose} />
            </li>
          ))}
        </ul>
      </nav>
      </div>
      </div>
    </div>
  );
}

/**
 * Phones: the menu button opens this, a phone home screen in the style of
 * the game's phone (wallpaper, clock, app grid and dock).
 */
export function PhoneHome({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { mounted, state } = usePresence(open);
  if (!mounted) return null;
  return createPortal(<PhoneScreen state={state} onClose={onClose} />, document.body);
}
