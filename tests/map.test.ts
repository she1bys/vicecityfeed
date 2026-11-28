import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { CATEGORY_IDS, LOCATION_KEY_PATTERN, matchesSearch, MAP_IMAGE } from "../lib/map";
import { locationInputSchema, pinInputSchema, suggestionInputSchema } from "../lib/map-schemas";
import { OFFICIAL_PLACES } from "../lib/map-places";
import { hidesFooter, sectionHome, sectionName } from "../lib/sections";
import { isNavActive, NAV_ITEMS } from "../lib/site";

test("the nav has Map straight after Snapmatic, and /the-map stays with Articles", () => {
  assert.deepEqual(
    NAV_ITEMS.map((item) => item.label),
    ["Articles", "Snapmatic", "Map", "Album", "Browser"],
  );
  assert.equal(isNavActive("/map/", "/map"), true);
  assert.equal(isNavActive("/the-map/", "/map"), false);
  assert.equal(isNavActive("/the-map/", "/"), true);
  assert.equal(sectionHome("/map/"), "/map/");
  assert.equal(sectionName("/map/"), "Map");
  assert.equal(hidesFooter("/map/"), true);
  assert.equal(sectionHome("/mapping"), "/");
});

test("the database allows exactly the categories the site uses (places and suggestions)", () => {
  const schema = readFileSync(new URL("../supabase/schema.sql", import.meta.url), "utf8");
  for (const table of ["map_locations", "map_suggestions"]) {
    const block = schema.match(new RegExp(`create table if not exists public\\.${table}[\\s\\S]*?category text not null check \\(category in \\(([\\s\\S]*?)\\)\\)`));
    assert.ok(block, `${table} category check not found`);
    const inSql = [...block[1].matchAll(/'([a-z]+)'/g)].map((match) => match[1]);
    assert.deepEqual([...inSql].sort(), [...CATEGORY_IDS].sort(), table);
  }
});

test("official places: unique keys, on the map, valid for the found table", () => {
  const keys = new Set<string>();
  for (const place of OFFICIAL_PLACES) {
    assert.ok(!keys.has(place.key), `duplicate ${place.key}`);
    keys.add(place.key);
    assert.match(place.key, LOCATION_KEY_PATTERN);
    assert.ok(place.x > 0 && place.x < 1 && place.y > 0 && place.y < 1, place.key);
    assert.ok((CATEGORY_IDS as string[]).includes(place.category), place.key);
    assert.ok(place.title.length > 0 && place.title.length <= 80);
    assert.equal(place.official, true);
  }
  assert.ok(OFFICIAL_PLACES.some((place) => place.key === "rs-vice-city"));
  // The map is portrait, like Rockstar's poster.
  assert.ok(MAP_IMAGE.height > MAP_IMAGE.width);
});

test("search ignores case, accents and word order, and also matches the category", () => {
  const place = { title: "Fleeca Field", description: "Stadium in Vice City.", category: "landmark" as const };
  assert.equal(matchesSearch(place, "fleeca"), true);
  assert.equal(matchesSearch(place, "CITY stadium"), true);
  assert.equal(matchesSearch(place, "landmarks"), true);
  assert.equal(matchesSearch(place, "Fléeca"), true);
  assert.equal(matchesSearch(place, "airport"), false);
  assert.equal(matchesSearch(place, "   "), true);
});

test("pins and places are checked before saving", () => {
  assert.equal(pinInputSchema.safeParse({ title: "  Stash   spot ", note: "", x: 0.5, y: 0.5 }).data?.title, "Stash spot");
  assert.equal(pinInputSchema.safeParse({ title: "   ", note: "", x: 0.5, y: 0.5 }).success, false);
  assert.equal(pinInputSchema.safeParse({ title: "x", note: "", x: 1.5, y: 0.5 }).success, false);
  assert.equal(pinInputSchema.safeParse({ title: "x".repeat(61), note: "", x: 0.5, y: 0.5 }).success, false);
  assert.equal(locationInputSchema.safeParse({ category: "atm", title: "ATM", description: "", x: 0.1, y: 0.9 }).success, true);
  assert.equal(locationInputSchema.safeParse({ category: "ufo", title: "ATM", description: "", x: 0.1, y: 0.9 }).success, false);
  assert.equal(locationInputSchema.safeParse({ id: "not-a-uuid", category: "atm", title: "ATM", description: "", x: 0.1, y: 0.9 }).success, false);
  // Suggestions: same checks as places, and no id can be passed in.
  assert.equal(suggestionInputSchema.safeParse({ category: "gas", title: "Xero gas", description: "", x: 0.4, y: 0.6 }).success, true);
  assert.equal("id" in (suggestionInputSchema.safeParse({ id: "x", category: "gas", title: "Xero", description: "", x: 0.4, y: 0.6 }).data ?? {}), false);
  assert.equal(suggestionInputSchema.safeParse({ category: "gas", title: "", description: "", x: 0.4, y: 0.6 }).success, false);
});
