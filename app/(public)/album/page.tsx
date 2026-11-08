import type { Metadata } from "next";
import { AlbumListening } from "@/components/AlbumListening";

export const metadata: Metadata = {
  alternates: { canonical: "/album/" },
  title: "The Album",
  description:
    "Play the six official singles from Grand Theft Auto VI: The Album, plus Justice’s “Flower In A Hurricane”, in-page via the official YouTube uploads. The full 34-track album arrives November 19, 2026.",
};

export default function AlbumPage() {
  return <AlbumListening />;
}
