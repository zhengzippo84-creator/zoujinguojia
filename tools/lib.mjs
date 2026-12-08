/* 公共工具：文件读写、HTML 取正文、抓取、校验 */
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const DATA = path.join(ROOT, "data");

export async function readJSON(p, fallback = null) {
  try {
    const raw = (await fs.readFile(p, "utf8")).replace(/^\uFEFF/, "");
    return JSON.parse(raw);
  }
  catch { return fallback; }
}

export async function writeJSON(p, obj) {
  await fs.mkdir(path.dirname(p), { recursive: true });
  await fs.writeFile(p, JSON.stringify(obj, null, 2) + "\n", "utf8");
}

export async function listFiles(dir, ext) {
  try {
    const names = await fs.readdir(dir);
    return names.filter((n) => n.endsWith(ext)).map((n) => path.join(dir, n));
  } catch { return []; }
}

/* ── 编码：优先按 meta charset 解码，中文站常见 gb2312 ── */
export async function fetchPage(url, { timeout = 25000 } = {}) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeout);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      redirect: "follow",
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "zh-CN,zh;q=0.9"
      }
    });
    const buf = Buffer.from(await res.arrayBuffer());
    const head = buf.subarray(0, 2048).toString("latin1");
    const m = /charset=["']?([\w-]+)/i.exec(head);
    let charset = (m ? m[1] : "utf-8").toLowerCase();
    if (charset === "gb2312" || charset === "gb-2312") charset = "gbk";
    let html;
    try { html = new TextDecoder(charset).decode(buf); }
    catch { html = new TextDecoder("utf-8").decode(buf); }
    return { ok: res.ok, status: res.status, url: res.url || url, html };
  } catch (err) {
    return { ok: false, status: 0, url, html: "", error: String(err && err.message || err) };
  } finally { clearTimeout(timer); }
}

/* ── 粗暴但稳定的正文抽取：按 <p> 段落聚合 ── */
export function extractArticle(html) {
  if (!html) return { title: "", date: "", text: "", paragraphs: [] };

  const title =
    clean((/<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html) || [])[1]) ||
    clean((/<title[^>]*>([\s\S]*?)<\/title>/i.exec(html) || [])[1]);

  let body = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ");

  // 去掉明显的导航/页脚块
  body = body.replace(/<(nav|footer|header|aside)[\s\S]*?<\/\1>/gi, " ");

  const paras = [];
  const re = /<p\b[^>]*>([\s\S]*?)<\/p>/gi;
  let m;
  while ((m = re.exec(body))) {
    const t = clean(m[1]);
    if (!t) continue;
    if (isNoise(t)) continue;
    paras.push(t);
  }

  // 有些站点正文不在 <p> 里，退化为按 <br> 切
  if (paras.join("").length < 300) {
    const div = /<(?:div|td)[^>]*(?:id|class)="[^"]*(?:content|article|zoom|detail|txt)[^"]*"[^>]*>([\s\S]*?)<\/(?:div|td)>/i.exec(body);
    if (div) {
      const t = clean(div[1].replace(/<br\s*\/?>/gi, "\n"));
      if (t.length > 200) {
        return { title, date: guessDate(html), paragraphs: t.split(/\n+/).map(s => s.trim()).filter(Boolean), text: t };
      }
    }
  }

  const text = paras.join("\n\n");
  return { title, date: guessDate(html), paragraphs: paras, text };
}

function clean(s) {
  return String(s || "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/?[^>]+>/g, "")
    .replace(/&nbsp;|&emsp;|&ensp;|&#160;/g, " ")
    .replace(/&middot;/g, "·").replace(/&hellip;/g, "…").replace(/&mdash;/g, "—")
    .replace(/&ldquo;/g, "“").replace(/&rdquo;/g, "”")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;/g, "'")
    .replace(/[ \t\u00a0]+/g, " ")
    .replace(/\s*\n\s*/g, "\n")
    .trim();
}

/* 明显的版面噪音段落 */
const NOISE = /^(【?(字体|打印|关闭|分享|纠错|收藏)】?|字号[:：]|来源[:：]|责任编辑[:：]|编辑[:：]|作者[:：]|发布时间[:：]|发布日期[:：]|浏览次数[:：]|上一篇|下一篇|相关(稿件|阅读|新闻|链接)|扫一扫|返回顶部|网站地图|主办单位|承办单位|版权所有|ICP备|京公网安备|（?完）?$|[-—_]{3,})/;

function isNoise(t) {
  if (NOISE.test(t)) return true;
  if (/^(记者|摄影|新华社记者)[^。]{0,20}(摄|文)$/.test(t)) return true;
  if (/摄\s*$/.test(t) && t.length < 150) return true;   // 图片说明
  if (t.length < 10) return true;
  if (/^[（(]?[0-9]{4}[-年][0-9]{1,2}[-月][0-9]{1,2}日?[）)]?$/.test(t)) return true;
  return false;
}

function guessDate(html) {
  const m = /(20\d{2})[-年\/.](\d{1,2})[-月\/.](\d{1,2})/.exec(html);
  if (!m) return "";
  return `${m[1]}-${String(m[2]).padStart(2, "0")}-${String(m[3]).padStart(2, "0")}`;
}

/* ── 会议条目规范化 ── */
/* ── 清理网页标题里的站点名/栏目前缀 ── */
export function cleanTitle(t) {
  let s = String(t || "").trim();
  s = s.replace(/[_｜|]+/g, "_").split("_")
    .filter((seg) => seg && !/(网|网站|人民政府|客户端|频道|日报|晚报|新闻网|宣介|专题)$/.test(seg.trim()))
    .join("_");
  s = s.split("_").join(" ");
  s = s.replace(/\s*[-–—]\s*[^-–—]{6,}$/g, (m) => (/[网报台频道宣介专题]/.test(m) ? "" : m));
  s = s.replace(/^(首页|正文)\s*/g, "");
  return s.trim();
}

export function normalizeMeeting(m) {
  const out = { ...m };
  out.category = out.category === "party" ? "party" : "gov";
  out.level = out.level === "fujian" ? "fujian" : "national";
  out.tags = Array.isArray(out.tags) ? out.tags.filter(Boolean).slice(0, 8) : [];
  out.keyPoints = Array.isArray(out.keyPoints) ? out.keyPoints.filter(Boolean) : [];
  out.sources = Array.isArray(out.sources) ? out.sources : [];
  out.analyses = Array.isArray(out.analyses) ? out.analyses : [];
  out.audiences = Array.isArray(out.audiences) ? out.audiences : [];
  out.startDate = (out.startDate || "").slice(0, 10);
  out.endDate = (out.endDate || out.startDate || "").slice(0, 10);
  if (!out.docType) out.docType = "会议通稿";
  return out;
}

export function validateMeeting(m, seen) {
  const errs = [], warns = [];
  const need = ["id", "title", "startDate", "category", "level", "summary"];
  need.forEach((k) => { if (!m[k]) errs.push(`缺少字段 ${k}`); });
  if (m.id && seen.has(m.id)) errs.push(`id 重复：${m.id}`);
  if (m.startDate && !/^\d{4}-\d{2}-\d{2}$/.test(m.startDate)) errs.push(`startDate 格式错误：${m.startDate}`);
  if (m.endDate && m.startDate && m.endDate < m.startDate) errs.push(`endDate 早于 startDate`);
  if (!/^[a-z0-9-]+$/.test(m.id || "")) errs.push(`id 只能用小写字母/数字/连字符：${m.id}`);
  if (!m.sources || !m.sources.length) errs.push(`没有官方来源`);
  else if (!m.sources.some(s => s.type === "official")) warns.push(`没有 type=official 的来源`);
  (m.sources || []).forEach((s) => { if (!/^https?:\/\//.test(s.url || "")) errs.push(`来源链接无效：${s.url}`); });
  if (!m.summary || m.summary.length < 40) warns.push(`summary 偏短`);
  if (!(m.audiences || []).length) warns.push(`缺少群体解读`);
  if (!(m.analyses || []).length) warns.push(`缺少博主拆解`);
  if (!m.fullTextUrl && !m.fullText) warns.push(`没有原文链接`);
  return { errs, warns };
}

export function todayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
