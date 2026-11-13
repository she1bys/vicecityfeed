"use client";

import { useState } from "react";
import { Bookmark, Clock, Globe, Search, Trash2, X } from "lucide-react";
import { pageHost } from "@/lib/browser-pages";
import { gtaSearch } from "@/lib/browser-search";
import { clearHistory, placeKey, removeBookmark, removeVisit, useBookmarks, useHistory, type Place } from "@/lib/browser-store";

const dayFormat = new Intl.DateTimeFormat("en-US", { weekday: "long", month: "long", day: "numeric" });
const timeFormat = new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" });

const placeTitle = (place: Place) => (place.kind === "search" ? gtaSearch(place.query) : place.title || pageHost(place.url));
const placeDetail = (place: Place) => (place.kind === "search" ? "Google search" : pageHost(place.url));

/** One saved search or page: click to open it in this tab; the X removes it. */
function PlaceRow({ place, time, onOpen, onRemove, removeLabel }: { place: Place; time?: string; onOpen: (place: Place) => void; onRemove: () => void; removeLabel: string }) {
  const Icon = place.kind === "search" ? Search : Globe;
  return (
    <li className="flex items-center">
      <button
        type="button"
        onClick={() => onOpen(place)}
        className="flex min-h-14 min-w-0 flex-1 items-center gap-3 px-4 py-2 text-left transition-colors hover:bg-white/[0.05] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-white"
      >
        <Icon aria-hidden className="size-4 shrink-0 text-white/60" />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[15px] font-semibold text-white">{placeTitle(place)}</span>
          <span className="block truncate text-[13px] text-white/60">{placeDetail(place)}</span>
        </span>
        {time ? <span className="shrink-0 text-xs text-white/55 tabular-nums">{time}</span> : null}
      </button>
      <button
        type="button"
        aria-label={`${removeLabel}: ${placeTitle(place)}`}
        onClick={onRemove}
        className="grid size-11 shrink-0 place-items-center rounded-full text-white/55 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white"
      >
        <X aria-hidden className="size-4" />
      </button>
    </li>
  );
}

function Empty({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) {
  return (
    <div className="rounded-2xl border border-white/10 px-5 py-10 text-center">
      <span className="mx-auto grid size-12 place-items-center rounded-full bg-white/[0.06] text-white/70">{icon}</span>
      <p className="mt-3 text-base font-bold text-white">{title}</p>
      <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-white/70">{text}</p>
    </div>
  );
}

/** The browser's Bookmarks page (opens in a tab, like any page). Saved on this device. */
export function BookmarksPage({ onOpen }: { onOpen: (place: Place) => void }) {
  const bookmarks = useBookmarks();
  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-10 sm:py-12">
      <h2 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-white sm:text-3xl">Bookmarks</h2>
      <p className="mt-2 text-[15px] text-white/75">Searches and pages you saved with the star. Kept on this device.</p>
      <div className="mt-6">
        {bookmarks.length === 0 ? (
          <Empty icon={<Bookmark aria-hidden className="size-5" />} title="No bookmarks yet" text="Open a search or a page and press the star in the bar to keep it here." />
        ) : (
          <ul aria-label="Bookmarks" className="divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10">
            {bookmarks.map((place) => (
              <PlaceRow key={placeKey(place)} place={place} onOpen={onOpen} onRemove={() => removeBookmark(place)} removeLabel="Remove bookmark" />
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

/** The browser's History page: what was searched and opened, newest first, by day. */
export function HistoryPage({ onOpen }: { onOpen: (place: Place) => void }) {
  const history = useHistory();
  const [confirming, setConfirming] = useState(false);
  const days: { day: string; places: Place[] }[] = [];
  for (const place of history) {
    const day = dayFormat.format(new Date(place.at));
    const last = days.at(-1);
    if (last?.day === day) last.places.push(place);
    else days.push({ day, places: [place] });
  }
  return (
    <div className="mx-auto w-full max-w-2xl px-5 py-10 sm:py-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl leading-tight font-extrabold tracking-tight text-white sm:text-3xl">History</h2>
          <p className="mt-2 text-[15px] text-white/75">What you searched and opened here. Kept on this device.</p>
        </div>
        {history.length > 0 ? (
          <button
            type="button"
            onClick={() => {
              // Asks for a second press, so a slip does not wipe it.
              if (!confirming) return setConfirming(true);
              clearHistory();
              setConfirming(false);
            }}
            onBlur={() => setConfirming(false)}
            className={`tap-press inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm font-bold focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${
              confirming ? "border-[#ff8a8a] bg-[#ff8a8a]/10 text-[#ff8a8a]" : "border-white/15 text-white hover:border-white/45"
            }`}
          >
            <Trash2 aria-hidden className="size-4" />
            <span aria-live="polite">{confirming ? "Press again to clear" : "Clear history"}</span>
          </button>
        ) : null}
      </div>
      <div className="mt-6 flex flex-col gap-6">
        {history.length === 0 ? (
          <Empty icon={<Clock aria-hidden className="size-5" />} title="No history yet" text="Your searches and the pages you open will be listed here." />
        ) : (
          days.map(({ day, places }) => (
            <section key={day} aria-label={day}>
              <h3 className="px-1 text-sm font-bold text-white">{day}</h3>
              <ul className="mt-2 divide-y divide-white/10 overflow-hidden rounded-2xl border border-white/10">
                {places.map((place) => (
                  <PlaceRow
                    key={`${place.at}-${placeKey(place)}`}
                    place={place}
                    time={timeFormat.format(new Date(place.at))}
                    onOpen={onOpen}
                    onRemove={() => removeVisit(place)}
                    removeLabel="Remove from history"
                  />
                ))}
              </ul>
            </section>
          ))
        )}
      </div>
    </div>
  );
}
