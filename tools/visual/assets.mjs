// Downloads the reference site's images and fonts into public/site and writes
// asset-map.json (original URL -> local path). node assets.mjs <refDir>
import fs from "node:fs"; import path from "node:path";
const ref = process.argv[2], pub = path.resolve(import.meta.dirname, "../../public/site");
const text = ["pages", "css"].flatMap((d) => fs.readdirSync(`${ref}/${d}`).map((f) => fs.readFileSync(`${ref}/${d}/${f}`, "utf8"))).join("\n");
const urls = new Set([...text.matchAll(/https:\/\/www\.3rmanagement\.in\/wp-content\/uploads\/[^"'()\\,<>\s]+?\.(?:png|jpe?g|webp|svg|gif|avif|woff2)/g)].map((m) => m[0]));
// Only the Latin subsets: the site has no Cyrillic, Greek or Vietnamese text.
const faces = [...text.matchAll(/\/\* ([\w-]+) \*\/\s*@font-face\s*\{[^}]+url\(([^)]+)\)/g)];
const drop = new Set(faces.filter((m) => !/^(latin|math|symbols)/.test(m[1])).map((m) => m[2]));
faces.filter((m) => /^(latin|math|symbols)/.test(m[1])).forEach((m) => drop.delete(m[2]));
const map = {}, jobs = [...urls].filter((u) => !drop.has(u)); let bytes = 0; const failed = [];
await Promise.all(Array.from({ length: 3 }, async () => {
  for (let u; (u = jobs.shift()); ) {
    const font = u.endsWith(".woff2");
    const name = decodeURIComponent(path.basename(u)).normalize("NFKD").replace(/[^\w.-]+/g, "-").replace(/-+/g, "-");
    const rel = font ? `fonts/${name}` : `${u.match(/uploads\/(\d{4})\/(\d{2})\//)?.slice(1).join("-") ?? "img"}/${name}`;
    const file = path.join(pub, rel);
    if (!fs.existsSync(file)) {
      const r = await fetch(u, { signal: AbortSignal.timeout(15000) }).catch((e) => ({ ok: false, status: e.message })); if (!r.ok) { failed.push(`${r.status} ${u}`); continue; }
      const b = Buffer.from(await r.arrayBuffer()); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, b);
    }
    bytes += fs.statSync(file).size; map[u] = `/site/${rel}`;
  }
}));
fs.writeFileSync(`${ref}/asset-map.json`, JSON.stringify(map, null, 1));
const values = Object.values(map);
console.log(`${values.length} files, ${(bytes / 1e6).toFixed(1)} MB, name clashes: ${values.length - new Set(values).size}`); console.log(failed.join("\n") || "no failures");
