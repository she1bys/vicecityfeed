import type { Metadata } from "next";
import { BrowserWindow } from "@/components/browser/BrowserWindow";
import { PageHeader } from "@/components/PageHeader";

export const metadata: Metadata = {
  alternates: { canonical: "/browser/" },
  title: "Browser",
  description:
    "Search the web for Grand Theft Auto VI without leaving Vice City Feed. A Google search bar kept to GTA 6: news, trailers, the map and more.",
};

export default function BrowserPage() {
  return (
    <main id="main" className="mx-auto w-full max-w-5xl px-4 pt-6 pb-16 md:px-6 md:pt-10">
      <PageHeader
        kicker="Google search"
        title="Browser"
        description="Search the web for GTA 6, right here. Results come from Google."
      />
      <BrowserWindow />
    </main>
  );
}
