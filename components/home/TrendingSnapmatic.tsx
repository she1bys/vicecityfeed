import Link from "next/link";
import { ArrowRight, BarChart3, Heart, ImageIcon, MessageCircle } from "lucide-react";
import { Avatar } from "@/components/account/Avatar";
import { RelativeTime } from "@/components/social/RelativeTime";
import type { SocialPost } from "@/lib/social";

const count = (value: number) => value.toLocaleString("en-US");
const COLUMNS: Record<number, string> = { 1: "md:max-w-xl", 2: "md:grid-cols-2", 3: "md:grid-cols-3" };

/** Home: the week's most-liked Snapmatic posts, each opening the post. */
export function TrendingSnapmatic({ posts }: { posts: SocialPost[] }) {
  if (posts.length === 0) return null;
  return (
    <section aria-labelledby="trending-title" className="mx-auto max-w-7xl px-4 pt-14 sm:pt-20 md:px-6" data-trending-snapmatic>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div>
          <p className="leonida-kicker">Snapmatic</p>
          <h2 id="trending-title" className="poster-title mt-2 text-5xl text-white sm:text-6xl">
            Trending now
          </h2>
          <span aria-hidden className="title-rule mt-4" />
        </div>
        <Link
          href="/social/"
          className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-white/25 px-4 text-sm font-bold text-white transition-colors hover:border-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          See all posts
          <ArrowRight aria-hidden className="size-4" />
        </Link>
      </div>
      {/* Fewer than three posts share the row instead of leaving a gap. */}
      <ul className={`mt-6 grid gap-4 ${COLUMNS[Math.min(posts.length, 3)]}`}>
        {posts.map((post) => (
          <li key={post.id} className="min-w-0">
            <Link
              href={`/social/post/${post.id}/`}
              className="postcard-card relative flex h-full flex-col rounded-2xl border border-white/10 bg-surface p-5 focus-visible:outline-2 focus-visible:outline-offset-[3px] focus-visible:outline-white"
            >
              <span className="flex min-w-0 items-center gap-3">
                <Avatar displayName={post.displayName} avatarUrl={post.avatarUrl} size={40} />
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-bold text-white">{post.displayName}</span>
                  <span className="block truncate text-sm text-white/75">
                    @{post.handle} · <RelativeTime iso={post.createdAt} />
                  </span>
                </span>
              </span>
              <span className="mt-3 line-clamp-5 text-base leading-relaxed break-words whitespace-pre-line text-white">
                {post.body}
              </span>
              <span className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1 pt-4 text-sm text-white/80">
                <span className="inline-flex items-center gap-1.5">
                  <Heart aria-hidden className="size-4" />
                  {count(post.likeCount)} <span className="sr-only">{post.likeCount === 1 ? "like" : "likes"}</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MessageCircle aria-hidden className="size-4" />
                  {count(post.replyCount)} <span className="sr-only">{post.replyCount === 1 ? "reply" : "replies"}</span>
                </span>
                {post.images.length > 0 ? (
                  <span className="inline-flex items-center gap-1.5">
                    <ImageIcon aria-hidden className="size-4" />
                    {post.images.length === 1 ? "1 photo" : `${post.images.length} photos`}
                  </span>
                ) : null}
                {post.poll ? (
                  <span className="inline-flex items-center gap-1.5">
                    <BarChart3 aria-hidden className="size-4" />
                    Poll
                  </span>
                ) : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
