/* 发现新会议：扫描官方栏目页 + Bing RSS，抓页面确认日期，去重后给出候选
   用法：node tools/discover.mjs                 只列出候选（写入 data/discovery.json）
        node tools/discover.mjs --import        把候选导入为待补录草案
        node tools/discover.mjs --import --limit 8
*/
import fs from "node:fs/promises";
import path from "node:path";
import { DATA, readJSON, listFiles, fetchPage, extractArticle, todayISO } from "./lib.mjs";

const IMPORT = process.argv.includes("--import");
const LIMIT = (() => { const i = process.argv.indexOf("--limit"); return i > 0 ? +process.argv[i + 1] : 12; })();
const MIN_DATE = "2025-01-01";

/* 会议类标题
   注意：官方栏目页的标题常写作“中共中央政治局召开会议 …”“省政府召开常务会议 …”，
   “召开”插在机构名和会议名之间，所以这里统一写成 “X(?:召开)?Y会议”，否则会漏掉一整类通稿。 */
const MEETING_TITLE = /(全会|政治局(?:召开)?会议|中央经济工作会议|中央农村工作会议|中央城市工作会议|中央纪委|国务院(?:召开)?常务会议|国务院(?:召开)?全体会议|国务院廉政工作会议|人民代表大会|政协.*会议|省委(?:召开)?常委会会议|省委全会|省政府(?:召开)?常务会议|省委经济工作会议|省委农村工作会议|数字中国建设峰会)/;
/* 不是会议通稿 */
const NOT_MEETING = /(解读|评论|社论|观察|综述|侧记|图解|问答|通知|名单|公示|招聘|招标|直播|专题|预告|将于|开幕在即|反响|发言摘编|专访|访谈|划定|聚焦|亮点|述评|理论学习中心组|学习会|座谈)/;
/* 允许的域名（官方 / 权威转载） */
const OK_HOST = /(gov\.cn|news\.cn|xinhuanet\.com|people\.com\.cn|12371\.cn|cctv\.com|fujian\.gov\.cn|fj\.gov\.cn|fjsen\.com|fjdaily\.com)$/;

const PAGES = [
  { name: "中国政府网·中央政治局会议", url: "https://www.gov.cn/toutiao/zyzzjhy/home.htm", category: "party", level: "national" },
  { name: "福建省政府·省政府会议", url: "https://www.fj.gov.cn/szf/szfhy/", category: "gov", level: "fujian" }
];

const QUERIES = [
  { q: "李强主持召开国务院常务会议 site:gov.cn", category: "gov", level: "national" },
  { q: "中央经济工作会议 site:gov.cn", category: "party", level: "national" },
  { q: "中央农村工作会议 site:gov.cn", category: "party", level: "national" },
  { q: "中共中央政治局召开会议 site:gov.cn", category: "party", level: "national" },
  { q: "福建省委常委会会议 site:fujian.gov.cn", category: "party", level: "fujian" },
  { q: "福建省委全会 site:fujian.gov.cn", category: "party", level: "fujian" },
  { q: "福建省人民代表大会 site:fujian.gov.cn", category: "gov", level: "fujian" }
];

const HEADERS = {
  "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
  "Accept": "text/html,application/xhtml+xml,application/rss+xml,application/xml,text/xml,*/*",
  "Accept-Language": "zh-CN,zh;q=0.9"
};

function clean(s) {
  return String(s || "").replace(/<[^>]+>/g, " ").replace(/&[a-z]+;/g, " ").replace(/\s+/g, " ").trim();
}

function bigrams(s) {
  const t = String(s || "").replace(/[^\u4e00-\u9fa5A-Za-z0-9]/g, "");
  const set = new Set();
  for (let i = 0; i < t.length - 1; i++) set.add(t.slice(i, i + 2));
  return set;
}
function sim(a, b) {
  const A = bigrams(a), B = bigrams(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  A.forEach((x) => { if (B.has(x)) inter++; });
  return inter / Math.min(A.size, B.size);
}
function dayDiff(a, b) {
  if (!a || !b) return 99;
  return Math.abs((Date.parse(a) - Date.parse(b)) / 86400000);
}

async function known() {
  const items = [];
  const urls = new Set();
  const push = (m) => {
    (m.sources || []).forEach((s) => s.url && urls.add(s.url.replace(/^http:/, "https:")));
    if (m.fullTextUrl) urls.add(m.fullTextUrl.replace(/^http:/, "https:"));
    items.push({ title: m.title, shortTitle: m.shortTitle, date: m.startDate, level: m.level, category: m.category });
  };
  for (const f of await listFiles(path.join(DATA, "meetings"), ".json")) {
    const raw = await readJSON(f, null); if (!raw) continue;
    (Array.isArray(raw) ? raw : (raw.meetings || [raw])).forEach(push);
  }
  for (const n of ["party", "gov", "fujian"]) {
    const raw = await readJSON(path.join(DATA, "research", `${n}.json`), null);
    (raw?.meetings || []).forEach(push);
  }
  return { items, urls };
}

async function fromPage(src, out) {
  const p = await fetchPage(src.url);
  if (!p.ok) { console.log(`  ✖ ${src.name} HTTP ${p.status}`); return; }
  let n = 0;
  for (const m of p.html.matchAll(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]{4,140}?)<\/a>/g)) {
    const href = m[1];
    const text = clean(m[2]);
    if (!/\.(?:htm|shtml)/.test(href)) continue;
    if (!MEETING_TITLE.test(text) || NOT_MEETING.test(text)) continue;
    let abs; try { abs = new URL(href, src.url).href; } catch { continue; }
    out.push({ title: text, url: abs, source: src.name, category: src.category, level: src.level });
    n++;
  }
  console.log(`  ✓ ${src.name}：${n} 条原始候选`);
}

async function fromBing(src, out) {
  const u = `https://cn.bing.com/search?q=${encodeURIComponent(src.q)}&format=rss&count=10`;
  const r = await fetch(u, { headers: HEADERS }).catch(() => null);
  if (!r || !r.ok) { console.log(`  ✖ ${src.q} HTTP ${r ? r.status : "ERR"}`); return; }
  const xml = await r.text();
  let n = 0;
  for (const m of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
    const b = m[1];
    const g = (tag) => (new RegExp(`<${tag}>([\\s\\S]*?)</${tag}>`).exec(b) || [])[1] || "";
    const title = clean(g("title").replace(/<!\[CDATA\[|\]\]>/g, ""));
    const link = g("link").trim();
    if (!link || !OK_HOST.test(new URL(link).hostname)) continue;
    if (!MEETING_TITLE.test(title) || NOT_MEETING.test(title)) continue;
    out.push({ title, url: link, source: "Bing：" + src.q, category: src.category, level: src.level });
    n++;
  }
  console.log(`  ✓ ${src.q}：${n} 条原始候选`);
}

async function main() {
  const kn = await known();
  const raw = [];
  console.log("扫描官方栏目页 …");
  for (const s of PAGES) await fromPage(s, raw);
  console.log("检索兜底源 …");
  for (const s of QUERIES) { await fromBing(s, raw); await new Promise(r => setTimeout(r, 350)); }

  // 链接去重
  const byUrl = new Map();
  raw.forEach((c) => { const k = c.url.replace(/^http:/, "https:"); if (!byUrl.has(k)) byUrl.set(k, c); });
  const cands = Array.from(byUrl.values());
  console.log(`\n原始候选 ${raw.length} 条，按链接去重后 ${cands.length} 条；逐条抓页面确认日期 …`);

  const verified = [];
  for (const c of cands) {
    if (kn.urls.has(c.url.replace(/^http:/, "https:"))) continue;
    const p = await fetchPage(c.url);
    if (!p.ok) continue;
    const art = extractArticle(p.html);
    if (art.text.length < 250) continue;

    // 日期：优先用 URL 里的日期（政府网站基本都带），再用正文里“X月X日”和 URL 年份交叉校验
    const urlDate = (() => {
      const m1 = /\/(20\d{2})-(\d{2})\/(\d{2})\//.exec(c.url);
      if (m1) return `${m1[1]}-${m1[2]}-${m1[3]}`;
      const m2 = /\/t(20\d{2})(\d{2})(\d{2})_/.exec(c.url);
      if (m2) return `${m2[1]}-${m2[2]}-${m2[3]}`;
      return "";
    })();
    let date = urlDate || (/(\d{4}-\d{2}-\d{2})/.exec(art.date || "") || [])[1] || "";
    const bodyMD = /(\d{1,2})月(\d{1,2})日/.exec(art.text.slice(0, 500));
    if (bodyMD && urlDate) {
      const cand = `${urlDate.slice(0, 4)}-${String(bodyMD[1]).padStart(2, "0")}-${String(bodyMD[2]).padStart(2, "0")}`;
      if (Math.abs(Date.parse(cand) - Date.parse(urlDate)) > 45 * 86400000) date = cand;
    }
    // 中国政府网的文章链接形如 /202506/content_7030021.htm，只有年月；页面里抓到的日期可能来自侧栏
    // （曾把 2025-06-30 的通稿读成 2026-01-30），所以按“链接年月 + 正文里的 X月X日”重新拼一次。
    const urlYM = /\/(20\d{2})(\d{2})\/content_/.exec(c.url);
    if (bodyMD && !urlDate && urlYM && urlYM[2] === String(bodyMD[1]).padStart(2, "0")) {
      date = `${urlYM[1]}-${urlYM[2]}-${String(bodyMD[2]).padStart(2, "0")}`;
    }
    if (!date || date < MIN_DATE || date > todayISO()) continue;

    const dup = kn.items.some((k) => {
      if (k.level !== c.level) return false;
      const s = Math.max(sim(k.title, c.title), sim(k.shortTitle || "", c.title));
      const d = dayDiff(k.date, date);
      // 转载稿的标题常被截成“中共中央政治局召开会议 中共中央总书记习近平主持会议”，
      // 与已收录条目的主题部分对不上，相似度算不出来；政治局一天只开一场会，按日期直接判重。
      if (d <= 1 && /政治局/.test(k.title) && /政治局/.test(c.title)) return true;
      if (s >= 0.92) return d <= 2;          // 几乎同名：只认同一场（不同月的例会同名，不能合并）
      return s >= 0.45 && d <= 150;          // 部分相似：防止“转载稿”换日期重复入库
    });
    if (dup) continue;

    verified.push({ ...c, title: art.title ? c.title : c.title, date, chars: art.text.length, _art: art, _page: p });
    await new Promise(r => setTimeout(r, 250));
  }

  // 候选之间再去重
  const uniq = [];
  for (const c of verified) {
    if (uniq.some((u) => u.level === c.level && dayDiff(u.date, c.date) <= 2 && sim(u.title, c.title) > 0.5)) continue;
    uniq.push(c);
  }
  uniq.sort((a, b) => (a.date < b.date ? 1 : -1));
  const final = uniq.slice(0, LIMIT);

  await fs.mkdir(DATA, { recursive: true });
  await fs.writeFile(path.join(DATA, "discovery.json"),
    JSON.stringify({
      checkedAt: todayISO(), count: final.length,
      candidates: final.map(({ _art, _page, ...rest }) => rest)
    }, null, 2), "utf8");

  console.log(`\n确认属于「尚未收录的重要会议」${final.length} 条：`);
  final.forEach((c, i) => console.log(`  ${String(i + 1).padStart(2)}. ${c.date} [${c.level === "fujian" ? "闽" : c.category === "party" ? "党" : "政"}] ${c.title.slice(0, 46)}\n      ${c.url}`));

  if (!IMPORT || !final.length) {
    console.log("\n（加 --import 可导入为待补录草案）");
    return;
  }

  let made = 0;
  for (const c of final) {
    const id = `${c.level === "fujian" ? "fj-" : ""}${c.category}-${c.date}-${String(made + 1).padStart(2, "0")}`;
    const meeting = {
      id,
      category: c.category,
      level: c.level,
      title: c.title,
      shortTitle: c.title.replace(/^中共中央|^中国共产党|^国务院|^福建省?/, "").slice(0, 20),
      organ: c.category === "party" ? "中共中央" : (c.level === "fujian" ? "福建省人民政府" : "国务院"),
      startDate: c.date,
      endDate: c.date,
      location: c.level === "fujian" ? "福州" : "北京",
      docType: "会议通稿",
      tags: [],
      summary: "【待补写】用 120-200 字客观概括本次会议做了什么（只陈述事实，不含评论）。",
      keyPoints: [],
      fullTextUrl: c.url,
      fullTextStatus: "verbatim",
      sources: [{ title: c._art.title || c.title, publisher: new URL(c.url).hostname.replace(/^www\./, ""), url: c.url, publishedAt: c.date, type: "official" }],
      notes: `由 discover.mjs 于 ${todayISO()} 自动发现（来源：${c.source}），待人工补写 summary / keyPoints / 群体解读。`
    };
    await fs.writeFile(path.join(DATA, "meetings", `draft-${id}.json`), JSON.stringify(meeting, null, 2) + "\n", "utf8");
    await fs.writeFile(path.join(DATA, "fulltext", `${id}.txt`), `# ${meeting.title}\n\n${c._art.paragraphs.join("\n\n")}\n`, "utf8");
    made++;
    console.log(`  ＋ ${meeting.title.slice(0, 40)}（${c.date}，${c._art.text.length} 字）`);
  }
  console.log(`\n已导入 ${made} 条草案，原文已存 data/fulltext/。下一步：补写摘要与群体解读 → node tools/build.mjs`);
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
