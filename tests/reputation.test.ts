import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  BADGES,
  EMPTY_STATS,
  earnedBadgeIds,
  levelFor,
  newAchievements,
  pointsForLevel,
  reputationPoints,
  statsFromRow,
  TOWN_KEYS,
} from "../lib/reputation";
import { OFFICIAL_PLACES } from "../lib/map-places";

test("levels start at 1 and each one asks 50 more rep than the last", () => {
  assert.deepEqual([1, 2, 3, 4, 5].map(pointsForLevel), [0, 50, 150, 300, 500]);
  assert.equal(levelFor(0).level, 1);
  assert.equal(levelFor(0).title, "Tourist");
  assert.equal(levelFor(49).level, 1);
  assert.equal(levelFor(50).level, 2);
  assert.equal(levelFor(50).title, "Local");
  assert.deepEqual(levelFor(160), { level: 3, title: "Local", points: 160, floor: 150, next: 300 });
  assert.equal(levelFor(-20).level, 1);
  assert.equal(levelFor(pointsForLevel(15)).title, "Leonida legend");
});

test("rep adds up posts, likes, followers, places found and approved suggestions", () => {
  assert.equal(reputationPoints(EMPTY_STATS), 0);
  assert.equal(
    reputationPoints({ posts: 2, likes: 5, followers: 1, found: 4, towns: 4, approved: 1 }),
    2 * 10 + 5 * 2 + 1 * 5 + 4 * 3 + 25,
  );
});

test("badges have unique ids, and the towns badge covers every town on Rockstar's map", () => {
  assert.equal(new Set(BADGES.map((badge) => badge.id)).size, BADGES.length);
  const towns = OFFICIAL_PLACES.filter((place) => place.category === "town");
  assert.equal(TOWN_KEYS.length, towns.length);
  assert.equal(TOWN_KEYS.length, 18);
  assert.equal(BADGES.find((badge) => badge.id === "all-towns")?.goal, 18);
  assert.deepEqual(earnedBadgeIds(EMPTY_STATS), []);
  assert.deepEqual(earnedBadgeIds({ ...EMPTY_STATS, posts: 1, found: 10 }), ["first-post", "found-10"]);
});

test("a new device announces nothing; after that only new badges and levels are announced, once", () => {
  const first = newAchievements(null, { ...EMPTY_STATS, posts: 1 });
  assert.deepEqual(first.announce, []);
  assert.deepEqual(first.seen, { badges: ["first-post"], level: 1 });

  // 10 places found: Explorer, and 10 + 30 = 40 rep is still level 1.
  const explorer = newAchievements(first.seen, { ...EMPTY_STATS, posts: 1, found: 10 });
  assert.deepEqual(explorer.announce.map((a) => (a.kind === "badge" ? a.badge.id : a.kind)), ["found-10"]);

  // 20 found: 70 rep, level 2.
  const levelUp = newAchievements(explorer.seen, { ...EMPTY_STATS, posts: 1, found: 20 });
  assert.equal(levelUp.announce.length, 1);
  const [only] = levelUp.announce;
  assert.equal(only?.kind, "level");
  assert.equal(only?.kind === "level" ? only.level.level : 0, 2);

  // Unmarking places and marking them again is not news twice.
  const dropped = newAchievements(levelUp.seen, { ...EMPTY_STATS, posts: 1 });
  assert.deepEqual(dropped.announce, []);
  assert.deepEqual(newAchievements(dropped.seen, { ...EMPTY_STATS, posts: 1, found: 20 }).announce, []);
});

test("the database row is read safely", () => {
  assert.deepEqual(statsFromRow([{ posts: "3", likes: 2, followers: null, found: 1.7, towns: -4, approved: "x" }]), {
    posts: 3,
    likes: 2,
    followers: 0,
    found: 1,
    towns: 0,
    approved: 0,
  });
  assert.equal(statsFromRow(null), null);
  assert.equal(statsFromRow([]), null);
});

test("member_reputation is in the schema, read-only counts anyone may ask for", () => {
  const schema = readFileSync("supabase/schema.sql", "utf8");
  const fn = schema.slice(schema.indexOf("create or replace function public.member_reputation"));
  assert.match(fn, /returns table \(posts bigint, likes bigint, followers bigint, found bigint, towns bigint, approved bigint\)/);
  assert.match(fn, /stable\s+security definer\s+set search_path = public/);
  assert.match(fn, /grant execute on function public\.member_reputation\(uuid, text\[\]\) to anon, authenticated;/);
  assert.doesNotMatch(fn.slice(0, fn.indexOf("$$;")), /\b(insert|update|delete)\b/i);
  // Hidden posts and liking your own post don't count.
  assert.match(fn, /p\.hidden = false and r\.reaction = 'like' and r\.user_id <> p_member/);
});
