import Link from "next/link";
import { getImageProps } from "next/image";
import { ArrowDown, Map as MapIcon, UsersRound } from "lucide-react";
import wideArt from "@/public/art/leonida-skyline.jpg";
import tallArt from "@/public/art/leonida-skyline-phone.jpg";

const ART_ALT = "Palm trees and the Vice City skyline across the water at sunset, from official Grand Theft Auto VI artwork";

// Side by side on phones too (two fit a 320px screen).
const primaryButton =
  "tap-press inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full bg-vice-pink px-4 text-sm font-bold sm:gap-2 sm:px-6 sm:text-[15px] text-accent-ink transition-[background-color,color,box-shadow,transform] duration-300 ease-out hover:bg-white hover:text-black hover:shadow-[0_0_14px_rgb(var(--accent-rgb)/0.6),0_0_34px_rgb(var(--accent-rgb)/0.35)] focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white";
const secondaryButton =
  "tap-press inline-flex min-h-12 items-center justify-center gap-1.5 rounded-full border border-white/35 bg-black/35 px-4 text-sm font-bold sm:gap-2 sm:px-6 sm:text-[15px] text-white transition-[background-color,border-color,transform] duration-300 ease-out hover:border-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white";

/**
 * The home page's opening scene: the background of Rockstar's sunset beach
 * artwork, palms and the Vice City skyline without the characters (a wide
 * version for computers, a tall one for phones), "Welcome to Leonida",
 * and the ways in: the map, Snapmatic and the latest stories.
 */
export function LeonidaHero() {
  const shared = { alt: ART_ALT, sizes: "100vw", quality: 72 } as const;
  const {
    props: { srcSet: wideSrcSet },
  } = getImageProps({ ...shared, src: wideArt });
  const {
    props: { srcSet: tallSrcSet, ...image },
  } = getImageProps({ ...shared, src: tallArt, loading: "eager", fetchPriority: "high" });

  return (
    <section aria-labelledby="leonida-title" data-leonida-hero className="leonida-hero relative isolate flex overflow-hidden">
      <picture>
        <source media="(min-width: 768px)" srcSet={wideSrcSet} />
        <source srcSet={tallSrcSet} />
        {/* eslint-disable-next-line jsx-a11y/alt-text -- alt comes from getImageProps */}
        <img {...image} className="leonida-hero-art absolute inset-x-0 -z-10 w-full object-cover" />
      </picture>
      <div aria-hidden className="leonida-hero-shade absolute inset-0 -z-10" />
      <div aria-hidden className="leonida-hero-lines absolute inset-0 -z-10" />

      <div className="mx-auto flex w-full max-w-7xl flex-col justify-end px-4 pt-10 pb-10 md:justify-center md:px-6 md:pb-16">
        <p className="reveal leonida-kicker">
          <span className="sm:hidden">GTA VI · State of Leonida</span>
          <span className="max-sm:hidden">Grand Theft Auto VI · State of Leonida</span>
        </p>
        <h1 id="leonida-title" className="reveal poster-title text-white mt-2.5 text-[3.1rem] sm:mt-3 sm:text-[5.5rem] lg:text-[8rem]">
          <span className="block">Welcome to</span> <span className="block">Leonida</span>
        </h1>
        <p className="reveal reveal-delay mt-3 max-w-md text-[15px] leading-relaxed font-medium text-white/90 sm:mt-4 sm:text-lg">
          News, the map, Snapmatic and the radio: everything GTA 6, run by fans.
        </p>
        <div className="reveal reveal-delay mt-6 flex flex-wrap gap-2.5 sm:mt-7 sm:gap-3">
          <Link href="/map/" className={primaryButton}>
            <MapIcon aria-hidden className="size-4 sm:size-5" />
            Open the map
          </Link>
          <Link href="/social/" className={secondaryButton}>
            <UsersRound aria-hidden className="size-4 sm:size-5" />
            Join Snapmatic
          </Link>
          <a href="#latest" className={`${secondaryButton} max-sm:hidden`}>
            <ArrowDown aria-hidden className="size-5" />
            Latest stories
          </a>
        </div>
      </div>
      <p className="absolute right-3 bottom-2 text-[11px] text-white/75 md:right-5">Art © Rockstar Games</p>
    </section>
  );
}
