"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { ChevronLeft, ChevronRight, MapPinPlus, Maximize, MessageSquarePlus, Minimize, Minus, Plus, SlidersHorizontal, SquarePlus, X } from "lucide-react";
import { deleteLocation, deletePin, reviewSuggestion, saveLocation, savePin, setFound, suggestPlace, withdrawSuggestion } from "@/app/actions/map";
import { IconSprite } from "@/components/map/CategoryIcon";
import { MapCanvas, type CanvasMarker, type MapControls } from "@/components/map/MapCanvas";
import { MapPanel, ProgressCard, type Counts } from "@/components/map/MapPanel";
import { PlaceCard, PlaceEditor, SignInCard, SuggestionCard, type Draft } from "@/components/map/PlaceCard";
import { CATEGORY_IDS, matchesSearch, type CategoryId, type MapLocation, type MapPin, type MapSuggestion } from "@/lib/map";
import { updateMapPrefs, useMapPrefs } from "@/lib/map-prefs";
import { notifyProgress } from "@/lib/progress-events";
import { usePresence, usePresentValue } from "@/lib/use-presence";

type Viewer = { staff: boolean; found: string[]; pins: MapPin[]; suggestions: MapSuggestion[] } | null;
type Selection = { kind: "location"; key: string } | { kind: "pin"; id: string } | { kind: "suggestion"; id: string } | null;

const neverChanges = () => () => {};
const canFullscreen = () => document.fullscreenEnabled === true;
const watchFullscreen = (listener: () => void) => {
  document.addEventListener("fullscreenchange", listener);
  return () => document.removeEventListener("fullscreenchange", listener);
};
const isFullscreen = () => document.fullscreenElement?.hasAttribute("data-map-window") === true;

const controlButton =
  "tap-press grid size-11 place-items-center rounded-full border border-white/15 bg-black/80 text-white shadow-[0_6px_18px_rgb(0_0_0/0.45)] backdrop-blur-md transition-colors hover:bg-black hover:border-white/45 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

/**
 * The Map page: Rockstar's map of Leonida with places to find, a search and
 * category filters, "Mark as found" progress and your own pins (signed in),
 * members suggesting places (ATMs, shops...) and staff adding and approving
 * places for everyone.
 */
export function MapApp({ places, viewer, focus }: { places: MapLocation[]; viewer: Viewer; focus: string | null }) {
  const signedIn = viewer !== null;
  const staff = viewer?.staff === true;
  const prefs = useMapPrefs();
  const [locations, setLocations] = useState(places);
  const [pins, setPins] = useState<MapPin[]>(viewer?.pins ?? []);
  const [suggestions, setSuggestions] = useState<MapSuggestion[]>(viewer?.suggestions ?? []);
  const [reviewing, setReviewing] = useState(false);
  const [found, setFoundKeys] = useState(() => new Set(viewer?.found ?? []));
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<Selection>(() => (focus && places.some((place) => place.key === focus) ? { kind: "location", key: focus } : null));
  const [placing, setPlacing] = useState<Draft["kind"] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [askSignIn, setAskSignIn] = useState<"pin" | "suggest" | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const noticeView = usePresentValue(notice);
  const sheet = usePresence(sheetOpen);
  const controls = useRef<MapControls | null>(null);
  const windowRef = useRef<HTMLElement>(null);
  const spriteRef = useRef<HTMLDivElement>(null);
  const [iconHtml, setIconHtml] = useState<Record<string, string>>({});
  const fullscreenAvailable = useSyncExternalStore(neverChanges, canFullscreen, () => false);
  const fullscreen = useSyncExternalStore(watchFullscreen, isFullscreen, () => false);

  // The marker icons are drawn by React (lucide); Leaflet takes their markup.
  useEffect(() => {
    const sprite = spriteRef.current;
    if (!sprite) return;
    const html: Record<string, string> = {};
    for (const node of sprite.querySelectorAll<HTMLElement>("[data-icon]")) html[node.dataset.icon ?? ""] = node.innerHTML;
    setIconHtml(html);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2600);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const selectedLocation = selected?.kind === "location" ? (locations.find((place) => place.key === selected.key) ?? null) : null;
  const selectedPin = selected?.kind === "pin" ? (pins.find((pin) => pin.id === selected.id) ?? null) : null;
  const selectedSuggestion = selected?.kind === "suggestion" ? (suggestions.find((item) => item.id === selected.id) ?? null) : null;

  // Shareable address for the place in front: /map/?loc=<key>.
  useEffect(() => {
    const key = selected?.kind === "location" ? selected.key : null;
    window.history.replaceState(null, "", key ? `/map/?loc=${encodeURIComponent(key)}` : "/map/");
  }, [selected]);

  const counts = useMemo(() => {
    const result: Counts = {};
    for (const place of locations) {
      const entry = (result[place.category] ??= { total: 0, found: 0 });
      entry.total += 1;
      if (found.has(place.key)) entry.found += 1;
    }
    return result;
  }, [locations, found]);

  const trimmed = query.trim();
  const results = trimmed ? locations.filter((place) => matchesSearch(place, trimmed)) : null;

  const markers = useMemo<CanvasMarker[]>(() => {
    const list: CanvasMarker[] = [];
    const matching = trimmed ? new Set(locations.filter((place) => matchesSearch(place, trimmed)).map((place) => place.key)) : null;
    for (const place of locations) {
      const isSelected = selected?.kind === "location" && selected.key === place.key;
      const isFound = found.has(place.key);
      const shown = matching ? matching.has(place.key) : !prefs.hidden.includes(place.category) && !(prefs.hideFound && isFound);
      if (!shown && !isSelected) continue;
      list.push({ id: `l:${place.key}`, icon: place.category, label: place.title, x: place.x, y: place.y, found: isFound, selected: isSelected, mine: false, detail: place.detail === true });
    }
    if (!matching && !prefs.hidden.includes("pin")) {
      for (const pin of pins) {
        list.push({ id: `p:${pin.id}`, icon: "pin", label: `Your pin: ${pin.title}`, x: pin.x, y: pin.y, found: false, selected: selected?.kind === "pin" && selected.id === pin.id, mine: true, detail: false });
      }
    }
    // Waiting suggestions: the member's own, or all of them for staff (dashed markers).
    if (!matching) {
      for (const item of suggestions) {
        if (draft?.suggestionId === item.id) continue;
        list.push({
          id: `s:${item.id}`,
          icon: item.category,
          label: `Suggestion: ${item.title}`,
          x: item.x,
          y: item.y,
          found: false,
          selected: selected?.kind === "suggestion" && selected.id === item.id,
          mine: item.mine,
          detail: false,
          pending: true,
        });
      }
    }
    if (draft && (!draft.id || draft.suggestionId)) {
      list.push({ id: "draft", icon: draft.kind === "pin" ? "pin" : draft.category, label: "New place", x: draft.x, y: draft.y, found: false, selected: true, mine: true, detail: false });
    }
    return list;
  }, [locations, pins, suggestions, found, prefs, trimmed, selected, draft]);

  const closeOverlays = useCallback(() => {
    setSelected(null);
    setDraft(null);
    setPlacing(null);
    setAskSignIn(null);
    setEditorError(null);
  }, []);

  function select(id: string) {
    if (placing) return;
    setDraft(null);
    setAskSignIn(null);
    if (id.startsWith("l:")) setSelected({ kind: "location", key: id.slice(2) });
    else if (id.startsWith("p:")) setSelected({ kind: "pin", id: id.slice(2) });
    else if (id.startsWith("s:")) setSelected({ kind: "suggestion", id: id.slice(2) });
  }

  function pick(place: MapLocation) {
    closeOverlays();
    setSelected({ kind: "location", key: place.key });
    setSheetOpen(false);
    controls.current?.show(place.x, place.y);
  }

  function pickSuggestion(item: MapSuggestion) {
    closeOverlays();
    setSelected({ kind: "suggestion", id: item.id });
    setSheetOpen(false);
    controls.current?.show(item.x, item.y);
  }

  function startPlacing(kind: Draft["kind"]) {
    closeOverlays();
    if (!signedIn) return setAskSignIn(kind === "pin" ? "pin" : "suggest");
    setSheetOpen(false);
    setPlacing(kind);
  }

  function place(x: number, y: number) {
    if (!placing) return;
    setDraft({ kind: placing, category: placing === "suggestion" ? "atm" : "landmark", title: "", text: "", x, y });
    setPlacing(null);
  }

  async function toggleFound(key: string) {
    const next = !found.has(key);
    const apply = (on: boolean) =>
      setFoundKeys((current) => {
        const copy = new Set(current);
        if (on) copy.add(key);
        else copy.delete(key);
        return copy;
      });
    apply(next);
    const result = await setFound(key, next);
    if (!result.ok) {
      apply(!next);
      setNotice(result.error);
    } else if (next) {
      notifyProgress();
    }
  }

  async function save(change: Draft) {
    setSaving(true);
    setEditorError(null);
    if (change.kind === "pin") {
      const result = await savePin({ id: change.id, title: change.title, note: change.text, x: change.x, y: change.y });
      setSaving(false);
      if (!result.ok) return setEditorError(result.error);
      setPins((current) => [...current.filter((pin) => pin.id !== result.value.id), result.value]);
      setDraft(null);
      setSelected({ kind: "pin", id: result.value.id });
      setNotice(change.id ? "Pin saved" : "Pin added");
      if (prefs.hidden.includes("pin")) updateMapPrefs({ hidden: prefs.hidden.filter((id) => id !== "pin") });
      return;
    }
    if (change.kind === "suggestion") {
      const result = await suggestPlace({ category: change.category, title: change.title, description: change.text, x: change.x, y: change.y });
      setSaving(false);
      if (!result.ok) return setEditorError(result.error);
      setSuggestions((current) => [...current, result.value]);
      setDraft(null);
      setSelected({ kind: "suggestion", id: result.value.id });
      setNotice(staff ? "Suggestion saved" : "Thanks! The team will check it");
      return;
    }
    if (change.suggestionId) {
      const approved = await reviewSuggestion(change.suggestionId, "approve", {
        category: change.category,
        title: change.title,
        description: change.text,
        x: change.x,
        y: change.y,
      });
      setSaving(false);
      if (!approved.ok) return setEditorError(approved.error);
      afterReview(change.suggestionId, approved.value);
      return;
    }
    const result = await saveLocation({ id: change.id, category: change.category, title: change.title, description: change.text, x: change.x, y: change.y });
    setSaving(false);
    if (!result.ok) return setEditorError(result.error);
    setLocations((current) => [...current.filter((item) => item.key !== result.value.key), result.value]);
    setDraft(null);
    setSelected({ kind: "location", key: result.value.key });
    setNotice(change.id ? "Place saved" : "Place added for everyone");
    if (prefs.hidden.includes(result.value.category)) updateMapPrefs({ hidden: prefs.hidden.filter((id) => id !== result.value.category) });
  }

  /** A suggestion was approved (it is now a place) or rejected. */
  function afterReview(id: string, place: MapLocation | null) {
    setSuggestions((current) => current.filter((item) => item.id !== id));
    setDraft(null);
    if (place) {
      setLocations((current) => [...current, place]);
      setSelected({ kind: "location", key: place.key });
      setNotice("Approved and added to the map");
      if (prefs.hidden.includes(place.category)) updateMapPrefs({ hidden: prefs.hidden.filter((item) => item !== place.category) });
    } else {
      setSelected(null);
      setNotice("Suggestion rejected");
    }
  }

  async function review(item: MapSuggestion, decision: "approve" | "reject") {
    setReviewing(true);
    const result = await reviewSuggestion(item.id, decision);
    setReviewing(false);
    if (!result.ok) return setNotice(result.error);
    afterReview(item.id, result.value);
  }

  async function withdraw(item: MapSuggestion) {
    setReviewing(true);
    const result = await withdrawSuggestion(item.id);
    setReviewing(false);
    if (!result.ok) return setNotice(result.error);
    setSuggestions((current) => current.filter((entry) => entry.id !== item.id));
    setSelected(null);
    setNotice("Suggestion withdrawn");
  }

  async function remove() {
    if (selectedPin) {
      const result = await deletePin(selectedPin.id);
      if (!result.ok) return setNotice(result.error);
      setPins((current) => current.filter((pin) => pin.id !== selectedPin.id));
      setNotice("Pin deleted");
    } else if (selectedLocation) {
      const result = await deleteLocation(selectedLocation.key);
      if (!result.ok) return setNotice(result.error);
      setLocations((current) => current.filter((item) => item.key !== selectedLocation.key));
      setNotice("Place deleted");
    }
    setSelected(null);
  }

  function edit() {
    if (selectedPin) setDraft({ kind: "pin", id: selectedPin.id, category: "landmark", title: selectedPin.title, text: selectedPin.note, x: selectedPin.x, y: selectedPin.y });
    else if (selectedLocation)
      setDraft({ kind: "location", id: selectedLocation.key, category: selectedLocation.category, title: selectedLocation.title, text: selectedLocation.description, x: selectedLocation.x, y: selectedLocation.y });
    setSelected(null);
  }

  async function copyLink() {
    if (!selectedLocation) return;
    try {
      await navigator.clipboard.writeText(`${window.location.origin}/map/?loc=${encodeURIComponent(selectedLocation.key)}`);
      setNotice("Link copied");
    } catch {
      setNotice("Could not copy the link");
    }
  }

  function toggleFullscreen() {
    if (fullscreen) void document.exitFullscreen().catch(() => {});
    else void windowRef.current?.requestFullscreen().catch(() => setNotice("Full screen is not available here"));
  }

  const toggleCategory = (id: CategoryId | "pin") =>
    updateMapPrefs({ hidden: prefs.hidden.includes(id) ? prefs.hidden.filter((item) => item !== id) : [...prefs.hidden, id] });

  // Escape closes what is open, newest first.
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (sheetOpen) setSheetOpen(false);
      else closeOverlays();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sheetOpen, closeOverlays]);

  const totalFound = locations.reduce((sum, item) => sum + (found.has(item.key) ? 1 : 0), 0);
  const start = selectedLocation && focus === selectedLocation.key ? { x: selectedLocation.x, y: selectedLocation.y } : null;

  const panel = (id: string, progressClass: string) => (
    <MapPanel
      id={id}
      counts={counts}
      pinCount={pins.length}
      prefs={prefs}
      signedIn={signedIn}
      query={query}
      results={results}
      onQuery={setQuery}
      onPick={pick}
      onShowAll={() => updateMapPrefs({ hidden: [] })}
      onHideAll={() => updateMapPrefs({ hidden: [...CATEGORY_IDS, "pin"] })}
      onToggle={toggleCategory}
      suggestions={suggestions}
      staff={staff}
      onPickSuggestion={pickSuggestion}
      onSuggest={() => startPlacing(staff ? "location" : "suggestion")}
    >
      <div className={progressClass}>
        <ProgressCard signedIn={signedIn} found={totalFound} total={locations.length} pinCount={pins.length} />
      </div>
    </MapPanel>
  );

  const collapsed = prefs.collapsed;
  const overlay = draft ? (
    <PlaceEditor key={`${draft.kind}-${draft.id ?? "new"}-${draft.x}-${draft.y}`} draft={draft} saving={saving} error={editorError} onSave={save} onCancel={closeOverlays} />
  ) : askSignIn ? (
    <SignInCard reason={askSignIn} onClose={closeOverlays} />
  ) : selectedSuggestion ? (
    <SuggestionCard
      key={selectedSuggestion.id}
      suggestion={selectedSuggestion}
      staff={staff}
      busy={reviewing}
      onApprove={() => void review(selectedSuggestion, "approve")}
      onReject={() => void review(selectedSuggestion, "reject")}
      onEdit={() => {
        const item = selectedSuggestion;
        setSelected(null);
        setDraft({ kind: "location", suggestionId: item.id, category: item.category, title: item.title, text: item.description, x: item.x, y: item.y });
      }}
      onWithdraw={() => void withdraw(selectedSuggestion)}
      onClose={closeOverlays}
    />
  ) : selectedLocation ? (
    <PlaceCard
      key={selectedLocation.key}
      item={{ kind: "location", location: selectedLocation }}
      found={found.has(selectedLocation.key)}
      signedIn={signedIn}
      staff={staff}
      onToggleFound={() => void toggleFound(selectedLocation.key)}
      onCopyLink={() => void copyLink()}
      onEdit={edit}
      onDelete={() => void remove()}
      onClose={closeOverlays}
    />
  ) : selectedPin ? (
    <PlaceCard
      key={selectedPin.id}
      item={{ kind: "pin", pin: selectedPin }}
      found={false}
      signedIn={signedIn}
      staff={staff}
      onToggleFound={() => {}}
      onCopyLink={() => {}}
      onEdit={edit}
      onDelete={() => void remove()}
      onClose={closeOverlays}
    />
  ) : null;

  return (
    <section
      ref={windowRef}
      aria-label="Leonida map"
      data-map-window
      className="map-window docked-window relative isolate overflow-hidden rounded-3xl border border-white/12 bg-black shadow-[0_24px_70px_rgb(0_0_0/0.45)]"
    >
      <IconSprite spriteRef={spriteRef} />
      <MapCanvas
        markers={markers}
        iconHtml={iconHtml}
        placing={placing !== null}
        start={start}
        onSelect={select}
        onPlace={place}
        onReady={(ready) => {
          controls.current = ready;
        }}
      />
      <p className="pointer-events-none absolute right-3 bottom-1.5 z-[1000] rounded-full bg-black/75 px-2 py-0.5 text-[11px] text-white/85 max-md:right-auto max-md:left-3">
        Map © Rockstar Games
      </p>

      {/* Wide screens: the panel down the left (it can be folded away). */}
      <aside
        aria-label="Map search and filters"
        hidden={collapsed}
        className="absolute top-3 bottom-3 left-3 z-[1000] w-80 overflow-y-auto overscroll-contain rounded-2xl border border-white/12 bg-black/85 backdrop-blur-md max-md:hidden"
      >
        {panel("map-panel", "xl:hidden")}
      </aside>
      <button
        type="button"
        aria-label={collapsed ? "Show the panel" : "Hide the panel"}
        aria-expanded={!collapsed}
        onClick={() => updateMapPrefs({ collapsed: !collapsed })}
        className={`${controlButton} absolute top-3 z-[1000] max-md:hidden ${collapsed ? "left-3" : "left-[21.25rem]"}`}
      >
        {collapsed ? <ChevronRight aria-hidden className="size-5" /> : <ChevronLeft aria-hidden className="size-5" />}
      </button>

      {/* Big screens: the progress tracker top right, like a game map app. */}
      <div className="absolute top-3 right-3 z-[1000] w-72 max-xl:hidden">
        <ProgressCard signedIn={signedIn} found={totalFound} total={locations.length} pinCount={pins.length} />
      </div>

      {/* Phones: a button opens the panel as a sheet. */}
      <button
        type="button"
        aria-expanded={sheetOpen}
        onClick={() => setSheetOpen(true)}
        className="tap-press absolute top-3 left-3 z-[1000] inline-flex min-h-11 items-center gap-2 rounded-full border border-white/15 bg-black/85 px-4 text-sm font-bold text-white shadow-[0_6px_18px_rgb(0_0_0/0.45)] backdrop-blur-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white md:hidden"
      >
        <SlidersHorizontal aria-hidden className="size-4" />
        Search &amp; filters
      </button>
      {sheet.mounted ? (
        <div className="absolute inset-0 z-[1100] md:hidden">
          <button type="button" aria-label="Close search and filters" tabIndex={-1} onClick={() => setSheetOpen(false)} data-state={sheet.state} className="fx absolute inset-0 bg-black/50" />
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Map search and filters"
            data-state={sheet.state}
            className="fx fx-rise absolute inset-x-0 bottom-0 max-h-[80%] overflow-y-auto overscroll-contain rounded-t-3xl border-t border-white/12 bg-black/95"
          >
            {/* The close button stays in reach while the sheet scrolls (it takes no room of its own). */}
            <div className="sticky top-0 z-10 h-0">
              <button
                type="button"
                aria-label="Close"
                onClick={() => setSheetOpen(false)}
                className="absolute top-2 right-2 grid size-11 place-items-center rounded-full bg-black/80 text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
              >
                <X aria-hidden className="size-5" />
              </button>
            </div>
            {panel("map-sheet", "")}
          </div>
        </div>
      ) : null}

      {/* Map buttons: add a pin, suggest a place (or add one, for staff), full screen, zoom. */}
      <div className="absolute top-3 right-3 z-[1000] flex flex-col gap-2 md:top-auto md:right-3 md:bottom-7 xl:bottom-7">
        <button type="button" aria-label="Add a pin" onClick={() => startPlacing("pin")} className={controlButton}>
          <MapPinPlus aria-hidden className="size-5" />
        </button>
        {staff ? (
          <button type="button" aria-label="Add a place for everyone" onClick={() => startPlacing("location")} className={controlButton}>
            <SquarePlus aria-hidden className="size-5" />
          </button>
        ) : (
          <button type="button" aria-label="Suggest a place" onClick={() => startPlacing("suggestion")} className={controlButton}>
            <MessageSquarePlus aria-hidden className="size-5" />
          </button>
        )}
        {fullscreenAvailable ? (
          <button type="button" aria-label={fullscreen ? "Exit full screen" : "Full screen"} onClick={toggleFullscreen} className={controlButton}>
            {fullscreen ? <Minimize aria-hidden className="size-5" /> : <Maximize aria-hidden className="size-5" />}
          </button>
        ) : null}
        <button type="button" aria-label="Zoom in" onClick={() => controls.current?.zoomIn()} className={controlButton}>
          <Plus aria-hidden className="size-5" />
        </button>
        <button type="button" aria-label="Zoom out" onClick={() => controls.current?.zoomOut()} className={controlButton}>
          <Minus aria-hidden className="size-5" />
        </button>
      </div>

      {/* Placing a pin: tap the map, or use the middle of the view (keyboard). */}
      {placing ? (
        <>
          <span aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 z-[1000] -mt-3 -ml-3 size-6 rounded-full border-2 border-white shadow-[0_0_0_2px_rgb(0_0_0/0.6)]" />
          <div className="pointer-events-none absolute inset-x-3 top-16 z-[1000] flex justify-center md:top-3">
            <div role="status" className="pointer-events-auto flex flex-wrap items-center justify-center gap-2 rounded-2xl border border-white/15 bg-black/90 px-4 py-2.5 shadow-[0_10px_30px_rgb(0_0_0/0.5)] backdrop-blur-md">
              <span className="text-sm font-bold text-white">{placing === "pin" ? "Tap the map where your pin goes" : "Tap the map where the place is"}</span>
              <button
                type="button"
                onClick={() => {
                  const middle = controls.current?.centre();
                  if (middle) place(middle.x, middle.y);
                }}
                className="tap-press inline-flex min-h-11 items-center rounded-full bg-white px-4 text-sm font-bold text-black hover:bg-vice-pink hover:text-accent-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Use the middle
              </button>
              <button
                type="button"
                onClick={() => setPlacing(null)}
                className="tap-press inline-flex min-h-11 items-center rounded-full border border-white/20 px-4 text-sm font-bold text-white hover:border-white/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Cancel
              </button>
            </div>
          </div>
        </>
      ) : null}

      {/* The picked place, or the pin/place being written. */}
      {overlay ? (
        <div className={`pointer-events-none absolute inset-x-3 bottom-7 z-[1050] flex justify-center ${collapsed ? "" : "md:left-[21.5rem]"} md:right-16`}>{overlay}</div>
      ) : null}

      {/* Short confirmations ("Pin added", "Link copied"). */}
      <div className="pointer-events-none absolute inset-x-0 top-16 z-[1200] flex justify-center px-4 md:top-4" role="status" aria-live="polite">
        {noticeView.item ? (
          <p data-state={noticeView.state} className="fx fx-drop rounded-full bg-white px-4 py-2 text-sm font-bold text-black shadow-[0_10px_30px_rgb(0_0_0/0.5)]">
            {noticeView.item}
          </p>
        ) : null}
      </div>
    </section>
  );
}
