import type { Metadata } from "next";
import { BrowserWindow } from "@/components/browser/BrowserWindow";

export const metadata: Metadata = {
  alternates: { canonical: "/browser/" },
  title: "Browser",
  description:
    "Search the web for Grand Theft Auto VI without leaving Vice City Feed. A Google search bar kept to GTA 6: news, trailers, the map and more.",
};

export default function BrowserPage() {
  return (
    // The window fills the page from edge to edge (a slim gutter keeps its rounded corners in view).
    <main id="main" className="w-full px-2 pt-2 pb-3 sm:px-3 sm:pt-3">
      {/* The page's title, for screen readers and search engines (the window is the page). */}
      <h1 className="sr-only">Browser</h1>
      <BrowserWindow />
    </main>
  );
}
