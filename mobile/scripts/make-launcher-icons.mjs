import { readdir, mkdir } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const assets = join(root, "assets");
const res = join(root, "android", "app", "src", "main", "res");

const LEGACY = { ldpi: 36, mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
const ADAPTIVE = { mdpi: 108, hdpi: 162, xhdpi: 216, xxhdpi: 324, xxxhdpi: 432 };

async function png(file, size) {
  return sharp(file).resize(size, size, { fit: "fill" }).png().toBuffer();
}

for (const [density, size] of Object.entries(LEGACY)) {
  const dir = join(res, `mipmap-${density}`);
  await mkdir(dir, { recursive: true });

  await sharp(await png(join(assets, "icon-only.png"), size)).toFile(join(dir, "ic_launcher.png"));

  const mask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`,
  );
  await sharp(await png(join(assets, "icon-only.png"), size))
    .composite([{ input: mask, blend: "dest-in" }])
    .png()
    .toFile(join(dir, "ic_launcher_round.png"));
}

for (const [density, size] of Object.entries(ADAPTIVE)) {
  const dir = join(res, `mipmap-${density}`);
  await mkdir(dir, { recursive: true });
  await sharp(await png(join(assets, "icon-foreground.png"), size)).toFile(
    join(dir, "ic_launcher_foreground.png"),
  );
}

for (const entry of await readdir(res)) {
  if (!entry.startsWith("mipmap-")) continue;
  const dir = join(res, entry);
  for (const name of ["ic_launcher_background.png"]) {
    try {
      await import("node:fs/promises").then(({ unlink }) => unlink(join(dir, name)));
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
    }
  }
}

console.log("launcher icons written");
