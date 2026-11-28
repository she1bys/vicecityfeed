import test from "node:test";
import assert from "node:assert/strict";
import { isStoredImage } from "../lib/stored-image";
import { PUBLIC_SUPABASE_URL } from "../lib/supabase-public";

test("only images in our own Supabase Storage go through next/image", () => {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim() || PUBLIC_SUPABASE_URL;
  assert.equal(isStoredImage(`${base}/storage/v1/object/public/covers/a.jpg`), true);
  // Private buckets, other paths and other sites are left alone.
  assert.equal(isStoredImage(`${base}/storage/v1/object/sign/covers/a.jpg?token=x`), false);
  assert.equal(isStoredImage(`${base}/rest/v1/articles`), false);
  assert.equal(isStoredImage("https://www.techpowerup.com/img/x.jpg"), false);
  assert.equal(isStoredImage("/images/logo-400.png"), false);
  assert.equal(isStoredImage(""), false);
  assert.equal(isStoredImage(undefined), false);
});
