"use client";

import { ContinueReading } from "@/components/ContinueReading";
import { EmptyFeed } from "@/components/EmptyStories";
import { Hero } from "@/components/Hero";
import { WireFeed } from "@/components/WireFeed";
import { articleOnPage } from "@/lib/publish-pages";
import type { FeedArticle } from "@/lib/types";

type HomeDeskProps = {
  articles: FeedArticle[];
};

export function HomeDesk({ articles }: HomeDeskProps) {
  const live = articles.filter((article) =>
    articleOnPage(article, "feed"),
  );
  const liveLead =
    live.find((article) => article.heroRank === 1) ??
    live.find((article) => article.featured) ??
    live[0];

  if (!liveLead) {
    return (
      <section
        id="desk"
        aria-labelledby="hero-heading"
        className="mx-auto max-w-7xl px-4 py-10 md:px-6 md:py-16"
      >
        <EmptyFeed />
      </section>
    );
  }

  return (
    <>
      <ContinueReading articles={live} />
      {/* "Latest stories" in the opening scene scrolls here (clear of the fixed header). */}
      <section id="latest" aria-labelledby="latest-title" className="scroll-mt-[calc(var(--header-total-min)+1rem)]">
        <div className="mx-auto max-w-7xl px-4 pt-12 pb-2 sm:pt-16 md:px-6">
          <p className="leonida-kicker">The Vice City Feed desk</p>
          <h2 id="latest-title" className="poster-title text-white mt-2 text-5xl sm:text-6xl">
            Latest from Leonida
          </h2>
          <span aria-hidden className="title-rule mt-4" />
        </div>
        <Hero article={liveLead} />
        <div id="desk" className="mx-auto max-w-7xl px-4 py-8 sm:py-12 md:px-6">
          <WireFeed articles={live} syncWithUrl shareLeadCover={false} srHeading={false} />
        </div>
      </section>
    </>
  );
}
