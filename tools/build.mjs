/* 构建：合并会议数据 + 原文 + 拆解 + 群体解读 → data/bundle.js
   用法：node tools/build.mjs            （校验并打包）
        node tools/build.mjs --strict   （有警告也视为失败）
*/
import fs from "node:fs/promises";
import path from "node:path";
import { ROOT, DATA, readJSON, writeJSON, listFiles, normalizeMeeting, validateMeeting, todayISO, cleanTitle } from "./lib.mjs";

const STRICT = process.argv.includes("--strict");

function norm(s) {
  return String(s || "")
    .replace(/[（(]\s*\d{4}\s*[-年./]\s*\d{1,2}\s*[-月./]\s*\d{1,2}\s*日?\s*[）)]/g, "")
    .replace(/[\s《》〈〉“”"'·、,，。:：()（）\-—_]/g, "");
}

async function main() {
  const meetings = new Map();
  const errors = [];
  const warnings = [];

  /* 1. 主数据：data/meetings/*.json */
  for (const f of await listFiles(path.join(DATA, "meetings"), ".json")) {
    const raw = await readJSON(f, null);
    if (!raw) { errors.push(`${path.basename(f)}: JSON 解析失败`); continue; }
    const arr = Array.isArray(raw) ? raw : (raw.meetings || [raw]);
    for (const m of arr) {
      if (!m || !m.id) { errors.push(`${path.basename(f)}: 有条目缺少 id`); continue; }
      meetings.set(m.id, normalizeMeeting({ ...m, _src: path.basename(f) }));
    }
  }

  /* 2. 研究草稿：data/research/{party,gov,fujian}.json（同 id 以主数据为准） */
  let promoted = 0;
  for (const name of ["party", "gov", "fujian"]) {
    const raw = await readJSON(path.join(DATA, "research", `${name}.json`), null);
    if (!raw) continue;
    for (const m of (raw.meetings || [])) {
      if (!m || !m.id) continue;
      if (meetings.has(m.id)) continue;
      meetings.set(m.id, normalizeMeeting({ ...m, _src: `research/${name}.json` }));
      promoted++;
    }
  }

  /* 3. 群体解读：data/audiences.json  { "<id>": [{group, points}] } */
  const aud = (await readJSON(path.join(DATA, "audiences.json"), {})) || {};
  const audMap = aud.audiences || aud;
  for (const [id, list] of Object.entries(audMap)) {
    const m = meetings.get(id);
    if (!m) { warnings.push(`audiences.json 中的 ${id} 没有对应会议`); continue; }
    if (Array.isArray(list) && list.length) m.audiences = list;
  }

  /* 4. 拆解：data/research/analyses.json + data/analyses-manual.json */
  const analysisPool = [];
  const analysisFiles = (await listFiles(path.join(DATA, "research"), ".json"))
    .filter((f) => /^analyses.*\.json$/.test(path.basename(f)));
  for (const f of analysisFiles) {
    const raw = await readJSON(f, null);
    if (raw && Array.isArray(raw.analyses)) analysisPool.push(...raw.analyses);
  }
  let attached = 0, orphan = 0;
  const list = Array.from(meetings.values());
  const aliases = (await readJSON(path.join(DATA, "aliases.json"), {})) || {};
  for (const a of analysisPool) {
    let target = null;
    const hintRaw = a.meetingHint || "";
    const hm = /(\d{4})[-年./](\d{1,2})[-月./](\d{1,2})/.exec(hintRaw);
    const hintDate = hm ? `${hm[1]}-${String(hm[2]).padStart(2, "0")}-${String(hm[3]).padStart(2, "0")}` : "";
    const pick = (arr) => {
      if (!arr.length) return null;
      if (arr.length === 1) return arr[0];
      if (hintDate) { const byDate = arr.find((m) => m.startDate === hintDate); if (byDate) return byDate; }
      return arr[0];
    };
    if (a.meetingId && meetings.has(a.meetingId)) target = meetings.get(a.meetingId);
    if (!target && hintRaw) {
      const hint = norm(hintRaw);
      // ① 全称 / 简称精确匹配（同名多场时按 hint 里的日期消歧）
      target = pick(list.filter((m) => norm(m.title) === hint))
        || pick(list.filter((m) => norm(m.shortTitle) === hint));
      // ② 别名表精确匹配
      if (!target) {
        const aliasKey = Object.keys(aliases).find((k) => norm(k) === hint);
        if (aliasKey && meetings.has(aliases[aliasKey])) target = meetings.get(aliases[aliasKey]);
      }
      // ③ 模糊匹配（全称优先）
      if (!target) {
        target = pick(list.filter((m) => {
          const t = norm(m.title);
          return t && (t.includes(hint) || hint.includes(t));
        }));
      }
    }
    if (!target) { orphan++; warnings.push(`拆解未匹配到会议：${a.meetingHint || a.title}`); continue; }
    if (target.analyses.some(x => x.url === a.url)) continue;
    target.analyses.push({
      author: a.author || "未署名",
      platform: a.platform || "",
      publisher: a.publisher || "",
      title: a.title || "",
      url: a.url,
      publishedAt: a.publishedAt || "",
      kind: a.kind || "individual-blogger",
      takeaways: a.takeaways || [],
      quote: a.quote || ""
    });
    attached++;
  }

  /* 5. 原文：data/fulltext/<id>.txt */
  let withText = 0, chars = 0;
  for (const f of await listFiles(path.join(DATA, "fulltext"), ".txt")) {
    const id = path.basename(f, ".txt");
    const m = meetings.get(id);
    const text = (await fs.readFile(f, "utf8")).trim();
    if (!m) { warnings.push(`fulltext/${id}.txt 没有对应会议`); continue; }
    if (text.length < 200) { warnings.push(`fulltext/${id}.txt 太短，忽略`); continue; }
    const lines = text.split(/\r?\n/);
    if (lines[0] && lines[0].startsWith("# ")) lines[0] = "# " + m.title;
    else lines.unshift("# " + m.title, "");
    // 去掉网页里的图片说明与版式噪音
    const NOISE_LINE = /(网站标识码|ICP备|公网安备|主办：|承办：|温馨提示|OFD|扫码关注|为确保最佳浏览效果|废止，失效|class="fzwj"|^\s*1"?\s*$)/;
    const cleaned = lines.filter((ln, i) => {
      if (i === 0) return true;
      const t = ln.trim();
      if (!t) return true;
      if (/摄\s*$/.test(t) && t.length < 150) return false;
      if (NOISE_LINE.test(t)) return false;
      return true;
    });
    m.fullText = cleaned.join("\n").replace(/\n{3,}/g, "\n\n");
    m.fullTextStatus = m.fullTextStatus === "excerpt" ? "excerpt" : "verbatim";
    m.fullTextFetchedAt = (await fs.stat(f)).mtime.toISOString().slice(0, 10);
    withText++; chars += text.length;
  }

  /* 6. 链接核验结果：data/linkcheck.json */
  const lc = await readJSON(path.join(DATA, "linkcheck.json"), null);
  const lcMap = lc && lc.results ? lc.results : {};
  let checked = 0, ok = 0;
  for (const m of list) {
    for (const s of m.sources) {
      const r = lcMap[s.url];
      if (r) {
        // 连不上（status=0）只是这次没取到，不等于链接失效，标成“待核验”
        s.linkStatus = r.ok ? "ok" : (r.status >= 400 ? "dead" : "unverified");
        checked++; if (r.ok) ok++;
      } else s.linkStatus = "unverified";
    }
    for (const a of m.analyses) {
      const r = lcMap[a.url];
      if (r) {
        a.linkStatus = r.ok ? "ok" : (r.status >= 400 ? "dead" : "unverified");
        checked++; if (r.ok) ok++;
      } else a.linkStatus = "unverified";
    }
  }

  /* 7. 校验 */
  const seen = new Set();
  for (const m of list.sort((a, b) => (a.startDate < b.startDate ? 1 : -1))) {
    const { errs, warns } = validateMeeting(m, seen);
    seen.add(m.id);
    errs.forEach(e => errors.push(`${m.id}: ${e}`));
    warns.forEach(w => warnings.push(`${m.id}: ${w}`));
  }

  /* 8. 输出 */
  const finalList = list.sort((a, b) => (a.startDate < b.startDate ? 1 : a.startDate > b.startDate ? -1 : 0));
  finalList.forEach((m) => { m.pending = /^【待补写】/.test(m.summary || ""); });
  const pending = finalList.filter((m) => m.pending).length;

  /* 首次收录时间：记在 data/seen.json；本次构建新出现的记为「新」 */
  const seenPath = path.join(DATA, "seen.json");
  const seenMap = (await readJSON(seenPath, {})) || {};
  const nowISO = new Date().toISOString();
  const freshIds = [];
  for (const m of finalList) {
    if (!seenMap[m.id]) { seenMap[m.id] = nowISO; freshIds.push(m.id); }
    m.firstSeen = seenMap[m.id];
  }
  for (const m of finalList) m.isNew = freshIds.includes(m.id);
  let fresh = freshIds.length;
  await writeJSON(seenPath, seenMap);

  const pad2 = (n) => String(n).padStart(2, "0");
  const nowLocal = new Date();
  let updatedAt = nowISO;
  let updatedAtText = `${nowLocal.getFullYear()}-${pad2(nowLocal.getMonth() + 1)}-${pad2(nowLocal.getDate())} ${pad2(nowLocal.getHours())}:${pad2(nowLocal.getMinutes())}`;
  let generatedAt = todayISO();

  /* 内容指纹：内容没变就不改「更新时间」，避免每天产生一个只有时间戳的空提交 */
  const { createHash } = await import("node:crypto");
  const fingerprint = createHash("sha1").update(JSON.stringify({
    m: finalList.map((m) => [m.id, m.startDate, m.endDate, m.title, m.summary,
      (m.keyPoints || []).length, m.fullText ? m.fullText.length : 0,
      (m.analyses || []).length, (m.audiences || []).length]),
    v: { checked, ok }
  })).digest("hex");
  const statePath = path.join(DATA, "build-state.json");
  const prevState = await readJSON(statePath, null);
  if (prevState && prevState.fingerprint === fingerprint && prevState.updatedAt) {
    updatedAt = prevState.updatedAt;
    updatedAtText = prevState.updatedAtText;
    generatedAt = prevState.generatedAt || generatedAt;
    fresh = 0;
  }
  await writeJSON(statePath, { fingerprint, updatedAt, updatedAtText, generatedAt });

  /* 近期关注清单：标注是否已收录 */
  const wl = (await readJSON(path.join(DATA, "watchlist.json"), { items: [] })) || { items: [] };
  const loose = (s) => String(s || "").replace(/[\s（()）·、,，。:：\-—_]/g, "");
  const watchlist = (wl.items || []).map((it) => {
    const year = (/(20\d{2})/.exec(it.title) || [])[1] || "";
    const key = loose(it.title).replace(/20\d{2}年?/g, "");
    const covered = finalList.some((m) => {
      if (year && !m.startDate.startsWith(year)) return false;
      const t = loose(m.title), st = loose(m.shortTitle);
      return (key.length >= 4 && (t.includes(key) || st.includes(key)))
        || (t.length >= 6 && key.includes(t));
    });
    return { ...it, covered };
  });
  const meta = {
    generatedAt,
    updatedAt,
    updatedAtText,
    fresh,
    title: "走近国家",
    range: finalList.length ? { from: finalList[finalList.length - 1].startDate, to: finalList[0].startDate } : null,
    counts: {
      total: finalList.length,
      party: finalList.filter(m => m.category === "party").length,
      gov: finalList.filter(m => m.category === "gov").length,
      fujian: finalList.filter(m => m.level === "fujian").length,
      fullText: withText,
      fullTextChars: chars,
      analyses: finalList.reduce((s, m) => s + m.analyses.length, 0),
      audiences: finalList.reduce((s, m) => s + m.audiences.length, 0),
      pending
    },
    watchlist,
    updateLog: (await readJSON(path.join(DATA, "update-log.json"), { runs: [] })).runs?.slice(0, 8) || [],
    verify: { checked, ok, total: checked, checkedAt: lc ? lc.checkedAt : "", dead: checked - ok },
    policy: "地方会议仅收录福建省；原文按官方发布抓取；拆解标注出处；群体意义为非官方整理。"
  };

  const bundle = `/* 自动生成，请勿手改。生成时间 ${meta.generatedAt}；来源 data/ */
window.MEETING_DB = ${JSON.stringify({ meta, meetings: finalList }, null, 0)};
`;
  await fs.writeFile(path.join(DATA, "bundle.js"), bundle, "utf8");
  await writeJSON(path.join(DATA, "report.json"), { meta, errors, warnings, promoted, attached, orphan });

  console.log("─".repeat(56));
  console.log(`会议 ${meta.counts.total} 场  |  党 ${meta.counts.party}  政府 ${meta.counts.gov}  福建 ${meta.counts.fujian}`);
  console.log(`原文 ${meta.counts.fullText} 篇 / ${meta.counts.fullTextChars.toLocaleString()} 字  |  拆解 ${meta.counts.analyses} 篇  |  群体解读 ${meta.counts.audiences} 组`);
  console.log(`链接核验 ${meta.verify.ok}/${meta.verify.checked} 可访问（${meta.verify.checkedAt || "未运行"}）`);
  console.log(`研究草稿并入 ${promoted} 条；拆解挂载 ${attached} 条；未匹配 ${orphan} 条`);
  if (warnings.length) {
    console.log(`\n⚠ 警告 ${warnings.length} 条`);
    warnings.slice(0, 40).forEach(w => console.log("  · " + w));
    if (warnings.length > 40) console.log(`  … 其余见 data/report.json`);
  }
  if (errors.length) {
    console.log(`\n✖ 错误 ${errors.length} 条`);
    errors.forEach(e => console.log("  · " + e));
    process.exitCode = 1;
  } else if (STRICT && warnings.length) {
    process.exitCode = 1;
  } else {
    console.log("\n✓ 已生成 data/bundle.js");
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });
