import test from "node:test";
import assert from "node:assert/strict";
import { hidesFooter, normalizePath, samePath, sectionHome, sectionName } from "../lib/sections";

test("the logo goes to the home of the current area", () => {
  assert.equal(sectionHome("/"), "/");
  assert.equal(sectionHome("/the-map/"), "/");
  assert.equal(sectionHome("/social"), "/social/");
  assert.equal(sectionHome("/social/post/abc/"), "/social/");
  assert.equal(sectionHome("/social/notifications/"), "/social/");
  assert.equal(sectionHome("/social/messages/x/"), "/social/");
  assert.equal(sectionHome("/album"), "/album/");
  assert.equal(sectionHome("/browser/"), "/browser/");
  assert.equal(sectionHome("/browsers"), "/");
  assert.equal(sectionName("/browser/"), "Browser");
  assert.equal(sectionName("/social/"), "Snapmatic");
  assert.equal(sectionHome("/map/"), "/map/");
  assert.equal(sectionHome("/socialite"), "/");
  assert.equal(sectionHome("/u/lucia/"), "/social/");
  assert.equal(sectionHome("/posts/gta-6-map/"), "/");
});

test("no footer on Social, Notifications, Messages or Album", () => {
  for (const path of ["/social/", "/social/search/", "/social/notifications/", "/social/messages/", "/album/", "/browser/", "/u/lucia/", "/posts/gta-6-map/"]) {
    assert.equal(hidesFooter(path), true, path);
  }
  for (const path of ["/", "/feed/", "/the-map/", "/user/", "/postscript/"]) {
    assert.equal(hidesFooter(path), false, path);
  }
  assert.equal(samePath("/social", "/social/"), true);
  assert.equal(samePath("/social/search", "/social/"), false);
});

test("the home page's internal name /index counts as /", () => {
  assert.equal(normalizePath("/index"), "/");
  assert.equal(normalizePath("/index/"), "/");
  assert.equal(normalizePath("/"), "/");
  assert.equal(normalizePath("/indexes/"), "/indexes/");
  assert.equal(normalizePath("/map/"), "/map/");
});
