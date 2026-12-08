/* 一条命令跑完每日更新：发现 → 导入 → 抓原文 → 核验链接 → 打包
   用法：node tools/auto-update.mjs               常规更新（最多导入 5 条新会议）
        node tools/auto-update.mjs --no-import    只看有没有新会议，不写入
        node tools/auto-update.mjs --limit 10     调整单次导入上限
*/
import fs from "node:fs/promises";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT, DATA, readJSON, writeJSON, todayISO } from "./lib.mjs";

const args = process.argv.slice(2);
const NO_IMPORT = args.includes("--no-import");
const LIMIT = (() => { const i = args.indexOf("--limit"); return i > 0 ? +args[i + 1] : 5; })();

function run(script, extra = []) {
  const r = spawnSync(process.execPath, [path.join(ROOT, "tools", script), ...extra], {
    cwd: ROOT, stdio: "inherit"
  });
  if (r.status !== 0) throw new Error(`${script} 退出码 ${r.status}`);
}

async function main() {
  const startedAt = new Date().toISOString();
  console.log(`\n═══ 走近国家 · 自动更新 ${todayISO()} ═══\n`);

  console.log("[1/5] 发现新会议 …");
  run("discover.mjs", NO_IMPORT ? [] : ["--import", "--limit", String(LIMIT)]);

  const discovery = (await readJSON(path.join(DATA, "discovery.json"), { candidates: [] })) || { candidates: [] };
  const found = (discovery.candidates || []).length;

  console.log("\n[2/5] 抓取缺失原文 …");
  run("fetch-text.mjs");

  console.log("\n[3/5] 核验链接 …");
  run("check-links.mjs");

  console.log("\n[4/5] 校验并打包 …");
  run("build.mjs");

  const report = (await readJSON(path.join(DATA, "report.json"), null)) || {};
  const counts = (report.meta && report.meta.counts) || {};

  const log = (await readJSON(path.join(DATA, "update-log.json"), { runs: [] })) || { runs: [] };
  log.runs.unshift({
    at: startedAt,
    found,
    imported: NO_IMPORT ? 0 : Math.min(found, LIMIT),
    meetings: counts.total || 0,
    fullText: counts.fullText || 0,
    analyses: counts.analyses || 0,
    pending: counts.pending || 0,
    links: report.meta ? report.meta.verify : null
  });
  log.runs = log.runs.slice(0, 60);
  await writeJSON(path.join(DATA, "update-log.json"), log);

  console.log("\n[5/5] 汇总");
  console.log(`  新发现 ${found} 条｜会议总数 ${counts.total || 0}｜原文 ${counts.fullText || 0} 篇｜拆解 ${counts.analyses || 0} 篇｜待补录 ${counts.pending || 0} 条`);
  console.log(`  链接核验 ${report.meta && report.meta.verify ? report.meta.verify.ok + "/" + report.meta.verify.checked : "—"}`);
  console.log("\n完成。刷新 index.html 即可看到最新内容。\n");
  if (found && !NO_IMPORT) {
    console.log("提示：新导入的会议标记为「待补录」，需要补写 summary / keyPoints / 群体解读（原文已在 data/fulltext/）。");
  }
}

main().catch((e) => { console.error("自动更新失败：" + (e && e.message || e)); process.exitCode = 1; });
