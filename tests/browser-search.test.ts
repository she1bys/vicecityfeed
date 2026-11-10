import test from "node:test";
import assert from "node:assert/strict";
import { cleanSearch, googleSearchUrl, gtaSearch, SEARCH_MAX_LENGTH } from "../lib/browser-search";

test("searches are kept about GTA 6", () => {
  assert.equal(gtaSearch("release date"), "release date GTA 6");
  assert.equal(gtaSearch("  trailer   3 "), "trailer 3 GTA 6");
  assert.equal(gtaSearch("Lucia"), "Lucia GTA 6");
});

test("a search that already names the game is left as typed", () => {
  assert.equal(gtaSearch("GTA 6 map"), "GTA 6 map");
  assert.equal(gtaSearch("gta vi pc"), "gta vi pc");
  assert.equal(gtaSearch("Grand Theft Auto VI trailer"), "Grand Theft Auto VI trailer");
  // "gta" inside another word does not count.
  assert.equal(gtaSearch("regatta"), "regatta GTA 6");
});

test("empty searches stay empty, long ones are cut", () => {
  assert.equal(gtaSearch("   "), "");
  assert.equal(cleanSearch("a".repeat(500)).length, SEARCH_MAX_LENGTH);
});

test("the Google link carries the GTA 6 search, safely encoded", () => {
  assert.equal(googleSearchUrl("jason & lucia"), "https://www.google.com/search?q=jason%20%26%20lucia%20GTA%206");
});
