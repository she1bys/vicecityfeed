import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import dockArt from "@/public/art/jason-lucia-dock.jpg";

/** Home: an invitation to Snapmatic, on Rockstar's art of Jason and Lucia at the docks. */
export function SnapmaticBanner() {
  return (
    <section aria-labelledby="snapmatic-banner-title" className="mx-auto max-w-7xl px-4 pt-14 sm:pt-20 md:px-6">
      <Link
        href="/social/"
        className="postcard-card group relative flex min-h-[22rem] overflow-hidden rounded-3xl border border-white/10 bg-surface focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white md:min-h-[26rem]"
      >
        <Image
          src={dockArt}
          alt="Jason and Lucia on a Vice City dock with a boat, official Grand Theft Auto VI artwork"
          fill
          sizes="(min-width: 1280px) 1248px, 100vw"
          quality={70}
          placeholder="blur"
          className="postcard-art object-cover object-[70%_18%]"
        />
        <div aria-hidden className="absolute inset-0 bg-linear-to-t from-black via-black/60 to-transparent md:bg-linear-to-r md:from-black/90 md:via-black/50 md:to-transparent" />
        <div className="relative mt-auto max-w-lg p-6 sm:p-8 md:my-auto">
          <p className="leonida-kicker">Snapmatic</p>
          <h2 id="snapmatic-banner-title" className="poster-title text-white mt-2 text-5xl sm:text-6xl">
            Share your Leonida
          </h2>
          <p className="mt-3 text-base text-white/85">
            Post your theories, clips and screenshots, and see what other players are finding.
          </p>
          <span className="mt-5 inline-flex min-h-12 items-center gap-2 rounded-full bg-white px-6 text-[15px] font-bold text-black transition-colors group-hover:bg-vice-pink group-hover:text-accent-ink">
            Open Snapmatic
            <ArrowRight aria-hidden className="size-5" />
          </span>
        </div>
      </Link>
    </section>
  );
}
