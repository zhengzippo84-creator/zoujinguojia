/* 渲染冒烟测试：用极简 DOM 桩在 Node 里跑一遍前端，检查是否有运行时错误、
   并输出生成的 HTML 片段做人工核对。
   用法：node tools/test-render.mjs                      测 index.html 用的 assets + bundle
        node tools/test-render.mjs dist/走近国家-单文件版.html   测单文件版
*/
import fs from "node:fs";
import vm from "node:vm";
import path from "node:path";

const TARGET = process.argv[2] || "";
let bundle, app;
if (TARGET.endsWith(".html")) {
  const html = fs.readFileSync(TARGET, "utf8");
  const dir = path.dirname(TARGET);
  const inline = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  if (inline.length >= 2) {
    bundle = inline[0];
    app = inline[1];
    console.log(`测试目标：${TARGET}（单文件版，内联脚本 ${inline.length} 段）`);
  } else {
    const srcs = [...html.matchAll(/<script src="([^"]+)"/g)].map((m) => m[1]);
    const read = (p) => fs.readFileSync(path.join(dir, p), "utf8");
    bundle = read(srcs.find((s) => s.includes("bundle")) || "data/bundle.js");
    app = read(srcs.find((s) => s.includes("app")) || "assets/app.js");
    console.log(`测试目标：${TARGET}（多文件版，读取 ${srcs.length} 个外部脚本）`);
  }
} else {
  bundle = fs.readFileSync("data/bundle.js", "utf8");
  app = fs.readFileSync("assets/app.js", "utf8");
}

const store = {};
const els = new Map();
function makeEl(name) {
  const el = {
    _html: "", _text: "", _cls: "", value: "",
    children: [], childNodes: [],
    classList: { toggle() {}, add() {}, remove() {}, contains() { return false; } },
    dataset: {}, style: {}, scrollTop: 0,
    addEventListener() {}, removeEventListener() {},
    setAttribute() {}, getAttribute() { return null; },
    focus() {}, blur() {}, select() {}, click() {}, remove() {},
    appendChild() {}, removeChild() {},
    closest() { return null; },
    contains() { return true; },
    querySelector() { return null; },
    querySelectorAll() { return []; },
    get innerHTML() { return this._html; },
    set innerHTML(v) { this._html = v; store[name] = v; },
    get textContent() { return this._text; },
    set textContent(v) { this._text = v; store[name + ":text"] = v; },
    get className() { return this._cls; },
    set className(v) { this._cls = v; }
  };
  return el;
}

function buildCtx(hash, seed) {
  const store = seed || {};
  const doc = {
    documentElement: { dataset: { theme: "dark" } },
    body: makeEl("body"),
    querySelector(sel) {
      if (!els.has(sel)) els.set(sel, makeEl(sel));
      return els.get(sel);
    },
    querySelectorAll() { return []; },
    addEventListener() {},
    createElement() { return makeEl("tmp"); },
    execCommand() { return true; },
    activeElement: { tagName: "BODY" }
  };
  const ctx = {
    console, setTimeout, clearTimeout, Date, Math, JSON, Intl,
    document: doc,
    window: null,
    location: { hash, protocol: "file:", hostname: "" },
    history: { replaceState() {} },
    localStorage: {
      getItem(k) { return store[k] || null; },
      setItem(k, v) { store[k] = v; }
    },
    navigator: { clipboard: null },
    alert() {}
  };
  ctx.window = ctx;
  ctx.window.addEventListener = () => {};
  ctx.window.innerWidth = 1440;
  return vm.createContext(ctx);
}

function run(hash, label, seed) {
  els.clear();
  for (const k of Object.keys(store)) delete store[k];
  const ctx = buildCtx(hash, seed ? { ...seed } : undefined);
  try {
    vm.runInContext(bundle, ctx, { filename: "bundle.js" });
    vm.runInContext(app, ctx, { filename: "app.js" });
  } catch (e) {
    console.log(`✖ ${label} 运行出错：${(e && e.message) || e}`);
    if (e && e.stack) console.log("  " + e.stack.split("\n").slice(0, 6).join("\n  "));
    process.exitCode = 1;
    return null;
  }
  const list = store["#viewList"] || "";
  const detail = store["#viewDetail"] || "";
  console.log(`✓ ${label} 渲染完成 | 列表 ${list.length} 字符，${(list.match(/class="mcard"/g) || []).length} 张卡片 | 详情 ${detail.length} 字符`);
  return { list, detail, store: { ...store } };
}

const r1 = run("#/2026/03", "列表视图 2026-03");
if (r1) {
  const titles = [...r1.list.matchAll(/<h3>(.*?)<\/h3>/g)].map(m => m[1]);
  console.log("  本月会议：" + titles.join(" / "));
  console.log("  时间轴：" + ((r1.store["#timeline"] || "").match(/data-month="[^"]+"/g) || []).length + " 个月");
  console.log("  统计条：" + (r1.store["#footStat:text"] || ""));
  console.log("  核验徽章：" + (r1.store["#verifyPill:text"] || ""));
}

const r2 = run("#/2026/03/npc-2026-session4-gov-work-report", "详情视图 政府工作报告");
if (r2) {
  const d = r2.detail;
  console.log("  含原文阅读区：" + /id="readerBody"/.test(d) + " | 含群体解读：" + /aud-card/.test(d) + " | 含拆解：" + /an-card/.test(d) + " | 含出处：" + /src-row/.test(d));
  console.log("  面包屑：" + (r2.store["#crumbs"] || "").replace(/<[^>]+>/g, "").trim());
  const txt = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  console.log("  正文开头：" + txt(d).slice(0, 420));
  const aud = (d.match(/<div class="pane[^"]*" id="paneAudiences">([\s\S]*?)<div class="nav-pair"/) || [])[1] || "";
  console.log("  群体解读片段：" + txt(aud).slice(0, 380));
}

const r3 = run("#/2026/10", "列表视图 2026-10（五中全会）");
if (r3) console.log("  会议：" + [...r3.list.matchAll(/<h3>(.*?)<\/h3>/g)].map(m => m[1]).join(" / "));

// 收藏视图（带一条会议收藏 + 一条摘录）
const seed = {
  "mw.user.v1": JSON.stringify({
    collections: [{ id: "default", name: "我的收藏" }, { id: "c1", name: "备考用" }],
    meetings: [{ meetingId: "npc-2026-session4-gov-work-report", note: "重点看就业", collections: ["default", "c1"], createdAt: new Date().toISOString() }],
    marks: [{ id: "m1", meetingId: "npc-2026-session4-gov-work-report", para: 2, text: "政府工作报告", color: "yellow", note: "标题", favorite: true, collections: ["c1"], createdAt: new Date().toISOString() }]
  })
};
const r4 = run("#/favorites", "收藏视图", seed);
if (r4) {
  const fav = r4.store["#viewFav"] || "";
  const txt = (h) => h.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
  console.log("  收藏条目：" + (fav.match(/class="fav-card"/g) || []).length + " 条｜收藏夹按钮 " + (fav.match(/class="col-toggle/g) || []).length + " 个");
  console.log("  内容片段：" + txt(fav).slice(0, 260));
  console.log("  侧栏收藏夹：" + ((r4.store["#collectionList"] || "").match(/class="col-item/g) || []).length + " 项");
}

// 搜索态
els.clear();
const ctx = buildCtx("#/");
vm.runInContext(bundle, ctx);
vm.runInContext(app, ctx);
console.log("\n全部月份：" + ((store["#timeline"] || "").match(/data-month="[^"]+"/g) || []).length + " 个");
