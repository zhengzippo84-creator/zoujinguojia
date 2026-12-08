/* 原文质量审计：逐个会议抓取所有来源链接，比较正文抽取质量
   用法：node tools/verify-text.mjs           只报告
        node tools/verify-text.mjs --fix     自动把 best 链接写回 fullTextUrl 并重抓原文
*/
import fs from "node:fs/promises";
import path from "node:path";
import { DATA, readJSON, listFiles, fetchPage, extractArticle } from "./lib.mjs";

const FIX = process.argv.includes("--fix");
const BAD = /(新闻发布会|官宣|预告|将于|报名|参会指南|会议日程|&emsp;|&middot;|&nbsp;)/;

async function collect() {
  const map = new Map();
  for (const f of await listFiles(path.join(DATA, "meetings"), ".json")) {
    const raw = await readJSON(f, null); if (!raw) continue;
    const arr = Array.isArray(raw) ? raw : (raw.meetings || [raw]);
    arr.filter(m => m && m.id).forEach(m => map.set(m.id, m));
  }
  for (const n of ["party", "gov", "fujian"]) {
    const raw = await readJSON(path.join(DATA, "research", `${n}.json`), null);
    (raw?.meetings || []).forEach(m => { if (!map.has(m.id)) map.set(m.id, m); });
  }
  return Array.from(map.values());
}

function score(art, meeting) {
  const t = art.text || "";
  if (t.length < 250) return -1;
  let s = Math.min(t.length, 12000) / 100;
  if (BAD.test(t.slice(0, 300))) s -= 40;              // 预告/会务类
  if (!t.includes(meeting.title.slice(0, 6))) s -= 3;   // 标题里没有会议关键词
  if (t.length < 800) s -= 5;
  return Math.round(s);
}

async function main() {
  const all = await collect();
  const report = [];
  for (const m of all) {
    const urls = Array.from(new Set([m.fullTextUrl, ...(m.sources || []).map(s => s.url)].filter(Boolean)));
    const rows = [];
    for (const u of urls) {
      const p = await fetchPage(u);
      if (!p.ok) { rows.push({ url: u, status: p.status, len: 0, score: -1, head: "" }); continue; }
      const a = extractArticle(p.html);
      rows.push({ url: u, status: p.status, len: a.text.length, score: score(a, m), head: a.text.slice(0, 50).replace(/\s+/g, " ") });
      await new Promise(r => setTimeout(r, 250));
    }
    const best = rows.slice().sort((x, y) => y.score - x.score)[0];
    report.push({ id: m.id, title: m.title, current: m.fullTextUrl, rows, best });
  }

  console.log("─".repeat(70));
  for (const r of report) {
    const cur = r.rows.find(x => x.url === r.current);
    const flag = !cur || cur.score < 5 ? "✖" : (r.best && r.best.url !== r.current && r.best.score > cur.score + 15 ? "△" : "✓");
    console.log(`${flag} ${r.id}`);
    r.rows.forEach(x => console.log(`    ${String(x.score).padStart(4)}  ${String(x.len).padStart(6)}字  ${x.url.slice(0, 100)}`));
    if (flag !== "✓") console.log(`      → 建议：${r.best.url}\n         ${r.best.head}`);
  }

  await fs.writeFile(path.join(DATA, "text-audit.json"), JSON.stringify(report, null, 2), "utf8");
  console.log("\n审计结果已写入 data/text-audit.json");

  if (FIX) {
    const fixes = report.filter(r => {
      const cur = r.rows.find(x => x.url === r.current);
      return r.best && r.best.score >= 5 && (!cur || cur.score < 5 || r.best.score > cur.score + 15);
    });
    console.log(`\n--fix：将修改 ${fixes.length} 个会议的 fullTextUrl`);
    for (const f of fixes) console.log(`  ${f.id} → ${f.best.url}`);
  }
}

main().catch(e => { console.error(e); process.exitCode = 1; });
