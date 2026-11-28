"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { MAP_IMAGE, MAP_NATIVE_ZOOM, MAP_TILE_SIZE, MAP_TILE_URL } from "@/lib/map";

/** A marker to draw: a place or one of your pins. */
export type CanvasMarker = {
  id: string;
  /** Category id, or "pin". */
  icon: string;
  label: string;
  x: number;
  y: number;
  found: boolean;
  selected: boolean;
  mine: boolean;
  /** Only shown once the map is zoomed in (unless selected). */
  detail: boolean;
  /** A suggestion waiting for review (drawn dashed). */
  pending?: boolean;
};

/** Zoom from which close-up places show. */
const CLOSE_ZOOM = 2.75;
/** Below this zoom the markers are drawn smaller. */
const FAR_ZOOM = 1.5;

/** What the buttons around the map can ask of it. */
export type MapControls = {
  zoomIn: () => void;
  zoomOut: () => void;
  /** Bring a point into view (zooming in if the map is far out). */
  show: (x: number, y: number) => void;
  /** The point in the middle of the view. */
  centre: () => { x: number; y: number };
};

type Props = {
  markers: CanvasMarker[];
  /** SVG markup per icon name (drawn by React, read once). */
  iconHtml: Record<string, string>;
  placing: boolean;
  /** Where to open (a shared place), or null for the whole state. */
  start: { x: number; y: number } | null;
  onSelect: (id: string) => void;
  onPlace: (x: number, y: number) => void;
  onReady: (controls: MapControls) => void;
};

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

function markerHtml(marker: CanvasMarker, iconHtml: Record<string, string>) {
  const flags = [marker.found ? "data-found" : "", marker.selected ? "data-selected" : "", marker.mine ? "data-mine" : "", marker.pending ? "data-pending" : ""].join(" ");
  return `<span class="map-marker-dot" ${flags}>${iconHtml[marker.icon] ?? ""}</span>`;
}

/**
 * Rockstar's map of Leonida, tiled, with pan and zoom (drag, pinch, wheel,
 * arrow keys and +/-). Markers are buttons: Enter or a click selects them.
 */
export function MapCanvas({ markers, iconHtml, placing, start, onSelect, onPlace, onReady }: Props) {
  const elementRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const leafletRef = useRef<typeof Leaflet | null>(null);
  const drawn = useRef(new Map<string, { marker: Leaflet.Marker; look: string }>());
  const latest = useRef({ onSelect, onPlace, placing });
  const [ready, setReady] = useState(false);
  // A small picture of the whole map shows at once (drawn by the server) until the real tiles are in.
  const [tilesIn, setTilesIn] = useState(false);
  // Read once, when the map is made.
  const startRef = useRef(start);
  const onReadyRef = useRef(onReady);

  useEffect(() => {
    latest.current = { onSelect, onPlace, placing };
  });

  useEffect(() => {
    let cancelled = false;
    const markersDrawn = drawn.current;
    void import("leaflet").then(({ default: L }) => {
      const element = elementRef.current;
      if (cancelled || !element) return;
      const map = L.map(element, {
        crs: L.CRS.Simple,
        minZoom: 0,
        // One step past the poster's full size; further would only stretch it.
        maxZoom: MAP_NATIVE_ZOOM + 1,
        zoomSnap: 0.25,
        zoomDelta: 0.5,
        wheelPxPerZoomLevel: 100,
        zoomControl: false,
        attributionControl: false,
        maxBoundsViscosity: 0.9,
        zoomAnimation: !reducedMotion(),
      });
      const toLatLng = (x: number, y: number) => map.unproject([x * MAP_IMAGE.width, y * MAP_IMAGE.height], MAP_NATIVE_ZOOM);
      const bounds = L.latLngBounds(toLatLng(0, 1), toLatLng(1, 0));
      // High-density screens (phones, Retina): each tile is drawn at half its size, from the next
      // zoom level up, so there are two or three real pixels per screen point instead of a stretched image.
      const sharpScreen = window.devicePixelRatio >= 1.5;
      const tiles = L.tileLayer(MAP_TILE_URL, {
        tileSize: sharpScreen ? MAP_TILE_SIZE / 2 : MAP_TILE_SIZE,
        zoomOffset: sharpScreen ? 1 : 0,
        noWrap: true,
        bounds,
        minNativeZoom: 0,
        maxNativeZoom: sharpScreen ? MAP_NATIVE_ZOOM - 1 : MAP_NATIVE_ZOOM,
        maxZoom: MAP_NATIVE_ZOOM + 1,
        keepBuffer: 4,
      }).addTo(map);
      tiles.once("load", () => setTilesIn(true));
      map.setMaxBounds(bounds.pad(0.2));
      // The first view fits the whole state exactly (not rounded to a zoom step),
      // so it lines up with the preview picture shown while the tiles load.
      map.options.zoomSnap = 0;
      map.fitBounds(bounds, { animate: false });
      map.options.zoomSnap = 0.25;
      // Never zoom out further than the whole state.
      map.setMinZoom(Math.max(0, map.getZoom() - 0.5));
      const opening = startRef.current;
      if (opening) map.setView(toLatLng(opening.x, opening.y), Math.max(map.getZoom(), 3.5), { animate: false });

      const container = map.getContainer();
      const markClose = () => {
        const zoom = map.getZoom();
        if (zoom >= CLOSE_ZOOM) container.dataset.close = "";
        else delete container.dataset.close;
        if (zoom < FAR_ZOOM) container.dataset.far = "";
        else delete container.dataset.far;
      };
      markClose();
      map.on("zoomend", markClose);
      container.setAttribute("role", "region");
      container.setAttribute("aria-roledescription", "map");
      container.setAttribute("aria-label", "Map of Leonida. Drag or use the arrow keys to move, plus and minus to zoom.");

      map.on("click", (event: Leaflet.LeafletMouseEvent) => {
        if (!latest.current.placing) return;
        const point = map.project(event.latlng, MAP_NATIVE_ZOOM);
        latest.current.onPlace(Math.min(1, Math.max(0, point.x / MAP_IMAGE.width)), Math.min(1, Math.max(0, point.y / MAP_IMAGE.height)));
      });

      leafletRef.current = L;
      mapRef.current = map;
      onReadyRef.current({
        zoomIn: () => map.zoomIn(),
        zoomOut: () => map.zoomOut(),
        show: (x, y) => {
          const target = toLatLng(x, y);
          const zoom = Math.max(map.getZoom(), 3.5);
          if (reducedMotion()) map.setView(target, zoom, { animate: false });
          else map.flyTo(target, zoom, { duration: 0.6 });
        },
        centre: () => {
          const point = map.project(map.getCenter(), MAP_NATIVE_ZOOM);
          return { x: point.x / MAP_IMAGE.width, y: point.y / MAP_IMAGE.height };
        },
      });
      setReady(true);
    });
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markersDrawn.clear();
    };
  }, []);

  // Draw the markers: add new ones, redraw changed ones, remove the rest.
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!ready || !map || !L) return;
    const seen = new Set<string>();
    for (const marker of markers) {
      seen.add(marker.id);
      const look = `${marker.pending === true}|${marker.detail}|${marker.icon}|${marker.label}|${marker.found}|${marker.selected}|${marker.mine}|${marker.x}|${marker.y}|${iconHtml[marker.icon] ? 1 : 0}`;
      const existing = drawn.current.get(marker.id);
      if (existing?.look === look) continue;
      existing?.marker.remove();
      const size = 34;
      const drawnMarker = L.marker(map.unproject([marker.x * MAP_IMAGE.width, marker.y * MAP_IMAGE.height], MAP_NATIVE_ZOOM), {
        icon: L.divIcon({ className: "map-marker", html: markerHtml(marker, iconHtml), iconSize: [size, size], iconAnchor: [size / 2, size / 2] }),
        keyboard: true,
        riseOnHover: true,
        zIndexOffset: marker.selected ? 1000 : marker.mine ? 500 : 0,
      });
      drawnMarker.on("click", () => latest.current.onSelect(marker.id));
      drawnMarker.addTo(map);
      const element = drawnMarker.getElement();
      if (element) {
        element.setAttribute("role", "button");
        element.setAttribute("aria-label", marker.found ? `${marker.label} (found)` : marker.label);
        if (marker.selected) element.setAttribute("aria-pressed", "true");
        element.dataset.markerId = marker.id;
        if (marker.detail) element.dataset.detail = "";
        element.addEventListener("keydown", (event) => {
          if (event.key !== "Enter" && event.key !== " ") return;
          event.preventDefault();
          latest.current.onSelect(marker.id);
        });
      }
      drawn.current.set(marker.id, { marker: drawnMarker, look });
    }
    for (const [id, { marker }] of drawn.current) {
      if (seen.has(id)) continue;
      marker.remove();
      drawn.current.delete(id);
    }
  }, [ready, markers, iconHtml]);

  return (
    <>
      <div ref={elementRef} data-map-canvas data-placing={placing ? "" : undefined} className="map-canvas absolute inset-0" />
      {/* Shown until the tiles load: the whole state, where the map opens (not when it opens on a shared place). */}
      {start ? null : (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src="/map/leonida-preview.webp"
          alt=""
          aria-hidden
          width={400}
          height={558}
          fetchPriority="high"
          data-map-preview
          data-hidden={tilesIn ? "" : undefined}
          className="map-preview pointer-events-none absolute inset-0 z-[450] h-full w-full object-contain"
        />
      )}
    </>
  );
}
