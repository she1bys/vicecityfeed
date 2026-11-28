"use client";

import Image from "next/image";

import { useCallback, useEffect, useRef, useState } from "react";
import { GripVertical, Lock, Pause, Play, RotateCcw, SkipBack, SkipForward } from "lucide-react";
import {
  ALBUM,
  ALBUM_TRACKS,
  formatClock,
  albumCover,
  type AlbumTrack,
} from "@/lib/album";
import { isDefaultAlbumOrder, setAlbumOrder, useAlbumOrder } from "@/lib/album-order";
import { useDragReorder } from "@/lib/use-drag-reorder";

type YTPlayer = {
  playVideo: () => void;
  pauseVideo: () => void;
  loadVideoById: (id: string) => void;
  cueVideoById: (id: string) => void;
  getCurrentTime: () => number;
  getDuration: () => number;
  getPlayerState: () => number;
  seekTo: (seconds: number, allowSeekAhead: boolean) => void;
  destroy: () => void;
};

declare global {
  interface Window {
    YT?: {
      Player: new (
        el: string | HTMLElement,
        opts: Record<string, unknown>,
      ) => YTPlayer;
      PlayerState: { PLAYING: number; PAUSED: number; ENDED: number };
    };
    onYouTubeIframeAPIReady?: () => void;
  }
}

function loadYoutubeApi() {
  if (window.YT?.Player) return Promise.resolve();
  return new Promise<void>((resolve) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[src="https://www.youtube.com/iframe_api"]',
    );
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      prev?.();
      resolve();
    };
    if (!existing) {
      const script = document.createElement("script");
      script.src = "https://www.youtube.com/iframe_api";
      script.async = true;
      document.head.appendChild(script);
    }
  });
}

export function AlbumPlayer() {
  const hostRef = useRef<HTMLDivElement>(null);
  const deskRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<YTPlayer | null>(null);
  // A song picked before the player had loaded: play it once it is ready.
  const playWhenReady = useRef(false);
  // Play order: the listener's own (drag to reorder), or the official one.
  const order = useAlbumOrder();
  const orderRef = useRef(order);
  // The current single, by id, so reordering never changes what is playing.
  // null: nothing picked yet, so it is the first in the order.
  const [currentId, setCurrentId] = useState<string | null>(null);
  const currentRef = useRef<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [duration, setDuration] = useState(ALBUM_TRACKS[0].durationSec ?? 0);
  // Lengths the player reported, for songs listed without one.
  const [learned, setLearned] = useState<Record<string, number>>({});

  useEffect(() => {
    const first = orderRef.current[0];
    orderRef.current = order;
    // Nothing picked yet: the first in the new order is up next, so cue it.
    if (currentRef.current === null && order[0] !== first) {
      setDuration(order[0].durationSec ?? 0);
      try {
        playerRef.current?.cueVideoById(order[0].youtubeId);
      } catch {
        /* player not ready */
      }
    }
  }, [order]);

  const track = order.find((song) => song.id === currentId) ?? order[0];
  const index = order.indexOf(track);

  const selectTrack = useCallback((next: number, autoplay = true) => {
    const list = orderRef.current;
    const bounded = (next + list.length) % list.length;
    const song = list[bounded];
    currentRef.current = song.id;
    setCurrentId(song.id);
    setElapsed(0);
    setDuration(song.durationSec ?? 0);
    const player = playerRef.current;
    if (!player) {
      playWhenReady.current = autoplay;
      return;
    }
    player.loadVideoById(song.youtubeId);
    if (!autoplay) player.pauseVideo();
  }, []);
  /** Position of the current single in the play order. */
  const position = () => {
    const list = orderRef.current;
    const at = list.findIndex((song) => song.id === currentRef.current);
    return at === -1 ? 0 : at;
  };

  useEffect(() => {
    let cancelled = false;
    let timer = 0;
    let started = false;

    // YouTube's player is about 1 MB: it loads once the page has finished
    // loading and the browser is idle, or as soon as you reach for the player,
    // whichever comes first, so it never slows the page down.
    const start = () => {
      if (started || cancelled) return;
      started = true;
      loadPlayer();
    };
    const desk = deskRef.current;
    const reach = ["pointerover", "pointerdown", "focusin"] as const;
    for (const type of reach) desk?.addEventListener(type, start, { once: true, passive: true });
    let idle: number | undefined;
    let fallback: ReturnType<typeof setTimeout> | undefined;
    const whenIdle = () => {
      // Safari has no requestIdleCallback: a short wait instead.
      if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(start, { timeout: 3000 });
      else fallback = setTimeout(start, 1500);
    };
    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });

    const loadPlayer = () => loadYoutubeApi()
      .then(() => {
        if (cancelled || !hostRef.current || !window.YT) return;
        const first = orderRef.current.find((song) => song.id === currentRef.current) ?? orderRef.current[0];
        playerRef.current = new window.YT.Player(hostRef.current, {
          videoId: first.youtubeId,
          width: "100%",
          height: "100%",
          playerVars: {
            autoplay: 0,
            controls: 1,
            disablekb: 0,
            fs: 0,
            modestbranding: 1,
            playsinline: 1,
            rel: 0,
            origin: window.location.origin,
          },
          events: {
            onReady: () => {
              if (cancelled) return;
              setReady(true);
              if (playWhenReady.current) {
                playWhenReady.current = false;
                playerRef.current?.playVideo();
              }
              const live = playerRef.current?.getDuration();
              if (live && live > 0) setDuration(live);
            },
            onStateChange: (event: { data: number }) => {
              const state = window.YT?.PlayerState;
              if (!state) return;
              if (event.data === state.PLAYING) {
                setPlaying(true);
                const live = playerRef.current?.getDuration();
                if (live && live > 0) {
                  setDuration(live);
                  const id = currentRef.current ?? orderRef.current[0].id;
                  setLearned((known) => (known[id] ? known : { ...known, [id]: live }));
                }
              } else if (event.data === state.PAUSED) {
                setPlaying(false);
              } else if (event.data === state.ENDED) {
                selectTrack(position() + 1, true);
              }
            },
            onError: () => {
              if (!cancelled) setFailed(true);
            },
          },
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });

    timer = window.setInterval(() => {
      const player = playerRef.current;
      if (!player) return;
      try {
        const time = player.getCurrentTime();
        if (Number.isFinite(time)) setElapsed(time);
      } catch {
        /* player not ready */
      }
    }, 400);

    return () => {
      cancelled = true;
      window.clearInterval(timer);
      window.removeEventListener("load", whenIdle);
      if (idle !== undefined) window.cancelIdleCallback(idle);
      if (fallback !== undefined) clearTimeout(fallback);
      for (const type of reach) desk?.removeEventListener(type, start);
      try {
        playerRef.current?.destroy();
      } catch {
        /* ignore */
      }
      playerRef.current = null;
    };
  }, [selectTrack]);

  function togglePlay() {
    const player = playerRef.current;
    if (!player) return;
    if (playing) player.pauseVideo();
    else player.playVideo();
  }

  function seek(ratio: number) {
    const player = playerRef.current;
    if (!player || duration <= 0) return;
    const next = Math.min(duration, Math.max(0, ratio * duration));
    player.seekTo(next, true);
    setElapsed(next);
  }

  const progress = duration > 0 ? Math.min(1, elapsed / duration) : 0;

  return (
    <div ref={deskRef} className="album-desk">
      <div className="grid gap-5 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)] lg:items-start lg:gap-10">
        <NowPlaying
          track={track}
          playing={playing}
          ready={ready}
          elapsed={elapsed}
          duration={duration}
          progress={progress}
          onToggle={togglePlay}
          onPrev={() => selectTrack(index - 1)}
          onNext={() => selectTrack(index + 1)}
          onSeek={seek}
        />
        <TrackList
          learned={learned}
          order={order}
          current={track}
          playing={playing}
          onPick={(i) => selectTrack(i, true)}
        />
        <OfficialVideo hostRef={hostRef} failed={failed} track={track} />
      </div>
    </div>
  );
}

function NowPlaying({
  track,
  playing,
  ready,
  elapsed,
  duration,
  progress,
  onToggle,
  onPrev,
  onNext,
  onSeek,
}: {
  track: AlbumTrack;
  playing: boolean;
  ready: boolean;
  elapsed: number;
  duration: number;
  progress: number;
  onToggle: () => void;
  onPrev: () => void;
  onNext: () => void;
  onSeek: (ratio: number) => void;
}) {
  return (
    <section className="rounded-2xl bg-surface p-4 md:p-5">
      <div className="relative mx-auto aspect-square w-full max-w-[22rem] overflow-hidden rounded-xl bg-raised sm:max-w-none">
        <Image
          width={640}
          height={640}
          sizes="(min-width: 1024px) 22rem, (min-width: 640px) 40vw, 22rem"
          priority
          key={track.youtubeId}
          src={albumCover(track.youtubeId)}
          alt=""
          className="album-art-swap absolute inset-0 size-full object-cover"
        />
        {playing ? (
          <span className="album-eq pointer-events-none absolute right-3 bottom-3" aria-hidden>
            <i />
            <i />
            <i />
          </span>
        ) : null}
      </div>
      <p className="mt-4 text-[11px] font-semibold tracking-[0.16em] text-white uppercase">
        Now playing
      </p>
      <h2 className="font-display mt-2 text-2xl leading-tight font-extrabold tracking-tight text-white md:text-3xl">
        {track.title}
      </h2>
      <p className="mt-2 text-sm font-medium text-white">{track.artists}</p>
      <p className="mt-1 text-xs text-white/80">{track.sourceLabel}</p>

      <div className="mt-4 flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={onPrev}
          className="album-transport tap-press inline-flex size-11 items-center justify-center rounded-full text-white transition-[background-color,transform] duration-200 ease-out hover:bg-raised"
          aria-label="Previous single"
        >
          <SkipBack className="size-5" aria-hidden />
        </button>
        <button
          type="button"
          onClick={onToggle}
          disabled={!ready}
          data-album-play
          className="album-play tap-press inline-flex size-14 items-center justify-center rounded-full bg-vice-pink text-accent-ink shadow-[0_0_20px_rgb(var(--accent-rgb)/0.55)] transition-[background-color,transform,box-shadow] duration-200 ease-out hover:bg-white hover:text-ink disabled:opacity-50"
          aria-label={playing ? "Pause" : "Play"}
        >
          {playing ? (
            <Pause className="size-6" fill="currentColor" aria-hidden />
          ) : (
            <Play className="size-6 translate-x-0.5" fill="currentColor" aria-hidden />
          )}
        </button>
        <button
          type="button"
          onClick={onNext}
          className="album-transport tap-press inline-flex size-11 items-center justify-center rounded-full text-white transition-[background-color,transform] duration-200 ease-out hover:bg-raised"
          aria-label="Next single"
        >
          <SkipForward className="size-5" aria-hidden />
        </button>
      </div>

      <label className="mt-4 block">
        <span className="sr-only">Seek in current single</span>
        <input
          type="range"
          min={0}
          max={1000}
          value={Math.round(progress * 1000)}
          onChange={(event) => onSeek(Number(event.target.value) / 1000)}
          data-album-progress
          className="album-seek w-full"
          style={{ ["--album-progress" as string]: `${Math.round(progress * 100)}%` }}
        />
      </label>
      <div className="mt-1 flex justify-between text-xs tabular-nums text-white">
        <span>{formatClock(elapsed)}</span>
        <span>{formatClock(duration)}</span>
      </div>
    </section>
  );
}

function OfficialVideo({
  hostRef,
  failed,
  track,
}: {
  hostRef: React.RefObject<HTMLDivElement | null>;
  failed: boolean;
  track: AlbumTrack;
}) {
  return (
    <section className="rounded-2xl bg-surface p-4 lg:col-start-1 md:p-5">
      <p className="text-[11px] font-semibold tracking-[0.16em] text-white uppercase">
        Official video
      </p>
      <div className="relative mt-2 aspect-video overflow-hidden rounded-xl bg-raised">
        <div ref={hostRef} id="vcf-yt-player" className="absolute inset-0 size-full" />
      </div>
      {failed ? (
        <p className="mt-4 text-sm text-white">
          The official player could not start here. Use Atlantic’s upload:{" "}
          <a href={track.officialUrl} className="link-draw text-vice-pink">
            {track.title}
          </a>
          .
        </p>
      ) : null}
    </section>
  );
}

function TrackList({
  learned,
  order,
  current,
  playing,
  onPick,
}: {
  learned: Record<string, number>;
  order: AlbumTrack[];
  current: AlbumTrack;
  playing: boolean;
  onPick: (index: number) => void;
}) {
  // Drag a single to change the play order (press and hold on touch screens).
  const { listRef, liftedKey, settlingKey, announcement, startDrag, onGripKeyDown, liftStyle } = useDragReorder<AlbumTrack, HTMLOListElement>({
    items: order,
    keyOf: (song) => song.id,
    onChange: setAlbumOrder,
    axis: "y",
    noun: "Single",
  });
  const custom = !isDefaultAlbumOrder(order);
  return (
    <section className="rounded-2xl bg-surface p-2 md:p-3">
      <div className="flex min-h-11 items-center justify-between gap-3 px-3 pt-1">
        <p className="text-xs text-white/60">
          {custom ? "Your play order" : "Drag singles to change the play order."}
        </p>
        {custom ? (
          <button
            type="button"
            onClick={() => setAlbumOrder(null)}
            className="tap-press inline-flex min-h-9 items-center gap-1.5 rounded-full px-3 text-xs font-semibold text-white/80 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
          >
            <RotateCcw aria-hidden className="size-3.5" />
            Reset order
          </button>
        ) : null}
      </div>
      <ol ref={listRef} className="flex flex-col" data-dragging={liftedKey ? "" : undefined}>
        {order.map((song, i) => {
          const active = song.id === current.id;
          const lifted = liftedKey === song.id;
          return (
            <li
              key={song.id}
              data-reorder-key={song.id}
              data-lifted={lifted ? "" : undefined}
              style={liftStyle(song.id, i)}
              onPointerDown={(event) => startDrag(event, song.id)}
              onContextMenu={(event) => event.preventDefault()}
              className={`album-reorder relative flex items-center gap-1 rounded-xl select-none ${
                lifted ? "z-20 bg-raised shadow-[0_14px_34px_rgb(0_0_0/0.55)]" : settlingKey === song.id ? "z-10" : ""
              }`}
            >
              <button
                type="button"
                onClick={() => onPick(i)}
                data-album-track={song.id}
                aria-current={active ? "true" : undefined}
                className={`album-track tap-press flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-xl px-3 py-3 text-left transition-[background-color,transform,color] duration-200 ease-out ${
                  active ? "bg-raised" : "hover:bg-raised/70"
                }`}
              >
                <span className="flex w-6 justify-center text-center text-sm tabular-nums text-white">
                  {active && playing ? (
                    <span className="album-eq album-eq-inline" aria-hidden>
                      <i />
                      <i />
                      <i />
                    </span>
                  ) : (
                    <span className={active ? "text-vice-pink" : undefined}>{i + 1}</span>
                  )}
                </span>
                <Image
                  src={albumCover(song.youtubeId)}
                  alt=""
                  draggable={false}
                  width={40}
                  height={40}
                  className={`size-10 shrink-0 rounded-md object-cover transition-transform duration-300 ease-out ${
                    active ? "scale-105" : ""
                  }`}
                />
                <span className="min-w-0 flex-1">
                  <span
                    className={`block truncate font-semibold ${
                      active ? "text-vice-pink" : "text-white"
                    }`}
                  >
                    {song.title}
                  </span>
                  <span className="mt-0.5 block truncate text-sm text-white/80">
                    {song.badge ? (
                      <span className="mr-1.5 inline-block rounded bg-white/12 px-1.5 py-px align-[1px] text-[10px] font-bold tracking-[0.08em] text-white uppercase">
                        {song.badge}
                      </span>
                    ) : null}
                    {song.artists}
                  </span>
                </span>
                <span className="shrink-0 text-sm tabular-nums text-white">
                  {song.durationLabel ?? (learned[song.id] ? formatClock(learned[song.id]) : "")}
                </span>
              </button>
              <button
                type="button"
                data-reorder-grip
                aria-label={`Move ${song.title}, number ${i + 1} of ${order.length}. Drag, or use the arrow keys.`}
                onKeyDown={(event) => onGripKeyDown(event, i)}
                onPointerDown={(event) => {
                  event.stopPropagation();
                  startDrag(event, song.id, true);
                }}
                className={`grid size-11 shrink-0 touch-none place-items-center rounded-full text-white/55 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white ${
                  lifted ? "cursor-grabbing" : "cursor-grab"
                }`}
              >
                <GripVertical aria-hidden className="size-5" />
              </button>
            </li>
          );
        })}
      </ol>
      <p role="status" className="sr-only">
        {announcement}
      </p>
      <div className="mt-1 flex items-start gap-3 rounded-xl px-3 py-4 text-white">
        <Lock className="mt-0.5 size-4 shrink-0 text-white/70" aria-hidden />
        <p className="text-sm leading-relaxed">
          <span className="font-semibold">
            {ALBUM.trackCountAnnounced - ALBUM.singlesOut} tracks locked
          </span>
          {" until "}
          {ALBUM.fullAlbumOn}. Only the six official singles (and Justice’s official upload of “Flower In A Hurricane”) are listed.{" "}
          <a href={ALBUM.officialPage} className="link-draw text-vice-pink">
            Rockstar’s music page
          </a>
          .
        </p>
      </div>
    </section>
  );
}
