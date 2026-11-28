import { HomeDesk } from "@/components/HomeDesk";
import { HomeWelcome } from "@/components/HomeWelcome";
import { LeonidaHero } from "@/components/home/LeonidaHero";
import { LeonidaRegions } from "@/components/home/LeonidaRegions";
import { SnapmaticBanner } from "@/components/home/SnapmaticBanner";
import { getPublishedFeed } from "@/lib/articles-server";

export async function FeedHome() {
  const articles = await getPublishedFeed();
  return (
    <main id="main">
      <LeonidaHero />
      <HomeWelcome />
      <HomeDesk articles={articles} />
      <LeonidaRegions />
      <SnapmaticBanner />
    </main>
  );
}
