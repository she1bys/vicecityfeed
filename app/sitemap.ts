import type { MetadataRoute } from "next";
import { getAllAuthorSlugs } from "@/lib/articles";
import { getAllPublishedArticles } from "@/lib/articles-server";
import { SITE } from "@/lib/site";
import { getSitemapEntries } from "@/lib/social";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const staticRoutes = [
    "",
    "/feed",
    "/social",
    "/the-map",
    "/garage-mods",
    "/reviews",
    "/map",
    "/album",
    "/browser",
    "/editorial-guidelines",
    "/authors",
    "/signup",
  ];

  // Every URL with its trailing slash, as the site serves it (no redirects).
  const pages: MetadataRoute.Sitemap = staticRoutes.map((path) => ({
    url: `${SITE.url}${path}/`,
    changeFrequency: "daily",
    priority: path === "" ? 1 : 0.7,
  }));

  const posts: MetadataRoute.Sitemap = (await getAllPublishedArticles()).map((article) => ({
    url: `${SITE.url}/posts/${article.slug}/`,
    lastModified: new Date(article.updatedAt ?? article.publishedAt),
    changeFrequency: "weekly",
    priority: 0.8,
  }));

  const authors: MetadataRoute.Sitemap = getAllAuthorSlugs().map((slug) => ({
    url: `${SITE.url}/authors/${slug}/`,
    changeFrequency: "weekly",
    priority: 0.6,
  }));

  // The community: public posts and the profiles of people who post.
  const community = await getSitemapEntries();
  const socialPosts: MetadataRoute.Sitemap = community.posts.map((post) => ({
    url: `${SITE.url}/social/post/${post.id}/`,
    lastModified: new Date(post.createdAt),
    changeFrequency: "weekly",
    priority: 0.5,
  }));
  const profiles: MetadataRoute.Sitemap = community.profiles.map((profile) => ({
    url: `${SITE.url}/u/${profile.handle}/`,
    lastModified: new Date(profile.lastPostAt),
    changeFrequency: "daily",
    priority: 0.5,
  }));

  return [...pages, ...posts, ...authors, ...profiles, ...socialPosts];
}
