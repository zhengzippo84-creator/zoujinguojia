/* 链接核验：实际请求每个来源 / 拆解链接，写 data/linkcheck.json
   用法：node tools/check-links.mjs [--limit 200]
*/
import fs from "node:fs/promises";
import path from "node:path";
import { DATA, readJSON, listFiles, fetchPage, todayISO } from "./lib.mjs";

const LIMIT = (() => { const i = process.argv.indexOf("--limit"); return i > 0 ? +process.argv[i + 1] : 400; })();

async function urls() {
  const set = new Set();
  const push = (u) => { if (u && /^https?:\/\//.test(u)) set.add(u); };
  for (const f of await listFiles(path.join(DATA, "meetings"), ".json")) {
    const raw = await readJSON(f, null); if (!raw) continue;
    const arr = Array.isArray(raw) ? raw : (raw.meetings || [raw]);
    arr.forEach(m => {
      (m.sources || []).forEach(s => push(s.url));
      (m.analyses || []).forEach(a => push(a.url));
      push(m.fullTextUrl);
    });
  }
  for (const n of ["party", "gov", "fujian"]) {
    const raw = await readJSON(path.join(DATA, "research", `${n}.json`), null);
    (raw?.meetings || []).forEach(m => {
      (m.sources || []).forEach(s => push(s.url));
      push(m.fullTextUrl);
    });
  }
  const an = await readJSON(path.join(DATA, "research", "analyses.json"), null);
  (an?.analyses || []).forEach(a => push(a.url));
  for (const f of await listFiles(path.join(DATA, "research"), ".json")) {
    if (!/^analyses.*\.json$/.test(path.basename(f))) continue;
    const raw = await readJSON(f, null);
    (raw?.analyses || []).forEach(a => push(a.url));
  }
  return Array.from(set).slice(0, LIMIT);
}

async function pool(items, n, worker) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) {
      const idx = i++;
      out[idx] = await worker(items[idx], idx);
    }
  }));
  return out;
}

/* 失败的链接再试一次，避免偶发超时被误判为失效 */
async function checkOne(u) {
  let r = await fetchPage(u, { timeout: 20000 });
  if (!r.ok || r.status >= 400) {
    await new Promise((res) => setTimeout(res, 1200));
    const r2 = await fetchPage(u, { timeout: 25000 });
    if (r2.ok && r2.status < 400) r = r2;
  }
  return r;
}

async function main() {
  const list = await urls();
  console.log(`核验 ${list.length} 个链接 …`);
  const results = {};
  let n = 0;
  await pool(list, 5, async (u) => {
    const r = await checkOne(u);
    results[u] = { ok: r.ok && r.status >= 200 && r.status < 400, status: r.status, checkedAt: todayISO(), error: r.error || "" };
    n++;
    const mark = results[u].ok ? "✓" : "✖";
    console.log(`${mark} [${String(n).padStart(3)}/${list.length}] ${r.status || "ERR"} ${u.slice(0, 96)}`);
    await new Promise(r2 => setTimeout(r2, 150));
  });
  await fs.mkdir(DATA, { recursive: true });
  await fs.writeFile(path.join(DATA, "linkcheck.json"),
    JSON.stringify({ checkedAt: todayISO(), total: list.length, ok: Object.values(results).filter(x => x.ok).length, results }, null, 2), "utf8");
  const ok = Object.values(results).filter(x => x.ok).length;
  console.log(`\n完成：${ok}/${list.length} 可访问 → data/linkcheck.json`);
}

main().catch(e => { console.error(e); process.exitCode = 1; });
