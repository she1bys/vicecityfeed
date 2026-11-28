"use client";

import { useEffect, useState } from "react";
import { getImageProps, type StaticImageData } from "next/image";
import { usePresence } from "@/lib/use-presence";
import sunsetWide from "@/public/art/leonida-sunset.jpg";
import sunsetTall from "@/public/art/leonida-sunset-phone.jpg";
import dockWide from "@/public/art/jason-lucia-dock.jpg";
import rooftopTall from "@/public/art/phone-wallpaper.jpg";

type Art = { wide: StaticImageData; tall: StaticImageData; alt: string };

/** Rockstar's artwork, a wide crop for computers and a tall one for phones. */
export const LOADING_ART: Art[] = [
  { wide: sunsetWide, tall: sunsetTall, alt: "Jason and Lucia at sunset on a Vice City beach, official Grand Theft Auto VI artwork" },
  { wide: dockWide, tall: rooftopTall, alt: "Jason and Lucia in Vice City, official Grand Theft Auto VI artwork" },
];

/** Tips shown while a page loads: things about Leonida (from Rockstar's map) and the site. */
export const LEONIDA_TIPS = [
  "Leonida has five counties: Lummox, Kelly, Leonard, Vice-Dale and Mariana.",
  "Mark places as found on the Map to fill your progress tracker.",
  "On a phone, the menu button opens your phone and all its apps.",
  "Know where an ATM or a shop is? Suggest it on the Map.",
  "Drag songs on Leonida Radio to change the play order.",
  "The Leonida Keys run south from the mainland all the way to Key Lento.",
  "Open a place on the Map and tap Copy link to share it.",
  "Post your theories, clips and screenshots on Snapmatic.",
  "Mount Kalaga National Park covers the hills of northern Leonida.",
  "VCIA is Vice City International Airport, west of Downtown.",
];

function artSources(art: Art) {
  const shared = { alt: art.alt, sizes: "100vw", quality: 70 } as const;
  const wide = getImageProps({ ...shared, src: art.wide }).props;
  const { srcSet: tallSrcSet, ...image } = getImageProps({ ...shared, src: art.tall, loading: "eager" }).props;
  return { wideSrcSet: wide.srcSet, tallSrcSet, image };
}

/** Warms the browser cache with a loading screen's art (called when the browser is idle). */
export function preloadLoadingArt(index: number) {
  const { wideSrcSet, tallSrcSet } = artSources(LOADING_ART[index % LOADING_ART.length]);
  const img = new window.Image();
  img.sizes = "100vw";
  img.srcset = (window.matchMedia("(min-width: 768px)").matches ? wideSrcSet : tallSrcSet) ?? "";
}

/**
 * A game-style loading screen for page changes that take a while: Rockstar's
 * art, a Leonida tip (a new one every few seconds) and a spinner. It only
 * appears for slow page changes, so quick ones stay instant.
 */
export function LoadingScreen({ show, seed }: { show: boolean; seed: number }) {
  const { mounted, state } = usePresence(show);
  const [ticks, setTicks] = useState(0);

  useEffect(() => {
    if (!show) return;
    const timer = window.setInterval(() => setTicks((value) => value + 1), 4000);
    return () => window.clearInterval(timer);
  }, [show]);

  if (!mounted) return null;
  const art = LOADING_ART[seed % LOADING_ART.length];
  const tip = LEONIDA_TIPS[(seed + ticks) % LEONIDA_TIPS.length];
  const { wideSrcSet, tallSrcSet, image } = artSources(art);

  return (
    <div role="status" aria-live="polite" data-loading-screen data-state={state} className="loading-screen fx fixed inset-0 z-[95] overflow-hidden bg-black">
      <picture>
        <source media="(min-width: 768px)" srcSet={wideSrcSet} />
        <source srcSet={tallSrcSet} />
        <img {...image} alt={image.alt} className="loading-art absolute inset-0 size-full object-cover" />
      </picture>
      <div aria-hidden className="loading-shade absolute inset-0" />
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-6 px-5 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))] md:px-10 md:pb-10">
        <div className="max-w-xl">
          <p className="leonida-kicker">Leonida tip</p>
          <p key={tip} className="fx-enter mt-2 text-base leading-snug font-semibold text-white md:text-xl">
            {tip}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-3 text-white">
          <span aria-hidden className="loading-spinner" />
          <span className="text-sm font-bold tracking-[0.14em] uppercase">Loading</span>
        </div>
      </div>
    </div>
  );
}
