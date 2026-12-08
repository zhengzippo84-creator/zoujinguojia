/* 飞书接入：把会议数据推进飞书多维表格（Bitable），并支持导出 CSV 手动导入
   用法：
     node tools/feishu.mjs --csv                 导出 5 个 CSV 到 飞书导入/（不需要任何凭据）
     node tools/feishu.mjs --dry-run             只打印将要写入的表结构和条数，不联网
     node tools/feishu.mjs --check               验证 app_id / app_secret 是否可用
     node tools/feishu.mjs --push                创建（或复用）多维表格并写入数据
     node tools/feishu.mjs --push --reset        先清空目标表再写入
     node tools/feishu.mjs --push --app-token XXX 写入已有的多维表格
   凭据：环境变量 FEISHU_APP_ID / FEISHU_APP_SECRET，或 data/feishu.json：
     { "app_id": "cli_xxx", "app_secret": "xxx", "app_token": "（可选，已有表格）" }
*/
import fs from "node:fs/promises";
import path from "node:path";
import { ROOT, DATA, readJSON, writeJSON, todayISO } from "./lib.mjs";

const argv = process.argv.slice(2);
const has = (k) => argv.includes(k);
const arg = (k, d = "") => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };

const OPEN = "https://open.feishu.cn/open-apis";
const CAT = { party: "中国共产党", gov: "政府" };
const LVL = { national: "中央", fujian: "福建" };

/* ─────────── 数据 → 表 ─────────── */

function meetingRows(meetings) {
  return meetings.map((m) => ({
    "会议ID": m.id,
    "日期": m.startDate,
    "结束日期": m.endDate || m.startDate,
    "类别": CAT[m.category] || m.category,
    "层级": LVL[m.level] || m.level,
    "会议名称": m.title,
    "简称": m.shortTitle || "",
    "召集机关": m.organ || "",
    "地点": m.location || "",
    "文件类型": m.docType || "",
    "标签": (m.tags || []).join("、"),
    "摘要": m.summary || "",
    "要点": (m.keyPoints || []).map((p, i) => `${i + 1}. ${p}`).join("\n"),
    "原文链接": (m.sources || [])[0]?.url || m.fullTextUrl || "",
    "原文状态": m.fullTextStatus === "verbatim" ? "全文" : m.fullTextStatus === "excerpt" ? "节选" : "仅链接",
    "收录时间": m.firstSeen ? String(m.firstSeen).replace("T", " ").slice(0, 16) : "",
    "待补录": m.pending ? "是" : "",
    "拆解数": String((m.analyses || []).length),
    "群体解读数": String((m.audiences || []).length)
  }));
}

function fullTextRows(meetings) {
  return meetings.filter((m) => m.fullText).map((m) => ({
    "会议ID": m.id,
    "会议名称": m.title,
    "日期": m.startDate,
    "字数": String(m.fullText.length),
    "正文": m.fullText
  }));
}

function analysisRows(meetings) {
  const rows = [];
  meetings.forEach((m) => {
    (m.analyses || []).forEach((a) => {
      rows.push({
        "会议ID": m.id,
        "会议名称": m.title,
        "作者": a.author || "",
        "平台": a.platform || "",
        "类型": a.kind === "official-commentary" ? "官方评论" : a.kind === "institutional-research" ? "机构研究" : "个人博主",
        "标题": a.title || "",
        "链接": a.url || "",
        "发布日期": a.publishedAt || "",
        "要点": (a.takeaways || []).map((t, i) => `${i + 1}. ${t}`).join("\n"),
        "引文": a.quote || ""
      });
    });
  });
  return rows;
}

function audienceRows(meetings) {
  const rows = [];
  meetings.forEach((m) => {
    (m.audiences || []).forEach((g) => {
      (g.points || []).forEach((p, i) => {
        rows.push({
          "会议ID": m.id,
          "会议名称": m.title,
          "日期": m.startDate,
          "群体": g.group,
          "序号": String(i + 1),
          "要点": p
        });
      });
    });
  });
  return rows;
}

function watchRows(meta) {
  return (meta.watchlist || []).map((w) => ({
    "标题": w.title,
    "预计时间": w.expect || "",
    "状态": w.status || "",
    "是否已收录": w.covered ? "是" : "",
    "备注": w.note || ""
  }));
}

function buildTables(db) {
  const ms = db.meetings || [];
  return [
    { name: "会议", rows: meetingRows(ms) },
    { name: "会议原文", rows: fullTextRows(ms) },
    { name: "拆解与提炼", rows: analysisRows(ms) },
    { name: "群体解读", rows: audienceRows(ms) },
    { name: "近期关注", rows: watchRows(db.meta || {}) }
  ];
}

/* ─────────── CSV ─────────── */

function toCsv(rows) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const esc = (v) => {
    const s = String(v == null ? "" : v);
    return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  };
  return "\uFEFF" + cols.map(esc).join(",") + "\r\n"
    + rows.map((r) => cols.map((c) => esc(r[c])).join(",")).join("\r\n") + "\r\n";
}

async function exportCsv(db) {
  const dir = path.join(ROOT, "飞书导入");
  await fs.mkdir(dir, { recursive: true });
  const tables = buildTables(db);
  for (const t of tables) {
    const file = path.join(dir, `${t.name}.csv`);
    await fs.writeFile(file, toCsv(t.rows), "utf8");
    console.log(`  ✓ ${path.relative(ROOT, file)}  ${t.rows.length} 行`);
  }
  const guide = `飞书导入说明
================

【最省事】导入 xlsx（一个文件 → 五张数据表）
  1. 打开飞书 → 云文档 → 新建「多维表格」；
  2. 点「导入」→ 选「本地文件」→ 选 走近国家-会议数据.xlsx；
  3. 勾选全部 5 个工作表（会议 / 会议原文 / 拆解与提炼 / 群体解读 / 近期关注），
     导入方式选「新建数据表」，完成；
  4. 建议把「日期」列格式改为「日期」，即可按时间排序、筛选、建视图。

【备选】逐个导入 CSV（如果 xlsx 导入不顺利）
  在多维表格里点「导入」→「CSV」→ 依次导入 会议.csv / 会议原文.csv /
  拆解与提炼.csv / 群体解读.csv / 近期关注.csv，每次都选「新建数据表」。

【全自动】用飞书开放平台接口直接建表并写入（需一次性建应用）
  1. 打开 https://open.feishu.cn/app → 创建企业自建应用；
  2. 「权限管理」开通：bitable:app（多维表格读写）、drive:drive（云空间）；
  3. 发布版本 → 管理员审核通过；
  4. 把 app_id / app_secret 填进 data/feishu.json，或在终端设置
     FEISHU_APP_ID / FEISHU_APP_SECRET；
  5. 运行： node tools/feishu.mjs --check    先验证凭据
           node tools/feishu.mjs --push     创建「走近国家 · 会议观察」多维表格并写入全部数据
     已有多维表格时： node tools/feishu.mjs --push --app-token <你的 app_token>

分类说明：类别列区分「中国共产党 / 政府」，层级列区分「中央 / 福建」，
可按这两列分组、筛选或建视图；「原文状态」标明全文 / 节选 / 仅链接。

导出时间：${todayISO()}
`;
  await fs.writeFile(path.join(dir, "导入说明.txt"), guide, "utf8");
  console.log(`  ✓ 飞书导入/导入说明.txt`);
}

/* ─────────── 飞书 API ─────────── */

async function loadCreds() {
  const file = (await readJSON(path.join(DATA, "feishu.json"), {})) || {};
  return {
    appId: process.env.FEISHU_APP_ID || file.app_id || "",
    appSecret: process.env.FEISHU_APP_SECRET || file.app_secret || "",
    appToken: arg("--app-token", "") || file.app_token || "",
    file
  };
}

async function api(token, method, url, body) {
  const res = await fetch(OPEN + url, {
    method,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      ...(token ? { Authorization: "Bearer " + token } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json;
  try { json = JSON.parse(text); } catch { json = { code: -1, msg: text.slice(0, 200) }; }
  if (!res.ok || (json.code !== 0 && json.code !== undefined)) {
    const err = new Error(`飞书接口返回 code=${json.code} msg=${json.msg || res.status}`);
    err.detail = json;
    throw err;
  }
  return json.data || json;
}

async function getToken(appId, appSecret) {
  const d = await api(null, "POST", "/auth/v3/tenant_access_token/internal", { app_id: appId, app_secret: appSecret });
  if (!d.tenant_access_token) throw new Error("没有拿到 tenant_access_token，请检查 app_id / app_secret");
  return d.tenant_access_token;
}

async function listTables(token, appToken) {
  const d = await api(token, "GET", `/bitable/v1/apps/${appToken}/tables?page_size=100`);
  return (d.items || []).map((t) => ({ id: t.table_id, name: t.name }));
}

async function createTable(token, appToken, name, firstField) {
  const d = await api(token, "POST", `/bitable/v1/apps/${appToken}/tables`, {
    table: { name, default_view_name: "表格", fields: [{ field_name: firstField, type: 1 }] }
  });
  return d.table_id;
}

async function listFields(token, appToken, tableId) {
  const d = await api(token, "GET", `/bitable/v1/apps/${appToken}/tables/${tableId}/fields?page_size=100`);
  return (d.items || []).map((f) => f.field_name);
}

async function addField(token, appToken, tableId, name) {
  await api(token, "POST", `/bitable/v1/apps/${appToken}/tables/${tableId}/fields`, {
    field_name: name, type: 1
  });
}

async function clearTable(token, appToken, tableId) {
  let total = 0;
  for (let guard = 0; guard < 200; guard++) {
    const d = await api(token, "GET", `/bitable/v1/apps/${appToken}/tables/${tableId}/records?page_size=500`);
    const ids = (d.items || []).map((r) => r.record_id);
    if (!ids.length) break;
    await api(token, "POST", `/bitable/v1/apps/${appToken}/tables/${tableId}/records/batch_delete`, { records: ids });
    total += ids.length;
    await new Promise((r) => setTimeout(r, 250));
  }
  return total;
}

async function pushRecords(token, appToken, tableId, rows) {
  let n = 0;
  for (let i = 0; i < rows.length; i += 200) {
    const chunk = rows.slice(i, i + 200);
    await api(token, "POST", `/bitable/v1/apps/${appToken}/tables/${tableId}/records/batch_create`, {
      records: chunk.map((r) => ({ fields: r }))
    });
    n += chunk.length;
    process.stdout.write(`    ${n}/${rows.length}\r`);
    await new Promise((r) => setTimeout(r, 300));
  }
  console.log(`    ${n}/${rows.length} 完成`);
  return n;
}

async function ensureFields(token, appToken, tableId, rows) {
  const want = Object.keys(rows[0] || {});
  const have = await listFields(token, appToken, tableId);
  const missing = want.filter((f) => !have.includes(f));
  for (const f of missing) { await addField(token, appToken, tableId, f); }
  if (missing.length) console.log(`    补建字段：${missing.join("、")}`);
}

async function push(db, creds) {
  const tables = buildTables(db).filter((t) => t.rows.length);
  if (!creds.appId || !creds.appSecret) {
    console.log("✖ 缺少 app_id / app_secret。");
    console.log("  在 data/feishu.json 里填 {\"app_id\":\"cli_xxx\",\"app_secret\":\"xxx\"}，");
    console.log("  或设置环境变量 FEISHU_APP_ID / FEISHU_APP_SECRET 后重试。");
    console.log("  只想先看效果：node tools/feishu.mjs --csv 导出 CSV，手动导入多维表格。");
    process.exitCode = 2;
    return;
  }

  console.log("① 获取 tenant_access_token …");
  const token = await getToken(creds.appId, creds.appSecret);
  console.log("   ✓ 成功");

  let appToken = creds.appToken;
  let url = "";
  if (!appToken) {
    console.log("② 创建多维表格 …");
    const d = await api(token, "POST", "/bitable/v1/apps", {
      name: `走近国家 · 会议观察（${todayISO()}）`,
      folder_token: arg("--folder", "") || undefined
    });
    appToken = d.app.app_token;
    url = d.app.url || "";
    console.log(`   ✓ app_token=${appToken}${url ? "\n   " + url : ""}`);
  } else {
    console.log(`② 使用已有表格 app_token=${appToken}`);
  }

  const existing = await listTables(token, appToken);
  for (const t of tables) {
    console.log(`③ 写入「${t.name}」（${t.rows.length} 行）…`);
    let tableId = existing.find((x) => x.name === t.name)?.id;
    if (!tableId) {
      tableId = await createTable(token, appToken, t.name, Object.keys(t.rows[0])[0]);
      console.log(`   新建数据表 ${tableId}`);
      existing.push({ id: tableId, name: t.name });
    }
    await ensureFields(token, appToken, tableId, t.rows);
    if (has("--reset")) {
      const n = await clearTable(token, appToken, tableId);
      console.log(`   已清空 ${n} 条旧记录`);
    }
    await pushRecords(token, appToken, tableId, t.rows);
  }

  const saved = { ...(await readJSON(path.join(DATA, "feishu.json"), {})), app_id: creds.appId, app_secret: creds.appSecret, app_token: appToken, pushed_at: new Date().toISOString() };
  await writeJSON(path.join(DATA, "feishu.json"), saved);
  console.log(`\n✓ 全部完成${url ? "\n  打开：" + url : ""}`);
  console.log("  凭据与 app_token 已存到 data/feishu.json（下次 --push 会直接复用这张表）。");
}

/* ─────────── 入口 ─────────── */

async function main() {
  const raw = await fs.readFile(path.join(DATA, "bundle.js"), "utf8");
  const data = JSON.parse(raw.slice(raw.indexOf("{"), raw.lastIndexOf(";")));

  if (has("--csv")) {
    console.log("导出飞书可导入的 CSV …");
    await exportCsv(data);
    console.log("\n完成：把 飞书导入/ 里的 CSV 逐个导入飞书多维表格即可（详见 导入说明.txt）。");
    return;
  }

  const tables = buildTables(data);
  if (has("--dry-run") || (!has("--push") && !has("--check"))) {
    console.log("将要写入飞书多维表格的内容：\n");
    for (const t of tables) {
      console.log(`▸ ${t.name}：${t.rows.length} 行，${Object.keys(t.rows[0] || {}).length} 列`);
      console.log("  列：" + Object.keys(t.rows[0] || {}).join(" / "));
      if (t.rows[0]) {
        const sample = Object.entries(t.rows[0]).slice(0, 4).map(([k, v]) => `${k}=${String(v).slice(0, 24)}`).join("；");
        console.log("  示例：" + sample);
      }
      console.log("");
    }
    console.log("加 --push 真正写入；加 --csv 先导出 CSV。");
    return;
  }

  if (has("--check")) {
    const creds = await loadCreds();
    if (!creds.appId) { console.log("✖ 没有配置 app_id / app_secret"); process.exitCode = 2; return; }
    const token = await getToken(creds.appId, creds.appSecret);
    console.log("✓ 凭据可用，tenant_access_token 已获取（长度 " + token.length + "）");
    return;
  }

  if (has("--push")) {
    const creds = await loadCreds();
    await push(data, creds);
  }
}

main().catch((e) => {
  console.error("✖ " + (e.message || e));
  if (e.detail) console.error(JSON.stringify(e.detail).slice(0, 500));
  process.exitCode = 1;
});
