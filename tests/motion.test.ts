import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

/**
 * Motion standards (see the Motion block in app/globals.css): animate only
 * opacity and transform, never layout (width, height, margin, padding,
 * position) or expensive paint (box-shadow, filter, background-position).
 */
const css = readFileSync("app/globals.css", "utf8");

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sources(path);
    return /\.tsx?$/.test(name) ? [path] : [];
  });
}

const LAYOUT = /\b(width|height|max-height|min-height|margin[a-z-]*|padding[a-z-]*|top|left|right|bottom|inset|box-shadow|filter|backdrop-filter|background-position|font-size|letter-spacing)\s*:/;

test("keyframes animate only opacity and transform", () => {
  for (const match of css.matchAll(/@keyframes\s+([\w-]+)\s*\{([\s\S]*?)\n\}/g)) {
    const [, name, body] = match;
    const offending = body.match(LAYOUT);
    assert.equal(offending, null, `@keyframes ${name} animates ${offending?.[1]}`);
  }
});

test("CSS transitions never animate layout properties or 'all'", () => {
  for (const match of css.matchAll(/transition(?:-property)?\s*:([^;]+);/g)) {
    const value = match[1];
    assert.doesNotMatch(value, /\ball\b/, `transition: ${value.trim()}`);
    assert.doesNotMatch(value, /\b(width|height|max-height|margin|padding|top|left|right|bottom|font-size)\b/, `transition: ${value.trim()}`);
  }
});

test("components use no transition-all or layout transitions", () => {
  for (const file of [...sources("components"), ...sources("app")]) {
    const text = readFileSync(file, "utf8");
    assert.doesNotMatch(text, /\btransition-all\b/, `${file} uses transition-all`);
    assert.doesNotMatch(text, /cubic-bezier\(/, `${file} has a one-off easing curve; use var(--ease-*)`);
    assert.doesNotMatch(
      text,
      /transition-\[[^\]]*\b(width|height|margin|padding|top|left|max-height)\b[^\]]*\]/,
      `${file} transitions a layout property`,
    );
  }
});

test("timings come from the shared motion tokens", () => {
  for (const token of ["--ease-standard", "--ease-out", "--ease-in", "--ease-spring", "--dur-fast", "--dur", "--dur-slow"]) {
    assert.match(css, new RegExp(`${token}:`), `missing ${token}`);
  }
  // Every easing curve is a token: cubic-bezier() appears only in "--ease-*: ..." lines.
  for (const line of css.split("\n")) {
    if (line.includes("cubic-bezier(")) assert.match(line, /^\s*--ease-[\w-]+:/, `one-off easing: ${line.trim()}`);
  }
});
