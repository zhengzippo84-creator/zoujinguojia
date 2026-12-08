/* 抓取官方原文：读取会议条目的 fullTextUrl，抽取正文写入 data/fulltext/<id>.txt
   用法：node tools/fetch-text.mjs            （只抓还没有原文的）
        node tools/fetch-text.mjs --force    （全部重抓）
        node tools/fetch-text.mjs --id xxx   （只抓某一场）
*/
import fs from "node:fs/promises";
import path from "node:path";
import { DATA, readJSON, listFiles, fetchPage, extractArticle } from "./lib.mjs";

const FORCE = process.argv.includes("--force");
const ONLY = (() => { const i = process.argv.indexOf("--id"); return i > 0 ? process.argv[i + 1] : null; })();

async function collect() {
  const out = [];
  for (const f of await listFiles(path.join(DATA, "meetings"), ".json")) {
    const raw = await readJSON(f, null); if (!raw) continue;
    const arr = Array.isArray(raw) ? raw : (raw.meetings || [raw]);
    out.push(...arr.filter(m => m && m.id));
  }
  for (const n of ["party", "gov", "fujian"]) {
    const raw = await readJSON(path.join(DATA, "research", `${n}.json`), null);
    if (raw) out.push(...(raw.meetings || []));
  }
  const seen = new Set();
  return out.filter(m => (seen.has(m.id) ? false : (seen.add(m.id), true)));
}

function looksLikeBody(t) {
  if (!t || t.length < 300) return false;
  const junk = /^(登录|注册|首页|网站地图|版权所有|联系我们)/;
  return !junk.test(t);
}

async function main() {
  const all = await collect();
  const targets = all.filter(m => m.fullTextUrl && (!ONLY || m.id === ONLY));
  console.log(`待处理 ${targets.length} 场会议`);

  let done = 0, skipped = 0, failed = 0;
  for (const m of targets) {
    const dest = path.join(DATA, "fulltext", `${m.id}.txt`);
    if (!FORCE && !ONLY) {
      try { const st = await fs.stat(dest); if (st.size > 400) { skipped++; continue; } } catch {}
    }
    process.stdout.write(`  → ${m.id} … `);
    const page = await fetchPage(m.fullTextUrl);
    if (!page.ok) { console.log(`失败 HTTP ${page.status} ${page.error || ""}`); failed++; continue; }
    const art = extractArticle(page.html);
    if (!looksLikeBody(art.text)) { console.log(`正文抽取失败（${art.text.length} 字）`); failed++; continue; }

    const head = `# ${art.title || m.title}\n`;
    const body = art.paragraphs.length ? art.paragraphs.join("\n\n") : art.text;
    await fs.writeFile(dest, head + "\n" + body + "\n", "utf8");
    console.log(`✓ ${body.length.toLocaleString()} 字`);
    done++;
    await new Promise(r => setTimeout(r, 400));
  }
  console.log(`\n完成：新抓 ${done}，跳过 ${skipped}，失败 ${failed}`);
}

main().catch(e => { console.error(e); process.exitCode = 1; });
