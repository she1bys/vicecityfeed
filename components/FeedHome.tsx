import { HomeDesk } from "@/components/HomeDesk";
import { HomeWelcome } from "@/components/HomeWelcome";
import { HomeProgress } from "@/components/home/HomeProgress";
import { LeonidaHero } from "@/components/home/LeonidaHero";
import { LeonidaRegions } from "@/components/home/LeonidaRegions";
import { SnapmaticBanner } from "@/components/home/SnapmaticBanner";
import { TrendingSnapmatic } from "@/components/home/TrendingSnapmatic";
import { getPublishedFeed } from "@/lib/articles-server";
import { getTrendingPosts } from "@/lib/social";

/**
 * The home page, like a game's title screen: the opening scene, the latest
 * stories, what's trending on Snapmatic, your progress, then the regions of
 * Leonida and an invitation to Snapmatic.
 */
export async function FeedHome() {
  const [articles, trending] = await Promise.all([getPublishedFeed(), getTrendingPosts(3).catch(() => [])]);
  return (
    <main id="main">
      <LeonidaHero />
      <HomeWelcome />
      <HomeDesk articles={articles} />
      <TrendingSnapmatic posts={trending} />
      <HomeProgress />
      <LeonidaRegions />
      <SnapmaticBanner />
    </main>
  );
}
