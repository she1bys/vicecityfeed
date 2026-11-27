"use client";

import Link from "next/link";
import { Check, Clock, Eye, EyeOff, MessageSquarePlus, Search, X } from "lucide-react";
import { categoryLabel, MAP_GROUPS, type CategoryId, type MapLocation, type MapSuggestion } from "@/lib/map";
import { updateMapPrefs, type MapPrefs } from "@/lib/map-prefs";
import { CategoryIcon } from "@/components/map/CategoryIcon";

export type Counts = Partial<Record<CategoryId, { total: number; found: number }>>;

const smallButton =
  "tap-press inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full border border-white/15 px-3 text-sm font-bold text-white transition-colors hover:border-white/45 hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-white";

/** Search, Show all / Hide all and the category switches. */
export function MapPanel({
  id,
  counts,
  pinCount,
  prefs,
  signedIn,
  query,
  results,
  onQuery,
  onPick,
  onShowAll,
  onHideAll,
  onToggle,
  suggestions,
  staff,
  onPickSuggestion,
  onSuggest,
  children,
}: {
  /** Prefix for element ids (the panel is drawn once for wide screens and once for phones). */
  id: string;
  counts: Counts;
  pinCount: number;
  prefs: MapPrefs;
  signedIn: boolean;
  query: string;
  results: MapLocation[] | null;
  onQuery: (text: string) => void;
  onPick: (location: MapLocation) => void;
  onShowAll: () => void;
  onHideAll: () => void;
  onToggle: (id: CategoryId | "pin") => void;
  /** Waiting suggestions: the viewer's own, or all of them for staff. */
  suggestions: MapSuggestion[];
  staff: boolean;
  onPickSuggestion: (suggestion: MapSuggestion) => void;
  /** Start suggesting a place (or adding one, for staff). */
  onSuggest: () => void;
  /** Extra content under the categories (the progress card on smaller screens). */
  children?: React.ReactNode;
}) {
  const groups = MAP_GROUPS.map((group) => ({ ...group, categories: group.categories.filter((category) => counts[category.id]?.total) })).filter(
    (group) => group.categories.length > 0,
  );

  return (
    <div className="flex flex-col gap-4 p-4">
      {/* Room on the right for the phone sheet's close button. */}
      <div className="pr-12 md:pr-0">
        <h2 className="font-display text-xl leading-tight font-extrabold tracking-tight text-white">Leonida map</h2>
        <p className="mt-1 text-sm leading-relaxed text-white/70">Rockstar&rsquo;s official map. Find places and keep track of what you&rsquo;ve found.</p>
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={onShowAll} className={smallButton}>
          <Eye aria-hidden className="size-4" />
          Show all
        </button>
        <button type="button" onClick={onHideAll} className={smallButton}>
          <EyeOff aria-hidden className="size-4" />
          Hide all
        </button>
      </div>

      <form role="search" onSubmit={(event) => event.preventDefault()}>
        {/* The clear button sits outside the label, so the box is announced just as "Search the map". */}
        <div className="search-field-plain flex h-11 items-center gap-2.5 rounded-full border border-white/12 bg-black/50 px-4 focus-within:border-white/45">
          <Search aria-hidden className="size-[18px] shrink-0 text-white/60" />
          <label htmlFor={`${id}-search`} className="sr-only">
            Search the map
          </label>
          <input
            id={`${id}-search`}
            type="search"
            value={query}
            onChange={(event) => onQuery(event.target.value)}
            maxLength={60}
            placeholder="Search places"
            autoComplete="off"
            enterKeyHint="search"
            className="min-w-0 flex-1 bg-transparent text-base text-white placeholder:text-white/50 focus-visible:outline-none md:text-[15px]"
          />
          {query ? (
            <button type="button" aria-label="Clear search" onClick={() => onQuery("")} className="-mr-2 grid size-9 shrink-0 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-white">
              <X aria-hidden className="size-4" />
            </button>
          ) : null}
        </div>
      </form>

      {results ? (
        <section aria-labelledby={`${id}-results`}>
          <h3 id={`${id}-results`} className="text-xs font-bold tracking-[0.12em] text-white/70 uppercase" aria-live="polite">
            {results.length === 0 ? "No places match" : results.length === 1 ? "1 place" : `${results.length} places`}
          </h3>
          <ul className="mt-2 flex flex-col">
            {results.slice(0, 60).map((location) => (
              <li key={location.key}>
                <button
                  type="button"
                  onClick={() => onPick(location)}
                  className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-white"
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white/[0.08] text-white">
                    <CategoryIcon id={location.category} className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-semibold text-white">{location.title}</span>
                    <span className="block truncate text-xs text-white/60">{categoryLabel(location.category)}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      ) : (
        <>
          {suggestions.length > 0 ? (
            <section aria-labelledby={`${id}-suggestions`} data-suggestions>
              <h3 id={`${id}-suggestions`} className="flex items-center gap-2 text-xs font-bold tracking-[0.12em] text-white/70 uppercase">
                {staff ? "Suggestions to review" : "Your suggestions"}
                <span className="rounded-full bg-vice-pink px-2 py-0.5 text-[11px] tracking-normal text-accent-ink tabular-nums">{suggestions.length}</span>
              </h3>
              <ul className="mt-2 flex flex-col">
                {suggestions.slice(0, 50).map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => onPickSuggestion(item)}
                      className="flex min-h-12 w-full items-center gap-3 rounded-xl px-2 text-left hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-white"
                    >
                      <span className="grid size-8 shrink-0 place-items-center rounded-full border-2 border-dashed border-white/60 text-white">
                        <CategoryIcon id={item.category} className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-semibold text-white">{item.title}</span>
                        <span className="flex items-center gap-1 truncate text-xs text-white/60">
                          <Clock aria-hidden className="size-3 shrink-0" />
                          {categoryLabel(item.category)}
                          {staff && item.by && !item.mine ? ` · @${item.by}` : " · waiting"}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
          {groups.map((group) => (
            <section key={group.id} aria-labelledby={`${id}-${group.id}`}>
              <h3 id={`${id}-${group.id}`} className="text-xs font-bold tracking-[0.12em] text-white/70 uppercase">
                {group.label}
              </h3>
              <ul className="mt-2 grid grid-cols-2 gap-1">
                {group.categories.map((category) => (
                  <li key={category.id}>
                    <CategoryToggle
                      icon={category.id}
                      label={category.label}
                      shown={!prefs.hidden.includes(category.id)}
                      count={counts[category.id]?.total ?? 0}
                      found={signedIn ? (counts[category.id]?.found ?? 0) : null}
                      onToggle={() => onToggle(category.id)}
                    />
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {signedIn ? (
            <section aria-labelledby={`${id}-mine`}>
              <h3 id={`${id}-mine`} className="text-xs font-bold tracking-[0.12em] text-white/70 uppercase">
                Yours
              </h3>
              <ul className="mt-2 grid grid-cols-2 gap-1">
                <li>
                  <CategoryToggle icon="pin" label="My pins" shown={!prefs.hidden.includes("pin")} count={pinCount} found={null} onToggle={() => onToggle("pin")} />
                </li>
              </ul>
              <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-3 text-sm font-semibold text-white">
                <input
                  type="checkbox"
                  checked={prefs.hideFound}
                  onChange={(event) => updateMapPrefs({ hideFound: event.target.checked })}
                  className="size-5 accent-[var(--accent)]"
                />
                Hide places I&rsquo;ve found
              </label>
            </section>
          ) : null}
        </>
      )}
      {!results ? (
        <section aria-labelledby={`${id}-suggest`} className="rounded-2xl border border-dashed border-white/20 p-4">
          <h3 id={`${id}-suggest`} className="text-sm font-bold text-white">
            {staff ? "Add places for everyone" : "Missing an ATM or shop?"}
          </h3>
          <p className="mt-1 text-sm leading-relaxed text-white/70">
            {staff
              ? "Tap the map where a place is and pick its category. It shows for everyone at once."
              : "Suggest it: tap the spot on the map and pick a category. The team checks it, then it shows for everyone."}
          </p>
          <button type="button" onClick={onSuggest} className={`${smallButton} mt-3 w-full`}>
            <MessageSquarePlus aria-hidden className="size-4" />
            {staff ? "Add a place" : "Suggest a place"}
          </button>
        </section>
      ) : null}
      {children}
    </div>
  );
}

function CategoryToggle({
  icon,
  label,
  shown,
  count,
  found,
  onToggle,
}: {
  icon: CategoryId | "pin";
  label: string;
  shown: boolean;
  count: number;
  found: number | null;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={shown}
      onClick={onToggle}
      data-category={icon}
      className={`flex min-h-11 w-full items-center gap-2 rounded-xl px-2 text-left text-[13px] font-semibold transition-colors hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-white ${
        shown ? "text-white" : "text-white/50"
      }`}
    >
      <span className={`grid size-7 shrink-0 place-items-center rounded-full ${shown ? "bg-white/[0.12] text-white" : "bg-white/[0.04] text-white/50"}`}>
        <CategoryIcon id={icon} className="size-3.5" />
      </span>
      <span className={`min-w-0 flex-1 truncate ${shown ? "" : "line-through decoration-white/40"}`}>{label}</span>
      <span className="shrink-0 text-xs text-white/60 tabular-nums">
        {found !== null ? (
          <>
            <span className="sr-only">found </span>
            {found}/{count}
          </>
        ) : (
          count
        )}
      </span>
    </button>
  );
}

/** "Progress tracker": what you've found (signed in), or what signing in gives you. */
export function ProgressCard({ signedIn, found, total, pinCount }: { signedIn: boolean; found: number; total: number; pinCount: number }) {
  if (!signedIn) {
    return (
      <section aria-label="Progress tracker" className="rounded-2xl border border-white/12 bg-black/80 p-4 backdrop-blur-md">
        <h2 className="font-display text-lg font-extrabold text-white">Progress tracker</h2>
        <ul className="mt-2 flex flex-col gap-1.5 text-sm text-white/80">
          {["Mark places as found", "Add your own pins", "Saved to your account on every device"].map((line) => (
            <li key={line} className="flex items-center gap-2">
              <Check aria-hidden className="size-4 shrink-0 text-vice-pink" />
              {line}
            </li>
          ))}
        </ul>
        <div className="mt-4 flex gap-2">
          <Link href="/login/?next=/map/" className="tap-press inline-flex min-h-11 flex-1 items-center justify-center rounded-full bg-vice-pink px-4 text-sm font-bold text-accent-ink hover:bg-white hover:text-black focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            Sign in
          </Link>
          <Link href="/signup/" className="tap-press inline-flex min-h-11 flex-1 items-center justify-center rounded-full border border-white/20 px-4 text-sm font-bold text-white hover:border-white/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
            Join
          </Link>
        </div>
      </section>
    );
  }
  const share = total ? found / total : 0;
  return (
    <section aria-label="Progress tracker" className="rounded-2xl border border-white/12 bg-black/80 p-4 backdrop-blur-md">
      <h2 className="font-display text-lg font-extrabold text-white">Your progress</h2>
      <p className="mt-1 text-sm text-white/80">
        <span className="text-2xl font-extrabold text-white tabular-nums">{found}</span> of {total} places found
      </p>
      <div
        role="progressbar"
        aria-label="Places found"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={found}
        className="mt-3 h-2 overflow-hidden rounded-full bg-white/10"
      >
        <div className="h-full w-full origin-left rounded-full bg-vice-pink" style={{ transform: `scaleX(${share})` }} />
      </div>
      <p className="mt-3 text-xs text-white/60">
        {pinCount === 1 ? "1 pin of your own" : `${pinCount} pins of your own`} · saved to your account
      </p>
    </section>
  );
}
