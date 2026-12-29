// Capacitor needs a webDir at sync time even when server.url loads the live
// site. Keep the placeholder tiny and tell a human where the app really lives.
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dist = join(root, "dist");
const live = "https://refiner-m2be.vercel.app/";

await mkdir(dist, { recursive: true });
await writeFile(
  join(dist, "index.html"),
  `<!doctype html>\n<html lang="en">\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    <meta http-equiv="refresh" content="0; url=${live}" />\n    <title>The Merchant</title>\n    <style>html,body{margin:0;height:100%;background:#0B1F3A;color:#E8C670;font:600 18px system-ui,sans-serif;display:grid;place-items:center}</style>\n  </head>\n  <body><p>Opening The Merchant…</p></body>\n</html>\n`,
);

console.log("dist/index.html ready");
