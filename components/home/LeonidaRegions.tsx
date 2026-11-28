import Image, { type StaticImageData } from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import viceCity from "@/public/art/postcard-vice-city.jpg";
import leonidaKeys from "@/public/art/postcard-leonida-keys.jpg";
import grassrivers from "@/public/art/postcard-grassrivers.jpg";
import portGellhorn from "@/public/art/postcard-port-gellhorn.jpg";
import ambrosia from "@/public/art/postcard-ambrosia.jpg";
import mountKalaga from "@/public/art/postcard-mount-kalaga.jpg";

type Region = { name: string; line: string; place: string; art: StaticImageData };

/** Rockstar's "Visit Leonida" postcards; each opens that region on our Map. */
const REGIONS: Region[] = [
  { name: "Vice City", line: "Beaches, nightlife and the skyline.", place: "rs-vice-city", art: viceCity },
  { name: "Leonida Keys", line: "Island towns strung across the sea.", place: "rs-key-lento", art: leonidaKeys },
  { name: "Grassrivers", line: "Wild wetlands south of the city.", place: "rs-grassrivers", art: grassrivers },
  { name: "Port Gellhorn", line: "A faded port town on the west coast.", place: "rs-port-gellhorn", art: portGellhorn },
  { name: "Ambrosia", line: "Factory town in the middle of the state.", place: "rs-ambrosia", art: ambrosia },
  { name: "Mount Kalaga", line: "Forests, trails and rivers up north.", place: "rs-mount-kalaga", art: mountKalaga },
];

export function LeonidaRegions() {
  return (
    <section aria-labelledby="regions-title" className="mx-auto max-w-7xl px-4 pt-14 sm:pt-20 md:px-6">
      <p className="leonida-kicker">Visit Leonida</p>
      <h2 id="regions-title" className="poster-title text-white mt-2 text-5xl sm:text-6xl">
        Explore the state
      </h2>
      <span aria-hidden className="title-rule mt-4" />
      <p className="mt-4 max-w-xl text-base text-white/80">Six regions from Rockstar&rsquo;s postcards. Pick one to open it on the map.</p>
      <ul className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {REGIONS.map((region) => (
          <li key={region.place}>
            <Link
              href={`/map/?loc=${region.place}`}
              className="postcard-card group relative block overflow-hidden rounded-2xl border border-white/10 bg-surface focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
            >
              <div className="relative aspect-[16/10] overflow-hidden">
                <Image
                  src={region.art}
                  alt={`Rockstar's "Visit Leonida" postcard of ${region.name}`}
                  fill
                  sizes="(min-width: 1280px) 400px, (min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw"
                  quality={70}
                  placeholder="blur"
                  className="postcard-art object-cover"
                />
              </div>
              <div className="flex items-end justify-between gap-3 p-4 sm:p-5">
                <div className="min-w-0">
                  <h3 className="poster-title text-[1.9rem] text-white">{region.name}</h3>
                  <p className="mt-1 text-sm text-white/75">{region.line}</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-sm font-bold text-vice-pink">
                  Open on the map
                  <ArrowRight aria-hidden className="size-4" />
                </span>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
