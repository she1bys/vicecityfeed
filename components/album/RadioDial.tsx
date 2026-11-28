"use client";

import Image from "next/image";
import { albumCover, type AlbumTrack } from "@/lib/album";

/**
 * Leonida Radio: the songs sit around a car-radio dial as stations (in your
 * play order). The needle points at the one that is on; tap another to tune
 * to it. The middle shows the current cover, with a burst of (silent) static
 * when the station changes.
 */
export function RadioDial({
  order,
  current,
  playing,
  onPick,
}: {
  order: AlbumTrack[];
  current: AlbumTrack;
  playing: boolean;
  onPick: (index: number) => void;
}) {
  const at = Math.max(0, order.findIndex((song) => song.id === current.id));
  const step = 360 / order.length;
  const angle = (index: number) => ({ ["--a" as string]: `${index * step}deg` });

  return (
    <div data-radio-dial className="radio-dial relative mx-auto aspect-square w-full max-w-[22rem]">
      <div aria-hidden className="radio-dial-face absolute inset-0 rounded-full" />
      <div aria-hidden className="radio-dial-ticks absolute inset-0 rounded-full" />
      <span aria-hidden className="radio-needle" style={angle(at)} />

      <div className="radio-center">
        <Image
          key={current.youtubeId}
          src={albumCover(current.youtubeId)}
          alt={`Cover of ${current.title}`}
          width={400}
          height={400}
          sizes="(min-width: 1024px) 160px, 45vw"
          priority
          className="album-art-swap size-full rounded-full object-cover"
        />
        <span key={`static-${current.id}`} aria-hidden className="radio-static" />
        {playing ? (
          <span className="album-eq pointer-events-none absolute bottom-[18%] left-1/2 -translate-x-1/2" aria-hidden>
            <i />
            <i />
            <i />
          </span>
        ) : null}
      </div>

      <ul aria-label="Radio stations">
        {order.map((song, index) => (
          <li key={song.id} className="radio-station" style={angle(index)}>
            <button
              type="button"
              onClick={() => onPick(index)}
              aria-pressed={index === at}
              aria-label={`Tune to ${song.title} by ${song.artists}`}
              data-radio-station={song.id}
              className="radio-station-button tap-press block size-full overflow-hidden rounded-full focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
            >
              <Image src={albumCover(song.youtubeId)} alt="" width={128} height={128} sizes="72px" className="size-full object-cover" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
