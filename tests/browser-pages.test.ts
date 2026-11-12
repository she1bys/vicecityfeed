import test from "node:test";
import assert from "node:assert/strict";
import { frameVerdict, isPrivateAddress, pageHost, publicPageUrl, resultPageUrl, typedWebAddress, youtubeEmbedUrl } from "../lib/browser-pages";

test("YouTube video links become the embedded player; other links do not", () => {
  const player = "https://www.youtube-nocookie.com/embed/J9JAQTgVmFE?autoplay=1&rel=0";
  assert.equal(youtubeEmbedUrl("https://www.youtube.com/watch?v=J9JAQTgVmFE"), player);
  assert.equal(youtubeEmbedUrl("https://m.youtube.com/watch?v=J9JAQTgVmFE&t=30s"), player);
  assert.equal(youtubeEmbedUrl("https://youtu.be/J9JAQTgVmFE?si=abc"), player);
  assert.equal(youtubeEmbedUrl("https://www.youtube.com/shorts/J9JAQTgVmFE"), player);
  assert.equal(youtubeEmbedUrl("https://www.youtube.com/@RockstarGames"), null);
  assert.equal(youtubeEmbedUrl("https://www.youtube.com/watch?v=short"), null);
  assert.equal(youtubeEmbedUrl("https://evil.example/watch?v=J9JAQTgVmFE"), null);
  assert.equal(youtubeEmbedUrl('https://www.youtube.com/watch?v=abc"onload="x'), null);
});

test("a web address typed in the bar is told apart from a search", () => {
  assert.equal(typedWebAddress("rockstargames.com")?.href, "https://rockstargames.com/");
  assert.equal(typedWebAddress("  www.ign.com/games/grand-theft-auto-vi  ")?.href, "https://www.ign.com/games/grand-theft-auto-vi");
  assert.equal(typedWebAddress("https://en.wikipedia.org/wiki/Grand_Theft_Auto_VI")?.hostname, "en.wikipedia.org");
  assert.equal(typedWebAddress("HTTP://Example.com")?.href, "http://example.com/");
  assert.equal(typedWebAddress("youtube.com/watch?v=J9JAQTgVmFE")?.searchParams.get("v"), "J9JAQTgVmFE");
  // Searches: words, version numbers, things without a real ending.
  for (const search of ["release date", "trailer 3", "gta6", "v1.0", "1.5", "jason & lucia", "rockstar games.com", "localhost", "javascript:alert(1)", "data:text/html,hi", "https://", "user:pass@evil.com", ""]) {
    assert.equal(typedWebAddress(search), null, search);
  }
});

test("only web links that are not Google's own open in the window", () => {
  assert.equal(resultPageUrl("https://www.rockstargames.com/VI")?.hostname, "www.rockstargames.com");
  assert.equal(resultPageUrl("javascript:alert(1)"), null);
  assert.equal(resultPageUrl("data:text/html,hi"), null);
  assert.equal(resultPageUrl("https://www.google.com/search?q=gta"), null);
  assert.equal(resultPageUrl("not a link"), null);
  assert.equal(pageHost("https://www.rockstargames.com/VI"), "rockstargames.com");
});

test("a site's headers decide whether it can be shown in a frame", () => {
  const verdict = (xFrameOptions: string | null, contentSecurityPolicy: string | null = null) =>
    frameVerdict({ xFrameOptions, contentSecurityPolicy });
  assert.equal(verdict(null), "yes");
  assert.equal(verdict("DENY"), "no");
  assert.equal(verdict("SAMEORIGIN"), "no");
  assert.equal(verdict("sameorigin, sameorigin"), "no");
  // Browsers ignore the retired ALLOW-FROM value.
  assert.equal(verdict("ALLOW-FROM https://example.com"), "yes");
  assert.equal(verdict(null, "default-src 'self'; frame-ancestors 'self'"), "no");
  assert.equal(verdict(null, "frame-ancestors 'none'"), "no");
  assert.equal(verdict(null, "frame-ancestors https://partner.example"), "no");
  assert.equal(verdict(null, "frame-ancestors *"), "yes");
  assert.equal(verdict(null, "upgrade-insecure-requests; frame-ancestors https:"), "yes");
  // frame-ancestors wins over X-Frame-Options; every policy must agree.
  assert.equal(verdict("DENY", "frame-ancestors *"), "yes");
  assert.equal(verdict(null, "frame-ancestors *, frame-ancestors 'self'"), "no");
  assert.equal(verdict(null, "default-src 'self'"), "yes");
});

test("the server only ever contacts public https sites", () => {
  assert.equal(publicPageUrl("https://www.ign.com/articles/gta-6")?.hostname, "www.ign.com");
  for (const bad of [
    "http://www.ign.com/",
    "https://localhost/",
    "https://intranet/",
    "https://127.0.0.1/",
    "https://10.0.0.5/",
    "https://[::1]/",
    "https://printer.local/",
    "https://db.internal/",
    "https://user:pass@example.com/",
    "https://example.com:8443/",
    "https://www.google.com/",
    "ftp://example.com/",
  ]) {
    assert.equal(publicPageUrl(bad), null, bad);
  }
});

test("private and special addresses are recognised", () => {
  for (const address of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "224.0.0.1", "::1", "::", "fc00::1", "fd12::1", "fe80::1", "ff02::1", "::ffff:10.0.0.1"]) {
    assert.equal(isPrivateAddress(address), true, address);
  }
  for (const address of ["8.8.8.8", "172.32.0.1", "104.18.0.1", "2606:4700::1111", "::ffff:8.8.8.8"]) {
    assert.equal(isPrivateAddress(address), false, address);
  }
});
