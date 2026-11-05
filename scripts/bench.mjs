// Benchmarks the running server.
// Usage: node scripts/bench.mjs [baseUrl] [email] [password]

const BASE = process.argv[2] ?? "http://localhost:3000";
const EMAIL = process.argv[3] ?? process.env.BENCH_EMAIL ?? "you@example.com";
const PASSWORD = process.argv[4] ?? process.env.BENCH_PASSWORD ?? "";

const RUNS = 12;
const WARMUP = 3;

const stats = (xs) => {
  const s = [...xs].sort((a, b) => a - b);
  const at = (p) => s[Math.min(s.length - 1, Math.floor((p / 100) * s.length))];
  return { min: s[0], p50: at(50), p95: at(95), max: s[s.length - 1] };
};

async function time(fn) {
  const t = performance.now();
  const res = await fn();
  return { ms: performance.now() - t, res };
}

async function measure(label, fn) {
  for (let i = 0; i < WARMUP; i++) await fn();
  const times = [];
  let bytes = 0;
  let status = 0;
  for (let i = 0; i < RUNS; i++) {
    const { ms, res } = await time(fn);
    times.push(ms);
    bytes = res.bytes ?? bytes;
    status = res.status ?? status;
  }
  const s = stats(times);
  console.log(
    `${label.padEnd(34)} ${String(status).padEnd(4)} ` +
      `p50 ${s.p50.toFixed(0).padStart(5)}ms   p95 ${s.p95.toFixed(0).padStart(5)}ms   ` +
      `min ${s.min.toFixed(0).padStart(5)}ms` +
      (bytes ? `   ${(bytes / 1024).toFixed(0)}KB` : ""),
  );
  return { label, ...s, bytes, status };
}

const get = (path, headers = {}) => async () => {
  const res = await fetch(`${BASE}${path}`, { headers });
  const text = await res.text();
  return { status: res.status, bytes: text.length, text };
};

async function main() {
  console.log(`\nBenchmarking ${BASE}  (${RUNS} runs after ${WARMUP} warmups)\n`);

  const token = await fetch(`${BASE}/api/users/login`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email: EMAIL, password: PASSWORD }),
  })
    .then((r) => r.json())
    .then((d) => d.token)
    .catch(() => null);
  const auth = token ? { Authorization: `JWT ${token}` } : {};

  console.log("── Public site (server-rendered from Payload) ──");
  await measure("GET /            (home page)", get("/"));

  console.log("\n── API ──");
  await measure("GET /api/blocks  (manifest)", get("/api/blocks"));
  await measure("GET /api/pages   (list)", get("/api/pages?depth=0", auth));
  await measure("GET /api/globals/site-settings", get("/api/globals/site-settings", auth));

  console.log("\n── Admin ──");
  await measure("GET /admin (login)", get("/admin"));

  console.log("\n── Agent write round-trip ──");
  const tree = {
    type: "Section",
    props: { style: { pt: 64, pb: 64, maxWidth: 1100 } },
    children: [
      { type: "Heading", props: { text: "Benchmark page", level: 1, size: 48 } },
      { type: "Text", props: { html: "<p>Written by the benchmark.</p>" } },
    ],
  };
  const writes = [];
  for (let i = 0; i < 5; i++) {
    const slug = `bench-${Date.now()}-${i}`;
    const { ms } = await time(async () => {
      const r = await fetch(`${BASE}/api/pages`, {
        method: "POST",
        headers: { "content-type": "application/json", ...auth },
        body: JSON.stringify({ title: `Bench ${i}`, slug, layout: tree }),
      });
      await r.json();
      return { status: r.status };
    });
    writes.push(ms);
  }
  const w = stats(writes);
  console.log(
    `${"POST /api/pages (compile+write)".padEnd(34)} 201  ` +
      `p50 ${w.p50.toFixed(0).padStart(5)}ms   p95 ${w.p95.toFixed(0).padStart(5)}ms   min ${w.min.toFixed(0).padStart(5)}ms`,
  );

  console.log("\n── Payload weight on the public page ──");
  const home = await get("/")();
  const leaked = /craftjs|tiptap|prosemirror|@payloadcms/i.test(home.text);
  const scripts = (home.text.match(/<script[^>]*src=/g) || []).length;
  console.log(`  HTML size            ${(home.bytes / 1024).toFixed(0)}KB`);
  console.log(`  <script src> tags    ${scripts}`);
  console.log(`  editor/CMS JS leaked ${leaked ? "YES  ← problem" : "no"}`);
  console.log("");
}

main().catch((e) => {
  console.error("bench failed:", e.message);
  process.exit(1);
});
