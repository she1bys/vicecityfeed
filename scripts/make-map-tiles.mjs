// Cuts Rockstar's official Leonida map into tiles for the Map page.
//
// Source: "Leonida Map & Cover Art Poster" > Leonida_Map_Poster_Printable.jpg
// from https://www.rockstargames.com/VI/media (Artwork & Wallpapers).
//
//   node scripts/make-map-tiles.mjs path/to/Leonida_Map_Poster_Printable.jpg
//
// Writes public/map/tiles/{z}/{x}/{y}.webp (512px tiles, zoom 0-5; zoom 5 is
// the poster at full size), public/map/leonida-share.jpg and leonida-preview.webp. Coordinates in
// lib/map-places.ts are fractions of the cropped map, so they survive a re-run.
import { mkdir, rm } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";

const source = process.argv[2];
if (!source) {
  console.error("Usage: node scripts/make-map-tiles.mjs <Leonida_Map_Poster_Printable.jpg>");
  process.exit(1);
}

// The map inside the poster's frame (the white margin and grid letters are cut off).
const CROP = { left: 198, top: 197, width: 5378, height: 7504 };
// Big tiles: fewer requests when the map opens (and fewer files: about 230).
const TILE = 512;
const MAX_ZOOM = 5; // Zoom 5 is the poster at full size (one map pixel per screen pixel).

const out = path.join(process.cwd(), "public", "map");
const tilesDir = path.join(out, "tiles");
await rm(tilesDir, { recursive: true, force: true });

sharp.cache(false);
const map = await sharp(source, { limitInputPixels: false }).extract(CROP).toBuffer();

let count = 0;
for (let z = 0; z <= MAX_ZOOM; z += 1) {
  const scale = 2 ** (z - MAX_ZOOM);
  const width = Math.max(1, Math.round(CROP.width * scale));
  const height = Math.max(1, Math.round(CROP.height * scale));
  // Smaller levels get a light sharpen, so text and roads stay crisp after shrinking.
  let resized = sharp(map, { limitInputPixels: false }).resize(width, height, { kernel: "lanczos3" });
  if (z < MAX_ZOOM) resized = resized.sharpen({ sigma: 0.6 });
  const level = await resized.raw().toBuffer({ resolveWithObject: true });
  const columns = Math.ceil(width / TILE);
  const rows = Math.ceil(height / TILE);
  for (let x = 0; x < columns; x += 1) {
    await mkdir(path.join(tilesDir, String(z), String(x)), { recursive: true });
    for (let y = 0; y < rows; y += 1) {
      const left = x * TILE;
      const top = y * TILE;
      const w = Math.min(TILE, width - left);
      const h = Math.min(TILE, height - top);
      // Edge tiles are padded with transparency so every tile is the same size.
      await sharp(level.data, { raw: level.info })
        .extract({ left, top, width: w, height: h })
        .ensureAlpha()
        .extend({ right: TILE - w, bottom: TILE - h, background: { r: 0, g: 0, b: 0, alpha: 0 } })
        // High quality and full colour detail: the map is mostly small text and thin lines.
        .webp({ quality: 88, smartSubsample: true, effort: 6 })
        .toFile(path.join(tilesDir, String(z), String(x), `${y}.webp`));
      count += 1;
    }
  }
  console.log(`zoom ${z}: ${columns} x ${rows}`);
}

// Share picture (link previews): Vice City and the Keys.
await sharp(map, { limitInputPixels: false })
  .extract({ left: 1500, top: 3500, width: 3800, height: 2000 })
  .resize(1200, 630, { fit: "cover" })
  .jpeg({ quality: 82, mozjpeg: true })
  .toFile(path.join(out, "leonida-share.jpg"));

// Quick preview shown while the map loads (the whole state, small).
await sharp(map, { limitInputPixels: false }).resize({ width: 400 }).webp({ quality: 55, effort: 6 }).toFile(path.join(out, "leonida-preview.webp"));

console.log(`${count} tiles written to public/map/tiles`);
