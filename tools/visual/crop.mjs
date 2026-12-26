// Stacks the same region of reference and local: node crop.mjs <refDir> <slug> <width> <x> <y> <w> <h> <out.png>
import fs from "node:fs"; import { PNG } from "pngjs";
const [ref, slug, width, x, y, w, h, out] = process.argv.slice(2).map((v, i) => (i > 1 && i < 7 ? +v : v));
const a = PNG.sync.read(fs.readFileSync(`${ref}/${slug}-${width}.png`)), b = PNG.sync.read(fs.readFileSync(new URL(`out/${slug}-${width}-local.png`, import.meta.url)));
const o = new PNG({ width: w, height: h * 2 + 6 }); o.data.fill(255); for (let i = h * w * 4; i < (h + 6) * w * 4; i += 4) o.data.set([255, 0, 255, 255], i);
const put = (p, dy) => PNG.bitblt(p, o, x, y, Math.min(w, p.width - x), Math.min(h, p.height - y), 0, dy);
put(a, 0); put(b, h + 6); fs.writeFileSync(out, PNG.sync.write(o));
