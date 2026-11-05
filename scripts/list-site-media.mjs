// Lists the site's own photos and videos (under public/, except uploads/) for
// the editor's media library, so editors can pick an existing image instead of
// typing a path. Uploaded files come from the Media collection instead.
//
//   node scripts/list-site-media.mjs
//
// Re-run after adding or removing files in public/; a unit test fails if the
// list is out of date.
import { existsSync, readdirSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../public");
const SKIP = new Set(["uploads"]);
const IMAGE = /\.(jpe?g|png|webp|avif)$/i;
const VIDEO = /\.(mp4|webm)$/i;

export function listSiteMedia() {
  const out = [];
  const walk = (dir) => {
    for (const name of readdirSync(dir).sort()) {
      const full = path.join(dir, name);
      if (statSync(full).isDirectory()) {
        if (!(dir === ROOT && SKIP.has(name))) walk(full);
      } else if (IMAGE.test(name) || VIDEO.test(name)) {
        out.push({ url: "/" + path.relative(ROOT, full).split(path.sep).join("/"), type: VIDEO.test(name) ? "video" : "image" });
      }
    }
  };
  if (existsSync(ROOT)) walk(ROOT);
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const list = listSiteMedia();
  writeFileSync(path.resolve(import.meta.dirname, "../src/editor/site-media.json"), JSON.stringify(list, null, 1) + "\n");
  console.log(`wrote ${list.length} entries (${list.filter((m) => m.type === "video").length} videos)`);
}
