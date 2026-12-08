/* 打包：生成可直接拷到别的电脑打开的「便携版」文件夹 + 单文件版 HTML
   用法：node tools/package.mjs
   产物：dist/走近国家-便携版/ 与 dist/走近国家-单文件版.html
*/
import fs from "node:fs/promises";
import path from "node:path";
import { ROOT, DATA, readJSON } from "./lib.mjs";

const DIST = path.join(ROOT, "dist");
const OUT = path.join(DIST, "走近国家-便携版");

const GUIDE = `走近国家 · 党和国家重要会议观察

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
一、怎么打开（不需要联网、不需要安装任何软件）
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

Windows：双击本文件夹里的 index.html（或「打开.cmd」），会用默认浏览器打开。
macOS  ：双击 index.html，或在「终端」里执行  open index.html
手机/平板：把整个文件夹拷进设备，用浏览器打开 index.html（推荐 Chrome / Edge / Safari）

打开后：
  · 左边是时间轴，按年分组、精确到月；
  · 点某个月，右侧按「中国共产党 / 政府」分类列出会议，每类精确到日期；
  · 点某场会议，可看：会议原文（完整）、网络拆解与提炼（带出处）、不同群体的意义、出处与核验。

收藏与标注：
  · 会议详情页右上角 ☆ 收藏整场会议；
  · 在「会议原文」里选中一句话，会弹出「高亮 / 加注 / 收藏」；
  · 左侧「收藏」里可以新建收藏夹分类、导出/导入收藏（JSON）。
  · 收藏保存在本机浏览器里，不随数据更新丢失；换电脑用「导出 / 导入」带走。

快捷键：/ 搜索   Esc 返回   ← → 上下篇

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
二、只想发一个文件给别人？
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

用 dist 目录下的「走近国家-单文件版.html」——所有样式、脚本、数据都内联在这一个文件里，
直接发微信 / 邮件 / U 盘，对方双击就能看，同样不需要联网。

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
三、在页面里一键更新（需要 Node.js 18+）
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

双击「启动并更新.cmd」，浏览器会自动打开 http://127.0.0.1:7788/ ，
页面左下角的 ⟳ 按钮 →「检查更新」，就会依次执行：

    发现新会议 → 抓取官方原文 → 核验全部链接 → 重新打包

跑完点「刷新页面看新内容」即可。服务只监听本机（127.0.0.1），不对外网开放；
服务开着时会自动更新（启动检查一次，之后每 6 小时一次）。

命令行等价写法：
    node tools/serve.mjs --open        启动服务并打开浏览器
    node tools/auto-update.mjs         不开服务，直接在终端跑一遍更新

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
四、怎么更新数据（其它方式）
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

方式 A（推荐，需要装 Node.js 18 或更高版本）：
  在本文件夹里打开终端，执行：
      node tools/auto-update.mjs
  它会自动：发现新会议 → 导入待补录 → 抓官方原文 → 核验链接 → 重新打包。
  跑完刷新浏览器页面即可。

方式 B（只换数据，不装 Node）：
  在另一台已经更新过的电脑上，把 data 文件夹整体拷过来覆盖本文件夹里的 data 即可。

方式 C（手动补一条）：
  node tools/new-meeting.mjs --url "官方通稿链接" --category party --level national
  然后按提示补写摘要与群体解读，再执行 node tools/build.mjs

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
四、数据是怎么来的（真实性约定）
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

1. 会议名称、日期、会期、主要表述，全部取自发布机构官网（中国政府网、新华社、共产党员网、
   福建省人民政府网、东南网等），每条都给出页面标题、发布者、日期和链接。
2. 原文由脚本从官方页面抓取后原样保存，不改写、不拼接；页面里可一键跳转官方原页对照。
   抓不到全文的会议会明确标注「仅提供官方链接 + 要点摘录」。
3. 网络拆解只做摘录归纳，保留作者、平台、日期和链接，观点归作者所有；链接状态由脚本实测。
4. 「对不同群体的意义」是本工具整理的非官方解读，用于理解会议精神，不能替代原文和正式文件。
5. 地方会议只收录到福建省（省委、省人大、省政府、省政协及其重要会议）。

━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
五、文件夹里都是什么
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━

index.html            主程序（双击打开）
assets/               样式与前端脚本
data/bundle.js        页面实际读取的数据（由 build.mjs 生成）
data/meetings/        会议主数据（可手工编辑的 JSON）
data/fulltext/        官方原文（每场会议一个 txt）
data/audiences.json   各会议对不同群体的意义
data/watchlist.json   近期关注清单（待召开 / 待补录）
tools/                更新与打包脚本（零依赖，仅需 Node）
README.md             更详细的说明

生成时间：__DATE__
`;

function inlineSingleFile(html, css, app, bundle) {
  const safe = (s) => s.replace(/<\/script/gi, "<\\/script");
  // 注意：replace 的替换串里 $ 有特殊含义（$$ → $），必须用函数形式，否则 app.js 里的
  // `const $$` 会被改写成 `const $`，导致单文件版直接报错。
  let out = html
    .replace(/<link rel="stylesheet" href="assets\/styles\.css" \/>/,
      () => `<style>\n${css}\n</style>`)
    .replace(/<script src="data\/bundle\.js"><\/script>\s*<script src="assets\/app\.js"><\/script>/,
      () => `<script>${safe(bundle)}</script>\n<script>${safe(app)}</script>`);
  out = out.replace("<title>", () => "<title>单文件版 · ");
  return out;
}

async function copyIfExists(from, to) {
  try {
    await fs.mkdir(path.dirname(to), { recursive: true });
    await fs.cp(from, to, { recursive: true });
  } catch (e) {
    console.log(`  · 跳过 ${path.relative(ROOT, from)}（${e.code || e.message}）`);
  }
}

async function main() {
  const html = await fs.readFile(path.join(ROOT, "index.html"), "utf8");
  const css = await fs.readFile(path.join(ROOT, "assets", "styles.css"), "utf8");
  const app = await fs.readFile(path.join(ROOT, "assets", "app.js"), "utf8");
  const bundle = await fs.readFile(path.join(DATA, "bundle.js"), "utf8");
  const report = (await readJSON(path.join(DATA, "report.json"), null)) || {};
  const counts = (report.meta && report.meta.counts) || {};

  await fs.rm(DIST, { recursive: true, force: true });
  await fs.mkdir(OUT, { recursive: true });

  // 1) 便携版文件夹
  await fs.copyFile(path.join(ROOT, "index.html"), path.join(OUT, "index.html"));
  await fs.cp(path.join(ROOT, "assets"), path.join(OUT, "assets"), { recursive: true });
  await fs.cp(path.join(ROOT, "tools"), path.join(OUT, "tools"), { recursive: true });
  for (const f of ["bundle.js", "audiences.json", "aliases.json", "watchlist.json", "seen.json", "linkcheck.json", "report.json", "update-log.json", "discovery.json"]) {
    await copyIfExists(path.join(DATA, f), path.join(OUT, "data", f));
  }
  for (const d of ["meetings", "fulltext", "research"]) {
    await copyIfExists(path.join(DATA, d), path.join(OUT, "data", d));
  }
  await fs.copyFile(path.join(ROOT, "README.md"), path.join(OUT, "README.md"));
  await fs.writeFile(path.join(OUT, "使用说明.txt"), GUIDE.replace("__DATE__", new Date().toISOString().slice(0, 10)), "utf8");
  await fs.writeFile(path.join(OUT, "打开.cmd"),
    "@echo off\r\nrem 双击打开「走近国家」\r\nstart \"\" \"%~dp0index.html\"\r\n", "utf8");
  // 启动本地服务（可在页面里一键更新）
  try {
    await fs.copyFile(path.join(ROOT, "启动并更新.cmd"), path.join(OUT, "启动并更新.cmd"));
  } catch { /* 没有就算了 */ }

  // 飞书导入包（xlsx + CSV + 说明），有就一起带走
  try {
    await fs.cp(path.join(ROOT, "飞书导入"), path.join(OUT, "飞书导入"), { recursive: true });
  } catch { /* 还没导出过就算了 */ }

  // 2) 单文件版
  const single = inlineSingleFile(html, css, app, bundle);
  await fs.writeFile(path.join(DIST, "走近国家-单文件版.html"), single, "utf8");
  await fs.writeFile(path.join(OUT, "走近国家-单文件版.html"), single, "utf8");

  // 3) 体积统计
  async function size(dir) {
    let total = 0;
    for (const e of await fs.readdir(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) total += await size(p);
      else total += (await fs.stat(p)).size;
    }
    return total;
  }
  const kb = (n) => (n / 1024).toFixed(0) + " KB";
  console.log("─".repeat(52));
  console.log(`便携版文件夹：dist/走近国家-便携版/  ${kb(await size(OUT))}`);
  console.log(`单文件版：dist/走近国家-单文件版.html  ${kb((await fs.stat(path.join(DIST, "走近国家-单文件版.html"))).size)}`);
  console.log(`内含：会议 ${counts.total || 0} 场 · 原文 ${counts.fullText || 0} 篇 · 拆解 ${counts.analyses || 0} 篇 · 群体解读 ${counts.audiences || 0} 组`);

  // 4) 顺手压成 zip（Windows 自带 Compress-Archive；失败不影响其它产物）
  const zip = path.join(DIST, "走近国家-便携版.zip");
  try {
    const { spawnSync } = await import("node:child_process");
    const ps = spawnSync("powershell", ["-NoProfile", "-NonInteractive", "-Command",
      `Compress-Archive -Path '${OUT}' -DestinationPath '${zip}' -Force`],
      { stdio: "ignore", windowsHide: true });
    if (ps.status === 0 && (await fs.stat(zip)).size > 0) {
      console.log(`压缩包：dist/走近国家-便携版.zip  ${kb((await fs.stat(zip)).size)}`);
    } else {
      console.log("（压缩包未生成，可手动执行 Compress-Archive）");
    }
  } catch (e) {
    console.log("（压缩包未生成：" + (e.message || e) + "）");
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
