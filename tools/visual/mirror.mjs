// Read-through local copy of the reference site, so comparisons never hammer it.
//   node mirror.mjs <cacheDir> [port]
// Each URL is fetched from the live site once (two at a time, with retries).
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import crypto from "node:crypto";
const [cache, port = "3056"] = process.argv.slice(2), ORIGIN = "https://www.3rmanagement.in", LOCAL = `http://localhost:${port}`;
fs.mkdirSync(cache, { recursive: true });
let active = 0; const queue = [], inflight = new Map();
const slot = async () => { if (active >= 2) await new Promise((r) => queue.push(r)); active++; };
const free = () => { active--; queue.shift()?.(); };
async function load(url) {
  const key = path.join(cache, crypto.createHash("sha1").update(url).digest("hex"));
  if (fs.existsSync(key + ".json")) return { ...JSON.parse(fs.readFileSync(key + ".json", "utf8")), body: fs.readFileSync(key) };
  await slot();
  try {
    let last;
    for (let i = 0; i < 4; i++) {
      try {
        const r = await fetch(ORIGIN + url, { signal: AbortSignal.timeout(20000) });
        if (r.status >= 500) throw new Error(`status ${r.status}`);
        const meta = { status: r.status, type: r.headers.get("content-type") ?? "application/octet-stream" }, body = Buffer.from(await r.arrayBuffer());
        fs.writeFileSync(key, body); fs.writeFileSync(key + ".json", JSON.stringify(meta)); return { ...meta, body };
      } catch (e) { last = e; await new Promise((r) => setTimeout(r, 1500 * (i + 1))); }
    }
    throw last;
  } finally { free(); }
}
http.createServer(async (q, s) => {
  if (q.method !== "GET") { s.writeHead(405).end(); return; }
  try {
    if (!inflight.has(q.url)) inflight.set(q.url, load(q.url).finally(() => inflight.delete(q.url)));
    const { status, type, body } = await inflight.get(q.url);
    const text = /html|css|javascript|json/.test(type);
    s.writeHead(status, { "content-type": type });
    s.end(text ? body.toString("utf8").replaceAll(ORIGIN, LOCAL).replaceAll(ORIGIN.replaceAll("/", "\\/"), LOCAL.replaceAll("/", "\\/")) : body);
  } catch (e) { console.error("FAILED", q.url, e.message); s.writeHead(504).end(); }
}).listen(+port, () => console.log("mirror ready", LOCAL));
