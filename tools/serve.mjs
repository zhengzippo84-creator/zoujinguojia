/* 本地更新服务：把「走近国家」用 http 打开，并在页面里提供「检查更新」按钮
   用法：node tools/serve.mjs            默认 http://127.0.0.1:7788
        node tools/serve.mjs --port 8080
        node tools/serve.mjs --open     启动后自动打开浏览器
        node tools/serve.mjs --no-auto  不自动定时更新
   说明：只监听本机回环地址，不对外网开放；数据更新走本地 Node 脚本。
*/
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import { spawn } from "node:child_process";
import { ROOT, DATA, readJSON, todayISO } from "./lib.mjs";

const argv = process.argv.slice(2);
const getArg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const PORT = Number(getArg("--port", process.env.MW_PORT || 7788));
const AUTO = !argv.includes("--no-auto");
const OPEN = argv.includes("--open");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2"
};

const STEPS = [
  { key: "discover", label: "发现新会议", script: "discover.mjs", args: ["--import", "--limit", "5"] },
  { key: "text", label: "抓取官方原文", script: "fetch-text.mjs", args: [] },
  { key: "links", label: "核验链接", script: "check-links.mjs", args: [] },
  { key: "build", label: "重新打包数据", script: "build.mjs", args: [] }
];

const state = {
  running: false,
  startedAt: null,
  finishedAt: null,
  current: null,
  steps: STEPS.map((s) => ({ key: s.key, label: s.label, status: "idle", ms: 0 })),
  log: [],
  lastError: null
};

function pushLog(msg) {
  const line = `[${new Date().toTimeString().slice(0, 8)}] ${msg}`;
  state.log.push(line);
  if (state.log.length > 200) state.log.shift();
  console.log(line);
  fs.writeFile(path.join(DATA, "update-progress.json"),
    JSON.stringify({ ...state, updatedAt: todayISO() }, null, 2), "utf8").catch(() => {});
}

function runStep(step) {
  return new Promise((resolve) => {
    const t0 = Date.now();
    const child = spawn(process.execPath, [path.join(ROOT, "tools", step.script), ...step.args], {
      cwd: ROOT, stdio: "ignore", windowsHide: true
    });
    child.on("error", (e) => { pushLog(`${step.label} 启动失败：${e.message}`); resolve({ ok: false, ms: Date.now() - t0 }); });
    child.on("exit", (code) => resolve({ ok: code === 0, code, ms: Date.now() - t0 }));
  });
}

async function runPipeline(trigger = "manual") {
  if (state.running) return false;
  state.running = true;
  state.startedAt = new Date().toISOString();
  state.finishedAt = null;
  state.lastError = null;
  state.steps = STEPS.map((s) => ({ key: s.key, label: s.label, status: "idle", ms: 0 }));
  pushLog(`开始更新（${trigger === "auto" ? "自动" : "手动"}）`);

  for (const step of STEPS) {
    const slot = state.steps.find((s) => s.key === step.key);
    slot.status = "running";
    state.current = step.key;
    pushLog(`→ ${step.label} …`);
    const r = await runStep(step);
    slot.status = r.ok ? "done" : "failed";
    slot.ms = r.ms;
    pushLog(`${r.ok ? "✓" : "✖"} ${step.label}（${(r.ms / 1000).toFixed(1)}s）`);
    if (!r.ok) { state.lastError = `${step.label}失败`; break; }
  }

  state.running = false;
  state.current = null;
  state.finishedAt = new Date().toISOString();
  const ok = state.steps.every((s) => s.status === "done");
  pushLog(ok ? "更新完成" : "更新中断：" + state.lastError);

  const report = (await readJSON(path.join(DATA, "report.json"), null)) || {};
  const log = (await readJSON(path.join(DATA, "update-log.json"), { runs: [] })) || { runs: [] };
  log.runs.unshift({
    at: state.startedAt,
    trigger,
    ok,
    found: 0,
    meetings: report.meta?.counts?.total || 0,
    fullText: report.meta?.counts?.fullText || 0,
    analyses: report.meta?.counts?.analyses || 0,
    pending: report.meta?.counts?.pending || 0,
    links: report.meta?.verify || null
  });
  log.runs = log.runs.slice(0, 60);
  await fs.writeFile(path.join(DATA, "update-log.json"), JSON.stringify(log, null, 2) + "\n", "utf8").catch(() => {});

  // 把这次的更新记录也打进 bundle，页面里的「更新记录」才不会慢一拍
  await runStep(STEPS[3]);
  return ok;
}

function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Access-Control-Allow-Origin": "*"
  });
  res.end(body);
}

async function statusPayload() {
  const report = (await readJSON(path.join(DATA, "report.json"), null)) || {};
  const log = (await readJSON(path.join(DATA, "update-log.json"), { runs: [] })) || { runs: [] };
  return {
    ok: true,
    server: true,
    running: state.running,
    steps: state.steps,
    log: state.log,
    lastError: state.lastError,
    counts: report.meta?.counts || null,
    verify: report.meta?.verify || null,
    generatedAt: report.meta?.generatedAt || null,
    lastRun: log.runs[0] || null,
    history: log.runs.slice(0, 8),
    autoUpdate: AUTO
  };
}

async function serveStatic(req, res, pathname) {
  let rel = decodeURIComponent(pathname.split("?")[0]);
  if (rel === "/") rel = "/index.html";
  const file = path.join(ROOT, path.normalize(rel).replace(/^([/\\])+/, ""));
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end("forbidden"); return; }
  try {
    const buf = await fs.readFile(file);
    const ext = path.extname(file).toLowerCase();
    res.writeHead(200, {
      "Content-Type": MIME[ext] || "application/octet-stream",
      "Cache-Control": "no-cache"
    });
    res.end(buf);
  } catch {
    res.writeHead(404, { "Content-Type": "text/plain; charset=utf-8" });
    res.end("404 " + rel);
  }
}

/* ── 用户数据（收藏 / 标注）：存到 data/user-data.json，跨浏览器、跨来源都能带走 ── */
const USER_FILE = path.join(DATA, "user-data.json");

async function readUserFile() {
  const u = await readJSON(USER_FILE, null);
  return (u && typeof u === "object") ? u : { collections: [], meetings: [], marks: [] };
}

async function writeUserFile(obj) {
  await fs.mkdir(DATA, { recursive: true });
  await fs.writeFile(USER_FILE, JSON.stringify(obj, null, 2), "utf8");
}

function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (c) => {
      size += c.length;
      if (size > limit) { reject(new Error("请求体过大")); req.destroy(); return; }
      chunks.push(c);
    });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

function openUrl(url) {
  const cmd = process.platform === "win32" ? ["cmd", ["/c", "start", "", url]]
    : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  try { spawn(cmd[0], cmd[1], { stdio: "ignore", detached: true }).unref(); } catch { /* 忽略 */ }
}

async function isOurInstance(port) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 1200);
    const r = await fetch(`http://127.0.0.1:${port}/api/ping`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!r.ok) return false;
    const j = await r.json();
    return j && j.app === "走近国家";
  } catch { return false; }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
  const p = url.pathname;

  if (p === "/api/user") {
    if (req.method === "GET") return json(res, 200, await readUserFile());
    if (req.method === "POST") {
      try {
        const body = JSON.parse(await readBody(req));
        await writeUserFile(body);
        return json(res, 200, { ok: true });
      } catch (e) {
        return json(res, 400, { ok: false, error: String((e && e.message) || e) });
      }
    }
    return json(res, 405, { ok: false, error: "请用 GET 或 POST" });
  }

  if (p === "/api/status") return json(res, 200, await statusPayload());
  if (p === "/api/progress") {
    return json(res, 200, { running: state.running, steps: state.steps, log: state.log, current: state.current, lastError: state.lastError });
  }
  if (p === "/api/update") {
    if (req.method !== "POST") return json(res, 405, { ok: false, error: "请用 POST" });
    if (state.running) return json(res, 409, { ok: false, error: "正在更新中", running: true });
    runPipeline("manual");
    return json(res, 202, { ok: true, started: true });
  }
  if (p === "/api/ping") return json(res, 200, { ok: true, app: "走近国家" });

  return serveStatic(req, res, p);
});

function listen(port, attempt = 0) {
  server.once("error", async (e) => {
    if (e.code === "EADDRINUSE" && attempt < 10) {
      // 已经有一个「走近国家」在跑：直接打开它，别再换端口（换端口会变成另一个 origin，标注就对不上了）
      if (await isOurInstance(port)) {
        console.log(`已有实例在 http://127.0.0.1:${port}/ 运行，直接打开浏览器。`);
        if (OPEN) openUrl(`http://127.0.0.1:${port}/`);
        process.exit(0);
      }
      console.log(`端口 ${port} 被占用，尝试 ${port + 1} …`);
      listen(port + 1, attempt + 1);
    } else {
      console.error("启动失败：", e.message);
      process.exitCode = 1;
    }
  });
  server.listen(port, "127.0.0.1", async () => {
    const addr = `http://127.0.0.1:${port}/`;
    console.log("─".repeat(52));
    console.log(`走近国家 · 本地更新服务已启动：${addr}`);
    console.log("  页面里的「检查更新」按钮现在可用；按 Ctrl+C 停止。");
    if (AUTO) console.log("  已开启自动更新：启动时检查一次，之后每 6 小时一次。");
    console.log("─".repeat(52));

    if (OPEN) openUrl(addr);

    if (AUTO) {
      const log = (await readJSON(path.join(DATA, "update-log.json"), { runs: [] })) || { runs: [] };
      const last = log.runs[0]?.at ? Date.parse(log.runs[0].at) : 0;
      const hours = (Date.now() - last) / 3600000;
      if (!last || hours >= 8) {
        setTimeout(() => runPipeline("auto"), 4000);
      } else {
        console.log(`上次更新在 ${hours.toFixed(1)} 小时前，暂不自动更新。`);
      }
      setInterval(() => runPipeline("auto"), 6 * 3600 * 1000);
    }
  });
}

listen(PORT);
