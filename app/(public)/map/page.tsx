import type { Metadata } from "next";
import { MapApp } from "@/components/map/MapApp";
import { LOCATION_KEY_PATTERN } from "@/lib/map";
import { OFFICIAL_PLACES } from "@/lib/map-places";
import { getMapViewer, getStaffLocations } from "@/lib/map-server";

export const metadata: Metadata = {
  alternates: { canonical: "/map/" },
  title: "Map",
  description:
    "Interactive GTA 6 map of Leonida, on Rockstar's official map: Vice City, the Keys, Port Gellhorn and more. Search places, filter by category and track what you've found.",
  openGraph: { images: [{ url: "/map/leonida-share.jpg", width: 1200, height: 630, alt: "Rockstar's official map of Leonida, around Vice City" }] },
};

type MapPageProps = { searchParams: Promise<{ loc?: string }> };

export default async function MapPage({ searchParams }: MapPageProps) {
  const [{ loc }, staffPlaces, viewer] = await Promise.all([searchParams, getStaffLocations(), getMapViewer()]);
  const focus = typeof loc === "string" && LOCATION_KEY_PATTERN.test(loc) ? loc : null;
  return (
    // The map fills the page from edge to edge (a slim gutter keeps its rounded corners in view).
    <main id="main" className="w-full px-2 pt-2 pb-3 sm:px-3 sm:pt-3">
      <h1 className="sr-only">GTA 6 map of Leonida</h1>
      <MapApp
        places={[...OFFICIAL_PLACES, ...staffPlaces]}
        viewer={viewer ? { staff: viewer.staff, found: viewer.found, pins: viewer.pins, suggestions: viewer.suggestions } : null}
        focus={focus}
      />
    </main>
  );
}
