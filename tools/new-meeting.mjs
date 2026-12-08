/* 每日采集：给一个官方页面链接，生成一条待补录的会议草案
   用法：
     node tools/new-meeting.mjs --url <官方链接> [--category party|gov] [--level national|fujian]
                               [--id slug] [--title "会议全称"] [--date 2025-10-23]
     node tools/new-meeting.mjs --list       查看所有条目状态
   生成的草案在 data/meetings/draft-<id>.json，原文在 data/fulltext/<id>.txt
*/
import fs from "node:fs/promises";
import path from "node:path";
import { DATA, readJSON, listFiles, fetchPage, extractArticle, todayISO } from "./lib.mjs";

const args = process.argv.slice(2);
const get = (k, d = "") => { const i = args.indexOf("--" + k); return i >= 0 ? (args[i + 1] || d) : d; };
const has = (k) => args.includes("--" + k);

const slug = (s) => String(s).toLowerCase()
  .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60);

async function listAll() {
  const rows = [];
  for (const f of await listFiles(path.join(DATA, "meetings"), ".json")) {
    const raw = await readJSON(f, null); if (!raw) continue;
    const arr = Array.isArray(raw) ? raw : (raw.meetings || [raw]);
    arr.forEach(m => rows.push({ id: m.id, date: m.startDate, title: m.title, cat: m.category, text: m.fullTextUrl ? "有链接" : "无链接" }));
  }
  for (const n of ["party", "gov", "fujian"]) {
    const raw = await readJSON(path.join(DATA, "research", `${n}.json`), null);
    (raw?.meetings || []).forEach(m => rows.push({ id: m.id, date: m.startDate, title: m.title, cat: m.category, text: "research/" + n }));
  }
  rows.sort((a, b) => (a.date < b.date ? 1 : -1));
  console.log(`共 ${rows.length} 条：\n`);
  rows.forEach(r => console.log(`${r.date}  ${r.cat === "party" ? "党" : "政"}  ${r.id.padEnd(34)} ${r.title}`));
}

async function main() {
  if (has("list")) return listAll();

  const url = get("url");
  if (!url) { console.log("缺少 --url。示例：\n  node tools/new-meeting.mjs --url https://www.gov.cn/yaowen/... --category party --level national"); return; }

  const page = await fetchPage(url);
  if (!page.ok) { console.error(`抓取失败：HTTP ${page.status} ${page.error || ""}`); process.exitCode = 1; return; }
  const art = extractArticle(page.html);
  if (art.text.length < 200) { console.error(`正文抽取失败（${art.text.length} 字），请手工复制原文到 data/fulltext/`); }

  const title = get("title") || art.title.replace(/[_\-—|].*$/, "").trim();
  const date = get("date") || art.date || todayISO();
  const category = get("category", /全会|中央委员会|纪委|政治局|党委|省委|党组/.test(title) ? "party" : "gov");
  const level = get("level", /福建|省委|省政府|省人大|省政协/.test(title) ? "fujian" : "national");
  const id = get("id") || slug(`${level === "fujian" ? "fj-" : ""}${category}-${date}-${title.slice(0, 18)}`) || `draft-${Date.now()}`;

  const meeting = {
    id,
    category,
    level,
    title,
    shortTitle: get("short") || title.replace(/^中国共产党|^中华人民共和国|^第.+?次/,'').slice(0, 18),
    organ: get("organ", ""),
    startDate: date,
    endDate: get("end", date),
    location: get("loc", level === "fujian" ? "福州" : "北京"),
    docType: get("docType", "会议通稿"),
    tags: [],
    summary: "【待补写】用 120-200 字客观概括本次会议做了什么（只陈述事实，不含评论）。",
    keyPoints: [],
    fullTextUrl: url,
    fullTextStatus: "verbatim",
    sources: [{
      title: art.title || title,
      publisher: get("publisher", new URL(url).hostname.replace(/^www\./, "")),
      url: page.url,
      publishedAt: date,
      type: "official"
    }],
    notes: `草案由 new-meeting.mjs 于 ${todayISO()} 自动生成，需人工补写 summary / keyPoints / audiences。`
  };

  const dir = path.join(DATA, "meetings");
  await fs.mkdir(dir, { recursive: true });
  const file = path.join(dir, `draft-${id}.json`);
  await fs.writeFile(file, JSON.stringify(meeting, null, 2) + "\n", "utf8");

  if (art.text.length >= 200) {
    await fs.mkdir(path.join(DATA, "fulltext"), { recursive: true });
    await fs.writeFile(path.join(DATA, "fulltext", `${id}.txt`), `# ${art.title || title}\n\n${art.paragraphs.join("\n\n")}\n`, "utf8");
  }

  console.log(`✓ 已生成草案：${path.relative(process.cwd(), file)}`);
  console.log(`  原文：data/fulltext/${id}.txt（${art.text.length} 字）`);
  console.log(`  会议：${date} ${title}`);
  console.log(`\n接下来：`);
  console.log(`  1) 补写 summary、keyPoints、audiences（data/audiences.json 中加 "${id}" 键）`);
  console.log(`  2) 在 data/research/analyses.json 里补充博主拆解，meetingHint 写会议名称`);
  console.log(`  3) node tools/check-links.mjs && node tools/build.mjs`);
}

main().catch(e => { console.error(e); process.exitCode = 1; });
