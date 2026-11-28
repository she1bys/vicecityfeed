import { OFFICIAL_PLACES } from "./map-places";

/**
 * Reputation: members earn points, levels and badges for what they do on the
 * site (posting, getting likes and followers, finding places on the Map and
 * suggesting places staff approve). Worked out from live data by the
 * `member_reputation` database function, so nothing extra is stored.
 */
export type ReputationStats = {
  posts: number;
  likes: number;
  followers: number;
  found: number;
  /** Towns on Rockstar's map marked as found. */
  towns: number;
  /** Map suggestions that staff approved. */
  approved: number;
};

export const EMPTY_STATS: ReputationStats = { posts: 0, likes: 0, followers: 0, found: 0, towns: 0, approved: 0 };

/** The towns printed on Rockstar's map (one badge is for finding them all). */
export const TOWN_KEYS: string[] = OFFICIAL_PLACES.filter((place) => place.category === "town").map((place) => place.key);

export const POINTS: Record<keyof ReputationStats, number> = {
  posts: 10,
  likes: 2,
  followers: 5,
  found: 3,
  towns: 0,
  approved: 25,
};

export function reputationPoints(stats: ReputationStats): number {
  return (Object.keys(POINTS) as (keyof ReputationStats)[]).reduce((sum, key) => sum + stats[key] * POINTS[key], 0);
}

/** Points needed to reach a level: 0, 50, 150, 300, 500... (each level asks 50 more than the last). */
export function pointsForLevel(level: number): number {
  return 25 * level * (level - 1);
}

const TITLES: [number, string][] = [
  [15, "Leonida legend"],
  [10, "Kingpin"],
  [8, "Big shot"],
  [6, "Player"],
  [4, "Hustler"],
  [2, "Local"],
  [1, "Tourist"],
];

export function levelTitle(level: number): string {
  return TITLES.find(([from]) => level >= from)?.[1] ?? "Tourist";
}

export type Level = {
  level: number;
  title: string;
  points: number;
  /** Points where this level started and where the next one starts. */
  floor: number;
  next: number;
};

export function levelFor(points: number): Level {
  const safe = Math.max(0, Math.floor(points));
  let level = 1;
  while (pointsForLevel(level + 1) <= safe) level += 1;
  return { level, title: levelTitle(level), points: safe, floor: pointsForLevel(level), next: pointsForLevel(level + 1) };
}

export type BadgeIcon = "post" | "posts" | "like" | "likes" | "followers" | "found" | "found-more" | "towns" | "approved";

export type Badge = {
  id: string;
  title: string;
  description: string;
  icon: BadgeIcon;
  stat: keyof ReputationStats;
  goal: number;
};

export const BADGES: Badge[] = [
  { id: "first-post", title: "First words", description: "Post on Snapmatic.", icon: "post", stat: "posts", goal: 1 },
  { id: "posts-25", title: "Regular", description: "Post 25 times on Snapmatic.", icon: "posts", stat: "posts", goal: 25 },
  { id: "first-like", title: "Noticed", description: "Get your first like.", icon: "like", stat: "likes", goal: 1 },
  { id: "likes-100", title: "Crowd favourite", description: "Get 100 likes.", icon: "likes", stat: "likes", goal: 100 },
  { id: "followers-10", title: "Local celebrity", description: "Have 10 followers.", icon: "followers", stat: "followers", goal: 10 },
  { id: "found-10", title: "Explorer", description: "Mark 10 places found on the Map.", icon: "found", stat: "found", goal: 10 },
  { id: "found-25", title: "Trailblazer", description: "Mark 25 places found on the Map.", icon: "found-more", stat: "found", goal: 25 },
  { id: "all-towns", title: "Leonida tourist", description: `Find all ${TOWN_KEYS.length} towns on the Map.`, icon: "towns", stat: "towns", goal: TOWN_KEYS.length },
  { id: "mapmaker", title: "Mapmaker", description: "Suggest a place that staff add to the Map.", icon: "approved", stat: "approved", goal: 1 },
];

export function badgeProgress(badge: Badge, stats: ReputationStats): { value: number; earned: boolean } {
  const value = Math.min(stats[badge.stat], badge.goal);
  return { value, earned: stats[badge.stat] >= badge.goal };
}

export function earnedBadgeIds(stats: ReputationStats): string[] {
  return BADGES.filter((badge) => badgeProgress(badge, stats).earned).map((badge) => badge.id);
}

const count = (value: unknown) => {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.floor(number) : 0;
};

/** The database function's row (counts come back as numbers or strings). */
export function statsFromRow(row: unknown): ReputationStats | null {
  const data = Array.isArray(row) ? row[0] : row;
  if (!data || typeof data !== "object") return null;
  const record = data as Record<string, unknown>;
  return {
    posts: count(record.posts),
    likes: count(record.likes),
    followers: count(record.followers),
    found: count(record.found),
    towns: count(record.towns),
    approved: count(record.approved),
  };
}

/** What this device has already celebrated, per member. */
export type SeenAchievements = { badges: string[]; level: number };

export type Achievement =
  | { kind: "badge"; badge: Badge }
  | { kind: "level"; level: Level };

/**
 * New badges and a level-up since `seen`. With nothing seen yet (a new
 * device), nothing is announced: what you already had is not news.
 */
export function newAchievements(seen: SeenAchievements | null, stats: ReputationStats): { announce: Achievement[]; seen: SeenAchievements } {
  const earned = earnedBadgeIds(stats);
  const level = levelFor(reputationPoints(stats));
  const next: SeenAchievements = {
    // Keep badges seen before, so losing one (an unlike) and earning it back is not news twice.
    badges: [...new Set([...(seen?.badges ?? []), ...earned])],
    level: Math.max(seen?.level ?? 0, level.level),
  };
  if (!seen) return { announce: [], seen: next };
  const announce: Achievement[] = BADGES.filter((badge) => earned.includes(badge.id) && !seen.badges.includes(badge.id)).map(
    (badge) => ({ kind: "badge", badge }),
  );
  if (level.level > seen.level) announce.push({ kind: "level", level });
  return { announce, seen: next };
}
