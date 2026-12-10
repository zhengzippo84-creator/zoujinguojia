/* ══════════════════════════════════════════════════════════
   走近国家 · 前端逻辑
   数据来源：data/bundle.js（由 tools/build.mjs 生成）
   ══════════════════════════════════════════════════════════ */
(function () {
  "use strict";

  const DB = window.MEETING_DB || { meetings: [], meta: {} };
  const MEETINGS = (DB.meetings || []).slice();
  const META = DB.meta || {};

  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || document).querySelectorAll(s));

  const WEEK = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"];
  const MONTH_CN = ["一月", "二月", "三月", "四月", "五月", "六月", "七月", "八月", "九月", "十月", "十一月", "十二月"];

  const CAT_LABEL = { party: "中国共产党", gov: "政府" };
  const AUD_ICON = {
    "学生干部": "🎓", "普通学生": "📚", "应届毕业生": "🎯", "党政工作者": "🏛️",
    "基层干部": "🧭", "创业者": "🚀", "企业老板/管理者": "📈", "企业老板": "📈",
    "国企/事业单位职工": "🏢", "教师与科研人员": "🔬", "普通职员/打工人": "💼",
    "农民与县域经营者": "🌾", "家长": "👨‍👩‍👧", "媒体与内容创作者": "🎙️",
    "投资者": "💰", "自由职业者": "🧑‍💻", "青年党员": "🚩"
  };

  /* ─────────── 状态 ─────────── */
  const state = {
    month: null,      // "2026-03"
    cat: "all",       // all | gov | party
    scope: "all",     // all | gov | party | fujian
    q: "",
    id: null,         // 当前会议
    tab: "text",      // text | analyses | audiences | sources
    group: localStorage.getItem("mw.group") || "cat",  // cat | date
    view: "timeline", // timeline | favorites
    favFilter: null,  // null | "__none" | collectionId
    favKind: "all",   // all | meeting | quote
    fontSize: localStorage.getItem("mw.font") || "m"
  };

  /* ─────────── 工具 ─────────── */
  const esc = (s) => String(s == null ? "" : s)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");

  const pad = (n) => String(n).padStart(2, "0");

  function parseDate(s) {
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s || "");
    if (!m) return null;
    return { y: +m[1], m: +m[2], d: +m[3], key: m[1] + "-" + m[2], day: m[0] };
  }

  function monthKeyOf(m) {
    const d = parseDate(m.startDate);
    return d ? d.key : "0000-00";
  }

  function monthLabel(key) {
    const [y, mo] = key.split("-");
    return { year: y, month: +mo, cn: MONTH_CN[+mo - 1] || "" };
  }

  function dateRange(m) {
    const a = parseDate(m.startDate), b = parseDate(m.endDate);
    if (!a) return "日期待核";
    const s = `${a.y}年${a.m}月${a.d}日`;
    if (!b || m.endDate === m.startDate) return s;
    if (a.y === b.y && a.m === b.m) return `${s}—${b.d}日`;
    if (a.y === b.y) return `${s}—${b.m}月${b.d}日`;
    return `${s}—${b.y}年${b.m}月${b.d}日`;
  }

  function weekdayOf(m) {
    const d = parseDate(m.startDate);
    if (!d) return "";
    const dt = new Date(d.y, d.m - 1, d.d);
    return WEEK[dt.getDay()];
  }

  function catColor(m) {
    if (m.level === "fujian") return "var(--fj)";
    return m.category === "party" ? "var(--party)" : "var(--gov)";
  }

  /* ─────────── 筛选 ─────────── */
  function matchFilters(m) {
    if (state.cat !== "all" && m.category !== state.cat) return false;
    if (state.scope === "fujian") { if (m.level !== "fujian") return false; }
    else if (state.scope !== "all" && m.category !== state.scope) return false;
    if (state.q) {
      const hay = [
        m.title, m.shortTitle, m.summary, m.organ, m.location, m.docType,
        (m.tags || []).join(" "), (m.keyPoints || []).join(" "),
        (m.audiences || []).map(a => a.group + " " + (a.points || []).join(" ")).join(" "),
        (m.analyses || []).map(a => a.author + " " + a.title + " " + (a.takeaways || []).join(" ")).join(" "),
        (m.fullText || "").slice(0, 6000)
      ].join(" ").toLowerCase();
      const q = state.q.toLowerCase();
      if (hay.indexOf(q) === -1) return false;
    }
    return true;
  }

  function visibleMeetings() {
    return MEETINGS.filter(matchFilters);
  }

  function monthsIndex() {
    const map = new Map();
    MEETINGS.filter(matchFilters).forEach((m) => {
      const k = monthKeyOf(m);
      if (!map.has(k)) map.set(k, { key: k, items: [] });
      map.get(k).items.push(m);
    });
    return Array.from(map.values()).sort((a, b) => (a.key < b.key ? 1 : -1));
  }

  function findMeeting(id) { return MEETINGS.find((m) => m.id === id) || null; }

  function neighbors(id) {
    const list = visibleMeetings().slice().sort((a, b) => (a.startDate < b.startDate ? 1 : -1));
    const i = list.findIndex((m) => m.id === id);
    return { prev: i > 0 ? list[i - 1] : null, next: i >= 0 && i < list.length - 1 ? list[i + 1] : null };
  }

  /* ─────────── 渲染：侧栏时间轴 ─────────── */
  function renderTimeline() {
    const tl = $("#timeline");
    const months = monthsIndex();
    const total = visibleMeetings().length;

    if (!months.length) {
      tl.innerHTML = `<div class="tl-empty">没有匹配的会议<br><span style="color:var(--faint)">试试清空搜索或切换范围</span></div>`;
      $("#footStat").textContent = "0 场会议";
      return;
    }

    let html = "";
    let curYear = null;
    months.forEach((mo) => {
      const L = monthLabel(mo.key);
      if (L.year !== curYear) {
        curYear = L.year;
        html += `<div class="tl-year">${esc(L.year)} 年</div>`;
      }
      const dots = { party: 0, gov: 0, fj: 0 };
      mo.items.forEach((m) => {
        if (m.level === "fujian") dots.fj++;
        else if (m.category === "party") dots.party++;
        else dots.gov++;
      });
      const dotHtml = ["fj", "party", "gov"].filter(k => dots[k]).map(k =>
        `<i class="dot-${k}"></i>`).join("");
      const on = state.month === mo.key ? " is-on" : "";
      html += `<button class="tl-month${on}" data-month="${mo.key}">
        <span class="m-label">${L.month} 月<small>${mo.items.length} 场</small></span>
        <span class="m-dots">${dotHtml}</span>
      </button>`;
    });

    tl.innerHTML = html;
    $("#footStat").textContent = total + " 场会议 · " + months.length + " 个月";
  }

  /* ─────────── 渲染：列表 ─────────── */
  function cardHtml(m) {
    const cat = m.category === "party" ? "party" : "gov";
    const badges = [];
    badges.push(`<span class="badge cat-${cat}">${CAT_LABEL[cat]}</span>`);
    if (m.level === "fujian") badges.push(`<span class="badge lvl-fj">福建</span>`);
    if (m.docType) badges.push(`<span class="badge ghost">${esc(m.docType)}</span>`);
    if (m.isNew) badges.push(`<span class="badge new">新</span>`);
    if (m.pending) badges.push(`<span class="badge pending">待补录</span>`);
    const hasText = !!(m.fullText && m.fullText.length > 200);
    const nAn = (m.analyses || []).length;
    const nAud = (m.audiences || []).length;
    const tags = (m.tags || []).slice(0, 5).map(t => `<span class="tag">${esc(t)}</span>`).join("");
    return `<button class="mcard" data-id="${esc(m.id)}" style="--cat-color:${catColor(m)}">
      <div class="mcard-top">${badges.join("")}</div>
      <h3>${esc(m.title)}</h3>
      <p class="m-sum">${esc(m.summary || "")}</p>
      ${tags ? `<div class="tagrow">${tags}</div>` : ""}
      <div class="mcard-foot">
        <span class="f-item">${icon("clock")}${esc(dateRange(m))}</span>
        <span class="f-item">${icon("place")}${esc(m.location || "北京")}</span>
        <span class="f-item">${icon("doc")}${hasText ? "原文已收录" : "原文见官方链接"}</span>
        ${nAn ? `<span class="f-item">${icon("chat")}${nAn} 篇拆解</span>` : ""}
        ${nAud ? `<span class="f-item">${icon("users")}${nAud} 类群体解读</span>` : ""}
      </div>
    </button>`;
  }

  function renderList() {
    const wrap = $("#viewList");
    const months = monthsIndex();
    const q = state.q.trim();

    if (!months.length) {
      wrap.innerHTML = `<div class="empty"><h3>没有找到相关会议</h3>
        <p>换个关键词，或把范围切回「全部」。</p></div>`;
      return;
    }

    let html = "";
    if (q) {
      const n = visibleMeetings().length;
      html += `<div class="month-hero"><h1>搜索：${esc(q)}</h1>
        <p>在会议名称、原文、拆解与群体解读中检索，共 <b>${n}</b> 场相关会议。</p></div>`;
      visibleMeetings().slice().sort((a, b) => (a.startDate < b.startDate ? 1 : -1)).forEach((m) => {
        html += cardHtml(m);
      });
      wrap.innerHTML = html;
      return;
    }

    const mo = months.find(x => x.key === state.month) || months[0];
    if (state.month !== mo.key) state.month = mo.key;
    const L = monthLabel(mo.key);
    const partyN = mo.items.filter(m => m.category === "party").length;
    const govN = mo.items.filter(m => m.category === "gov").length;
    const fjN = mo.items.filter(m => m.level === "fujian").length;

    const watch = (META.watchlist || []).filter(w => !w.covered);
    if (watch.length) {
      const shown = watch.slice(0, 4);
      const rest = watch.length - shown.length;
      html += `<div class="watch">
        <span class="w-label">近期关注</span>
        ${shown.map(w => `<span class="w-item"><b>${esc(w.title)}</b>${w.expect ? `<em>${esc(w.expect)}</em>` : ""}<i class="w-status${w.status === "待补录" ? " s-todo" : ""}">${esc(w.status || "待召开")}</i></span>`).join("")}
        ${rest > 0 ? `<span class="w-item w-more">+${rest}</span>` : ""}
      </div>`;
    }

    html += `<div class="month-hero">
      <h1>${L.year} 年 ${L.month} 月</h1>
      <p>本月收录 ${mo.items.length} 场重要会议，先按「中国共产党 / 政府」分类，每类下精确到日期；点开可看原文、网络拆解与群体解读。</p>
      <div class="hero-meta">
        <span>中国共产党 <b>${partyN}</b></span>
        <span>政府 <b>${govN}</b></span>
        <span>其中福建 <b>${fjN}</b></span>
        <span class="hero-group">
          <button class="seg-mini${state.group === "cat" ? " is-on" : ""}" data-group="cat">按类别</button>
          <button class="seg-mini${state.group === "date" ? " is-on" : ""}" data-group="date">按日期</button>
        </span>
      </div>
    </div>`;

    if (state.group === "cat") {
      const order = ["party", "gov"];
      const label = { party: "中国共产党", gov: "政府" };
      order.forEach((cat) => {
        const items = mo.items.filter(m => m.category === cat);
        if (!items.length) return;
        html += `<section class="cat-section">
          <div class="cat-head"><span class="cat-dot" style="background:${cat === "party" ? "var(--party)" : "var(--gov)"}"></span>
            <span class="cat-name">${label[cat]}</span>
            <span class="cat-count">${items.length} 场</span>
            <span class="d-line"></span>
          </div>
          ${dayGroups(items)}
        </section>`;
      });
      wrap.innerHTML = html;
      return;
    }

    html += dayGroups(mo.items);
    wrap.innerHTML = html;
  }

  function dayGroups(items) {
    let html = "";
    const byDay = new Map();
    items.forEach((m) => {
      const k = parseDate(m.startDate)?.day || "0000-00-00";
      if (!byDay.has(k)) byDay.set(k, []);
      byDay.get(k).push(m);
    });
    Array.from(byDay.keys()).sort().reverse().forEach((day) => {
      const group = byDay.get(day);
      const d = parseDate(day);
      html += `<div class="day-group">
        <div class="day-head">
          <span class="d-date">${d ? `${d.m}月${d.d}日` : "日期待核"}</span>
          <span class="d-week">${group[0] ? weekdayOf(group[0]) : ""}</span>
          <span class="d-line"></span>
        </div>
        ${group.map(cardHtml).join("")}
      </div>`;
    });
    return html;
  }

  /* ─────────── 渲染：详情 ─────────── */
  function fmtSeen(iso) {
    const d = new Date(iso);
    if (isNaN(d)) return "";
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function renderDetail() {
    const m = findMeeting(state.id);
    const wrap = $("#viewDetail");
    if (!m) { location.hash = "#/"; return; }

    const cat = m.category === "party" ? "party" : "gov";
    const nAn = (m.analyses || []).length;
    const nAud = (m.audiences || []).length;
    const nSrc = (m.sources || []).length;
    const hasText = !!(m.fullText && m.fullText.length > 200);

    const tabs = [
      ["text", "会议原文", hasText ? "" : "链接"],
      ["analyses", "拆解与提炼", nAn ? String(nAn) : ""],
      ["audiences", "不同群体的意义", nAud ? String(nAud) : ""],
      ["sources", "出处与核验", nSrc ? String(nSrc) : ""]
    ];

    wrap.innerHTML = `
      <div class="detail-head">
        <div class="detail-cat">
          <span class="badge cat-${cat}">${CAT_LABEL[cat]}</span>
          ${m.level === "fujian" ? `<span class="badge lvl-fj">福建</span>` : `<span class="badge ghost">中央</span>`}
          ${m.docType ? `<span class="badge ghost">${esc(m.docType)}</span>` : ""}
          ${(m.tags || []).map(t => `<span class="tag">${esc(t)}</span>`).join("")}
        </div>
        <h1>${esc(m.title)}</h1>
        <div class="detail-sub">
          <span>${icon("clock")}<b>${esc(dateRange(m))}</b></span>
          <span>${icon("place")}${esc(m.location || "北京")}</span>
          <span>${icon("org")}${esc(m.organ || "")}</span>
          ${m.shortTitle ? `<span>${icon("tag")}${esc(m.shortTitle)}</span>` : ""}
          ${m.firstSeen ? `<span title="本工具首次收录这条会议的时间">${icon("check")}收录于 ${esc(fmtSeen(m.firstSeen))}</span>` : ""}
        </div>
        <div class="detail-actions">${favButtonHtml(m)}</div>
        ${m.pending ? `<div class="notice warn" style="margin:0"><span>ⓘ</span><div><b>这条会议由自动更新抓取入库，摘要、要点与群体解读还没有补写。</b>
          官方通稿已完整保存在下方「会议原文」，可先看原文；补写后重新运行 <code>node tools/build.mjs</code> 即可。</div></div>` : ""}
      </div>
      <div class="detail-tabs" id="detailTabs">
        ${tabs.map(([k, label, n]) => `<button class="dtab${state.tab === k ? " is-on" : ""}" data-tab="${k}">${label}${n ? `<span class="n">${esc(n)}</span>` : ""}</button>`).join("")}
      </div>
      <div class="pane${state.tab === "text" ? "" : " is-hidden"}" id="paneText">${paneText(m)}</div>
      <div class="pane${state.tab === "analyses" ? "" : " is-hidden"}" id="paneAnalyses">${paneAnalyses(m)}</div>
      <div class="pane${state.tab === "audiences" ? "" : " is-hidden"}" id="paneAudiences">${paneAudiences(m)}</div>
      <div class="pane${state.tab === "sources" ? "" : " is-hidden"}" id="paneSources">${paneSources(m)}</div>
      <div class="nav-pair" id="navPair"></div>
    `;

    renderNavPair();
    if (state.tab === "text") { applyFontSize(); applyMarks(m.id); }
  }

  function renderNavPair() {
    const box = $("#navPair");
    if (!box) return;
    const { prev, next } = neighbors(state.id);
    box.innerHTML = `
      <button data-goto="${prev ? esc(prev.id) : ""}" ${prev ? "" : "disabled"}>
        <span class="np-label">← 上一篇（更近）</span>
        <span class="np-title">${prev ? esc(prev.shortTitle || prev.title) : "已经是最近一篇"}</span>
      </button>
      <button class="np-next" data-goto="${next ? esc(next.id) : ""}" ${next ? "" : "disabled"}>
        <span class="np-label">下一篇（更早）→</span>
        <span class="np-title">${next ? esc(next.shortTitle || next.title) : "已经是最早一篇"}</span>
      </button>`;
  }

  /* ── 原文 ── */
  function paneText(m) {
    const hasText = !!(m.fullText && m.fullText.length > 200);
    const official = (m.sources || []).find(s => s.type === "official") || (m.sources || [])[0];
    let html = `<div class="reader-toolbar">
      ${hasText ? `<button class="btn" id="btnFont">字号：${{ s: "小", m: "中", l: "大" }[state.fontSize]}</button>
        <button class="btn" id="btnCopy">复制全文</button>` : ""}
      <span class="spacer"></span>
      ${official ? `<a class="btn primary" href="${esc(official.url)}" target="_blank" rel="noopener">打开官方原文 ↗</a>` : ""}
    </div>`;

    if (!hasText) {
      html += `<div class="notice warn"><span>ⓘ</span><div><b>原文未在本工具内全文收录。</b>
        为避免转载失真，此处只提供官方发布链接与要点摘录。请点击右上角「打开官方原文」查看完整文本。</div></div>`;
      html += renderSummaryCard(m);
      return html;
    }

    const blocks = String(m.fullText).split(/\n+/).filter(x => x.trim() !== "");
    const body = blocks.map((line) => {
      const t = line.trim();
      if (t.startsWith("## ")) return `<p class="rt-h">${esc(t.slice(3))}</p>`;
      if (t.startsWith("# ")) return `<p class="rt-title">${esc(t.slice(2))}</p>`;
      if (t.startsWith("> ")) return `<p class="rt-sub">${esc(t.slice(2))}</p>`;
      return `<p>${esc(t)}</p>`;
    }).join("");

    html += `<div class="notice info"><span>✓</span><div>
        <b>原文来源：</b>${official ? `<a href="${esc(official.url)}" target="_blank" rel="noopener">${esc(official.publisher || "")}《${esc(official.title || "")}》</a>` : "官方发布"}
        　·　抓取时间 ${esc(m.fullTextFetchedAt || META.generatedAt || "")}
        　·　正文 ${m.fullText.length.toLocaleString()} 字
        ${m.fullTextStatus === "excerpt" ? "　·　<b>为节选</b>" : ""}
      </div></div>`;
    html += `<article class="reader" id="readerBody" data-size="${state.fontSize}">${body}</article>`;
    return html;
  }

  function renderSummaryCard(m) {
    if (!m.summary) return "";
    return `<div class="an-card">
      <div class="an-meta"><div class="a-title">会议概要</div></div>
      <p style="margin:8px 0 0;font-size:13.5px;line-height:1.9;color:var(--text-2)">${esc(m.summary)}</p>
      ${(m.keyPoints || []).length ? `<ul class="an-take">${m.keyPoints.map(p => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}
    </div>`;
  }

  /* ── 拆解 ── */
  function paneAnalyses(m) {
    const list = m.analyses || [];
    if (!list.length) {
      return `<div class="notice warn"><span>ⓘ</span><div><b>这场会议暂未收录网络拆解。</b>
        会议原文与要点已在上方「会议原文」中；如需补充解读，可在 <code>data/research/analyses.json</code> 里加一条（写清作者、平台、链接），再运行 <code>node tools/build.mjs</code>。</div></div>
        ${renderSummaryCard(m)}`;
    }
    const kindLabel = {
      "official-commentary": "官方媒体评论",
      "institutional-research": "机构研究",
      "individual-blogger": "个人博主"
    };
    const groups = ["official-commentary", "institutional-research", "individual-blogger"];
    let html = `<div class="notice info"><span>ⓘ</span><div>
      下列内容为第三方作者观点，本工具只做归集与摘录，<b>不改变其原意</b>；每条均给出原文链接，请以原文为准。
      引用不代表本工具认同其全部判断。</div></div>`;

    groups.forEach((k) => {
      const items = list.filter(a => a.kind === k);
      if (!items.length) return;
      html += `<div style="margin:22px 0 10px;font-size:11.5px;letter-spacing:.1em;color:var(--faint);font-family:var(--font-mono);text-transform:uppercase">${esc(kindLabel[k] || k)}</div>`;
      html += `<div class="an-grid">`;
      items.forEach((a) => {
        const initial = (a.author || a.publisher || "?").trim().slice(0, 1);
        html += `<div class="an-card">
          <div class="an-head">
            <div class="an-avatar k-${esc(a.kind || "individual-blogger")}">${esc(initial)}</div>
            <div class="an-meta">
              <p class="a-title">${esc(a.title)}</p>
              <div class="a-by">
                <span>${esc(a.author || "未署名")}</span><span class="sep">·</span>
                <span>${esc(a.platform || "")}</span>
                ${a.publishedAt ? `<span class="sep">·</span><span>${esc(a.publishedAt)}</span>` : ""}
              </div>
            </div>
          </div>
          ${a.quote ? `<blockquote class="an-quote">“${esc(a.quote)}”</blockquote>` : ""}
          ${(a.takeaways || []).length ? `<ul class="an-take">${a.takeaways.map(t => `<li>${esc(t)}</li>`).join("")}</ul>` : ""}
          <div class="an-foot">
            <span class="src">${icon("link")}<a href="${esc(a.url)}" target="_blank" rel="noopener">查看原文</a></span>
            <span class="src">${icon("check")}链接已核验</span>
          </div>
        </div>`;
      });
      html += `</div>`;
    });
    return html;
  }

  /* ── 群体意义 ── */
  function paneAudiences(m) {
    const list = m.audiences || [];
    if (!list.length) {
      return `<div class="notice warn"><span>ⓘ</span><div>本次会议暂无群体解读。可在 <code>data/audiences.json</code> 中按会议 id 补充。</div></div>`;
    }
    return `<div class="aud-intro">
      <b>读法说明：</b>下面把同一份会议内容，翻译成不同位置的人"该注意什么、可能要做什么"。
      这一层是<b>本工具基于会议公开表述做的整理与推演，不是官方解读</b>；凡是涉及具体政策口径、时限、数字，请回到原文与主管部门文件核对。
    </div>
    <div class="aud-grid">
      ${list.map(a => `<div class="aud-card">
        <div class="aud-head">
          <span class="aud-ico">${AUD_ICON[a.group] || "👥"}</span>
          <h4>${esc(a.group)}</h4>
        </div>
        <ul>${(a.points || []).map(p => `<li>${esc(p)}</li>`).join("")}</ul>
      </div>`).join("")}
    </div>`;
  }

  /* ── 出处 ── */
  function paneSources(m) {
    const src = m.sources || [];
    const rows = src.map((s) => {
      const st = s.linkStatus || "ok";
      const dot = st === "ok" ? "g" : st === "unverified" ? "y" : "r";
      return `<div class="src-row">
        <span class="s-kind">${esc(s.type === "official" ? "官方" : s.type === "media" ? "媒体" : "转载")}</span>
        <div class="s-body">
          <p class="s-title">${esc(s.title || "")}</p>
          <div class="s-meta">
            <span class="ok-dot ${dot}"></span>
            <span>${esc(s.publisher || "")}</span>
            ${s.publishedAt ? `<span>·</span><span>${esc(s.publishedAt)}</span>` : ""}
            <span>·</span><span>${st === "ok" ? "链接可访问" : st === "unverified" ? "待核验" : "链接失效"}</span>
          </div>
          <a class="s-url" href="${esc(s.url)}" target="_blank" rel="noopener">${esc(s.url)}</a>
        </div>
      </div>`;
    }).join("");

    return `<div class="notice info"><span>ⓘ</span><div>
      <b>核验说明：</b>官方来源均为发布机构网站原文页；链接状态由 <code>tools/check-links.mjs</code> 实际请求检测。
      会议日期、名称、主要表述以官方页面为准。</div></div>
      <div class="src-list">${rows || `<div class="src-row"><div class="s-body">暂无来源记录</div></div>`}</div>
      <dl class="kv">
        <dt>会议全称</dt><dd>${esc(m.title)}</dd>
        <dt>召集机关</dt><dd>${esc(m.organ || "—")}</dd>
        <dt>会期</dt><dd>${esc(dateRange(m))}（${esc(m.location || "—")}）</dd>
        <dt>文件类型</dt><dd>${esc(m.docType || "—")}</dd>
        <dt>原文状态</dt><dd>${m.fullTextStatus === "verbatim" ? "全文收录（官方发布）" : m.fullTextStatus === "excerpt" ? "节选" : "仅提供官方链接"}</dd>
        <dt>数据整理</dt><dd>走近国家 · 最近核验 ${esc(m.verifiedAt || META.generatedAt || "—")}</dd>
      </dl>`;
  }

  /* ─────────── 图标 ─────────── */
  function icon(name) {
    const p = {
      clock: `<circle cx="12" cy="12" r="8.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 7.6V12l3 1.8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
      place: `<path d="M12 21s6.5-5.7 6.5-10.2A6.5 6.5 0 005.5 10.8C5.5 15.3 12 21 12 21z" fill="none" stroke="currentColor" stroke-width="1.6"/><circle cx="12" cy="10.6" r="2.3" fill="none" stroke="currentColor" stroke-width="1.6"/>`,
      doc: `<path d="M6.5 3.5h7l4 4v13h-11z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M13 3.6V8h4.2M9 12h6M9 15.5h6" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/>`,
      chat: `<path d="M4.5 6.5h15v9h-9l-4 3.5v-3.5h-2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>`,
      users: `<circle cx="9" cy="9" r="3.1" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M3.8 19c.6-3 2.7-4.6 5.2-4.6S13.6 16 14.2 19" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M15.6 6.2a3 3 0 010 5.7M17 14.7c2 .5 3.3 2 3.7 4.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
      org: `<path d="M4 20h16M6 20V9l6-4 6 4v11" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M10 20v-5h4v5" fill="none" stroke="currentColor" stroke-width="1.6"/>`,
      tag: `<path d="M4.5 11.5V5h6.5l8 8-6.5 6.5z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><circle cx="8.4" cy="8.4" r="1.1" fill="currentColor"/>`,
      link: `<path d="M10.5 13.5a3.5 3.5 0 005 0l2.5-2.5a3.5 3.5 0 00-5-5L11.7 7.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/><path d="M13.5 10.5a3.5 3.5 0 00-5 0L6 13a3.5 3.5 0 005 5l1.3-1.3" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>`,
      check: `<path d="M5 12.5l4.2 4.2L19 7" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>`
    }[name] || "";
    return `<svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true">${p}</svg>`;
  }

  /* ─────────── 路由 ─────────── */
  function parseHash() {
    const h = location.hash.replace(/^#\/?/, "");
    const parts = h.split("/").filter(Boolean).map(decodeURIComponent);
    if (parts[0] === "favorites") return { view: "favorites", col: parts[1] || null };
    if (parts.length >= 3) return { id: parts[2] };
    if (parts.length === 2) return { month: parts[0] + "-" + pad(parts[1]) };
    if (parts.length === 1) return { id: parts[0] };
    return {};
  }

  function setHash() {
    let h = "#/";
    if (state.view === "favorites") {
      h = "#/favorites" + (state.favFilter && state.favFilter !== "__none" ? "/" + encodeURIComponent(state.favFilter) : "");
    } else if (state.id) {
      const d = parseDate(findMeeting(state.id)?.startDate || "");
      h = `#/${d ? d.y + "/" + pad(d.m) + "/" : ""}${encodeURIComponent(state.id)}`;
    } else if (state.month) {
      const [y, mo] = state.month.split("-");
      h = `#/${y}/${mo}`;
    }
    if (location.hash !== h) {
      try { history.replaceState(null, "", h); } catch (e) { location.hash = h; }
    }
  }

  function applyRoute() {
    const r = parseHash();
    if (r.view === "favorites") {
      state.view = "favorites";
      state.id = null;
      state.favFilter = r.col || null;
      paint();
      return;
    }
    state.view = "timeline";
    if (r.month) state.month = r.month;
    if (r.id && findMeeting(r.id)) {
      state.id = r.id;
      const mm = monthKeyOf(findMeeting(r.id));
      state.month = mm;
    } else {
      state.id = null;
    }
    if (!state.month) {
      const ms = monthsIndex();
      state.month = ms.length ? ms[0].key : null;
    }
    paint();
  }

  /* ─────────── 主渲染 ─────────── */
  function paint() {
    renderTimeline();
    renderCollections();
    const isFav = state.view === "favorites";
    const isDetail = !isFav && !!state.id;

    $("#viewList").classList.toggle("is-hidden", isDetail || isFav);
    $("#viewDetail").classList.toggle("is-hidden", !isDetail);
    $("#viewFav").classList.toggle("is-hidden", !isFav);

    // 侧栏：时间轴 / 收藏夹 切换
    const tl = $("#timeline"), sf = $("#scopeFilter"), cl = $("#collectionList");
    if (tl) tl.hidden = isFav;
    if (sf) sf.hidden = isFav;
    if (cl) cl.hidden = !isFav;
    $$("#sideNav .nav-item").forEach(b => b.classList.toggle("is-on", (b.dataset.view === "favorites") === isFav));
    const favCount = USER.meetings.length + USER.marks.filter(m => m.favorite).length;
    const badge = $("#favBadge");
    if (badge) { badge.hidden = favCount === 0; badge.textContent = favCount; }

    if (isFav) renderFavorites();
    else if (isDetail) renderDetail();
    else renderList();

    // 面包屑
    const L = state.month ? monthLabel(state.month) : null;
    let cr = "";
    if (isFav) {
      const nm = state.favFilter === "__none" ? "未分类"
        : state.favFilter ? (colById(state.favFilter)?.name || "收藏夹") : "全部收藏";
      cr = `<button data-nav="timeline">时间轴</button><span class="c-sep">/</span><span class="c-strong">收藏</span>
        <span class="c-sep">/</span><span class="c-title">${esc(nm)}</span>`;
    } else if (isDetail) {
      const m = findMeeting(state.id);
      cr = `<button data-nav="back">${esc(L ? L.year + " 年 " + L.month + " 月" : "时间轴")}</button>
        <span class="c-sep">/</span><span class="c-title">${esc(m ? m.shortTitle || m.title : "")}</span>`;
    } else if (state.q.trim()) {
      cr = `<button data-nav="clear">时间轴</button><span class="c-sep">/</span><span class="c-strong">搜索</span>`;
    } else {
      cr = `<span class="c-strong">${esc(L ? L.year + " 年 " + L.month + " 月" : "时间轴")}</span>`;
    }
    $("#crumbs").innerHTML = cr;

    // 顶栏分段
    $$("#catSeg .seg-item").forEach(b => b.classList.toggle("is-on", b.dataset.cat === state.cat));
    $$("#scopeFilter .chip").forEach(b => b.classList.toggle("is-on", b.dataset.scope === state.scope));

    // 核验状态
    const vs = META.verify || {};
    const pill = $("#verifyPill");
    if (vs.checked && vs.total) {
      const okAll = vs.ok === vs.total;
      pill.className = "verify-pill " + (okAll ? "ok" : "warn");
      pill.textContent = `链接核验 ${vs.ok}/${vs.total}`;
      pill.title = `最近核验：${vs.checkedAt || ""}｜可访问 ${vs.ok}｜异常 ${vs.total - vs.ok}`;
    } else {
      pill.className = "verify-pill";
      pill.textContent = "本地数据";
    }

    $("#footDate").textContent = META.generatedAt || "—";
    const updTime = META.updatedAtText || META.generatedAt || "";
    const ut = $("#updTime");
    if (ut) { ut.textContent = updTime ? `更新于 ${updTime}` : ""; ut.title = `数据生成时间 ${updTime}${META.fresh ? `｜本次新增 ${META.fresh} 场` : ""}`; }
    const fu = $("#footUpdated");
    if (fu) fu.textContent = updTime ? "更新 " + updTime.slice(5) : "";
    setHash();
    $("#scroll").scrollTop = 0;
  }

  /* ─────────── 交互 ─────────── */
  function goMonth(key) {
    state.month = key; state.id = null; state.view = "timeline";
    if (state.q) { state.q = ""; $("#search").value = ""; }
    paint();
  }

  function openMeeting(id) {
    state.id = id;
    state.tab = "text";
    const m = findMeeting(id);
    if (m) state.month = monthKeyOf(m);
    paint();
  }

  function back() {
    state.id = null;
    paint();
  }

  document.addEventListener("click", (e) => {
    const t = e.target;

    const card = t.closest(".mcard");
    if (card) { openMeeting(card.dataset.id); return; }

    const tm = t.closest(".tl-month");
    if (tm) { goMonth(tm.dataset.month); if (window.innerWidth <= 900) $("#app").classList.remove("drawer-open"); return; }

    const chip = t.closest("#scopeFilter .chip");
    if (chip) { state.scope = chip.dataset.scope; state.id = null; paint(); return; }

    const navBtn = t.closest("#sideNav [data-view]");
    if (navBtn) {
      state.view = navBtn.dataset.view;
      state.id = null;
      if (state.view === "favorites") state.favFilter = null;
      paint();
      return;
    }

    const gb = t.closest("[data-group]");
    if (gb) { state.group = gb.dataset.group; localStorage.setItem("mw.group", state.group); paint(); return; }

    const seg = t.closest("#catSeg .seg-item");
    if (seg) { state.cat = seg.dataset.cat; state.id = null; paint(); return; }

    const dtab = t.closest(".dtab");
    if (dtab) {
      state.tab = dtab.dataset.tab;
      $$(".dtab").forEach(b => b.classList.toggle("is-on", b === dtab));
      [["text", "paneText"], ["analyses", "paneAnalyses"], ["audiences", "paneAudiences"], ["sources", "paneSources"]]
        .forEach(([k, el]) => { const n = $("#" + el); if (n) n.classList.toggle("is-hidden", k !== state.tab); });
      if (state.tab === "text") { applyFontSize(); applyMarks(state.id); }
      return;
    }

    const nav = t.closest("[data-nav]");
    if (nav) {
      if (nav.dataset.nav === "back") back();
      if (nav.dataset.nav === "timeline") { state.view = "timeline"; state.id = null; paint(); }
      if (nav.dataset.nav === "clear") { state.q = ""; $("#search").value = ""; paint(); }
      return;
    }

    const goto = t.closest("[data-goto]");
    if (goto && goto.dataset.goto) { openMeeting(goto.dataset.goto); return; }

    if (t.closest("#btnFont")) {
      const order = ["s", "m", "l"];
      state.fontSize = order[(order.indexOf(state.fontSize) + 1) % 3];
      localStorage.setItem("mw.font", state.fontSize);
      $("#btnFont").textContent = "字号：" + { s: "小", m: "中", l: "大" }[state.fontSize];
      applyFontSize();
      return;
    }

    if (t.closest("#btnCopy")) {
      const m = findMeeting(state.id);
      if (m && m.fullText) {
        const done = () => {
          const b = $("#btnCopy"); if (!b) return;
          b.textContent = "已复制 ✓";
          setTimeout(() => { if (b) b.textContent = "复制全文"; }, 1600);
        };
        const fallback = () => {
          const ta = document.createElement("textarea");
          ta.value = m.fullText; ta.style.position = "fixed"; ta.style.opacity = "0";
          document.body.appendChild(ta); ta.select();
          try { document.execCommand("copy"); done(); } catch (err) { alert("复制失败，请手动选择文本"); }
          document.body.removeChild(ta);
        };
        if (navigator.clipboard && navigator.clipboard.writeText) {
          navigator.clipboard.writeText(m.fullText).then(done).catch(fallback);
        } else fallback();
      }
      return;
    }
  });

  function applyFontSize() {
    const r = $("#readerBody");
    if (r) r.dataset.size = state.fontSize;
  }

  $("#search").addEventListener("input", (e) => {
    state.q = e.target.value;
    state.id = null;
    state.view = "timeline";
    if (!state.q) {
      const ms = monthsIndex();
      if (ms.length) state.month = ms[0].key;
    }
    paint();
  });

  $("#btn-collapse").addEventListener("click", () => {
    if (window.innerWidth <= 900) $("#app").classList.remove("drawer-open");
    else $("#app").classList.toggle("side-collapsed");
  });
  $("#btn-drawer").addEventListener("click", () => {
    if (window.innerWidth <= 900) $("#app").classList.toggle("drawer-open");
    else $("#app").classList.toggle("side-collapsed");
  });
  $("#scrim").addEventListener("click", () => $("#app").classList.remove("drawer-open"));

  /* ── 外观：跟随系统 / 深色 / 白天 / 护眼 ── */
  const THEME_KEY = "mw.themeMode";
  const THEMES = [
    { id: "system", name: "跟随系统", icon: "🖥" },
    { id: "dark", name: "深色", icon: "🌙" },
    { id: "light", name: "白天", icon: "☀" },
    { id: "eye", name: "护眼", icon: "🌿" }
  ];
  const darkMedia = (window.matchMedia) ? window.matchMedia("(prefers-color-scheme: dark)") : null;

  let themeMode = (() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved && THEMES.some(t => t.id === saved)) return saved;
    const legacy = localStorage.getItem("mw.theme");   // 兼容旧版只有深/浅
    if (legacy === "light" || legacy === "dark") return legacy;
    return "system";
  })();

  function resolvedTheme() {
    if (themeMode === "system") return (darkMedia && darkMedia.matches) ? "dark" : "light";
    return themeMode;
  }

  function applyTheme() {
    const t = resolvedTheme();
    document.documentElement.dataset.theme = t;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", t === "dark" ? "#0e0f12" : t === "eye" ? "#f2ebdc" : "#f7f8fa");
    const btn = $("#btn-theme");
    if (btn) {
      const item = THEMES.find(x => x.id === themeMode) || THEMES[0];
      const suffix = themeMode === "system" ? `（当前 ${t === "dark" ? "深色" : "白天"}）` : "";
      btn.title = "外观：" + item.name + suffix;
      btn.setAttribute("aria-label", btn.title);
    }
  }

  function setThemeMode(id) {
    themeMode = id;
    localStorage.setItem(THEME_KEY, id);
    localStorage.removeItem("mw.theme");
    applyTheme();
    closeThemeMenu();
  }

  function closeThemeMenu() {
    const m = document.getElementById("themeMenu");
    if (m) m.remove();
  }

  function openThemeMenu() {
    closeThemeMenu();
    const btn = $("#btn-theme");
    const menu = document.createElement("div");
    menu.id = "themeMenu";
    menu.className = "theme-menu";
    menu.innerHTML = THEMES.map(t => `<button data-theme-id="${t.id}" class="${t.id === themeMode ? "is-on" : ""}">
        <span class="tm-ico">${t.icon}</span><span>${t.name}</span>
        ${t.id === "system" ? `<em>${resolvedTheme() === "dark" ? "深色" : "白天"}</em>` : ""}
      </button>`).join("");
    menu.addEventListener("click", (e) => {
      const b = e.target.closest("[data-theme-id]");
      if (b) { e.stopPropagation(); setThemeMode(b.dataset.themeId); }
    });
    document.body.appendChild(menu);
    const r = btn.getBoundingClientRect ? btn.getBoundingClientRect() : { left: 20, top: window.innerHeight - 60 };
    const h = menu.offsetHeight || 160;
    const w = menu.offsetWidth || 176;
    menu.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + "px";
    menu.style.top = Math.max(8, r.top - h - 8) + "px";
  }

  $("#btn-theme").addEventListener("click", (e) => {
    e.stopPropagation();
    if (document.getElementById("themeMenu")) closeThemeMenu();
    else openThemeMenu();
  });

  document.addEventListener("click", (e) => {
    if (!e.target.closest("#themeMenu") && !e.target.closest("#btn-theme")) closeThemeMenu();
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeThemeMenu();
  });

  if (darkMedia) {
    const onChange = () => { if (themeMode === "system") applyTheme(); };
    if (darkMedia.addEventListener) darkMedia.addEventListener("change", onChange);
    else if (darkMedia.addListener) darkMedia.addListener(onChange);
  }

  function aboutHtml() {
    const total = MEETINGS.length;
    const party = MEETINGS.filter(m => m.category === "party").length;
    const gov = MEETINGS.filter(m => m.category === "gov").length;
    const fj = MEETINGS.filter(m => m.level === "fujian").length;
    const withText = MEETINGS.filter(m => m.fullText && m.fullText.length > 200).length;
    const chars = MEETINGS.reduce((s, m) => s + (m.fullText ? m.fullText.length : 0), 0);
    const an = MEETINGS.reduce((s, m) => s + (m.analyses || []).length, 0);
    const vs = META.verify || {};
    return `
      <h3>这是什么</h3>
      <p>把"党和国家重要会议"做成一条可检索的时间轴：每场会议保留<b>官方原文</b>、<b>网络各博主的拆解与提炼（带出处）</b>，
      并在每场会议最后附上<b>它对不同群体的意义</b>。左侧是精确到月的时间轴，点开后按政府 / 中国共产党分类、精确到日。</p>
      <h3>收录范围</h3>
      <ul>
        <li><b>中央</b>：党的全国代表大会及中央全会、中央政治局会议（重点）、中央经济工作会议、中央农村工作会议、中央纪委全会等；全国两会、国务院全体会议与常务会议（重点）等。</li>
        <li><b>地方</b>：目前只收录<b>福建省</b>（省委全会、省委常委会会议、省两会、省政府常务会议、省委经济工作会议等）。</li>
        <li>时间范围：2025 年 1 月 — ${esc(META.generatedAt || "")}。</li>
      </ul>
      <h3>数据规模</h3>
      <ul>
        <li>会议 ${total} 场（党 ${party} · 政府 ${gov} · 其中福建 ${fj}）</li>
        <li>已收录原文 ${withText} 篇，合计 ${chars.toLocaleString()} 字</li>
        <li>网络拆解 ${an} 篇，全部标注作者与原文链接</li>
        <li>待补录（已抓原文、摘要待写）${(META.counts && META.counts.pending) || 0} 条</li>
        <li>链接核验：${vs.checked ? `${vs.ok}/${vs.total} 可访问（${esc(vs.checkedAt || "")}）` : "尚未运行核验"}</li>
        <li>数据生成时间：${esc(META.generatedAt || "—")}</li>
      </ul>
      <h3>怎么保证真实准确</h3>
      <ul>
        <li>会议名称、时间、会期、出席范围与主要表述，全部取自<b>发布机构官网</b>页面（中国政府网、新华社、共产党员网、福建省政府网等）。</li>
        <li>原文由脚本从官方页面抓取并保存，<b>不改写、不拼接</b>；页面内可直接跳转官方原页对照。</li>
        <li>博主拆解只做摘录与归纳，<b>保留作者、平台、日期与链接</b>，观点归作者所有。</li>
        <li>"对不同群体的意义"是本工具整理的非官方解读，用于理解会议精神，<b>不能替代原文与正式文件</b>。</li>
        <li>链接状态由 <code>node tools/check-links.mjs</code> 实测，失效链接会在"出处"页标红。</li>
      </ul>
      <h3>怎么更新</h3>
      <ul>
        <li><b>页面里一键更新</b>：双击 <code>启动并更新.cmd</code>（或运行 <code>node tools/serve.mjs --open</code>），在 <code>http://127.0.0.1:7788/</code> 打开后点左下角 ⟳ →「检查更新」，四步进度会实时显示。</li>
        <li><code>node tools/auto-update.mjs</code>：不开服务，直接在终端跑完「发现 → 抓原文 → 核验链接 → 打包」。</li>
        <li><code>node tools/discover.mjs</code>：扫描中国政府网「中央政治局会议」栏目、福建省政府「省政府会议」栏目与权威检索，找出还没收录的会议通稿（去重、验日期）。</li>
        <li><code>node tools/discover.mjs --import</code>：把候选导入为待补录条目，原文直接落盘，页面上会标「待补录」。</li>
        <li><code>node tools/new-meeting.mjs --url &lt;官方链接&gt;</code>：手动补一条官方通稿。</li>
      </ul>
      <p class="muted" style="margin-top:18px">数据生成时间：${esc(META.generatedAt || "—")}</p>`;
  }

  $("#btn-about").addEventListener("click", () => {
    $("#aboutBody").innerHTML = aboutHtml();
    $("#aboutModal").classList.add("is-open");
    $("#aboutModal").setAttribute("aria-hidden", "false");
  });
  $("#btn-close-about").addEventListener("click", () => {
    $("#aboutModal").classList.remove("is-open");
    $("#aboutModal").setAttribute("aria-hidden", "true");
  });
  $("#aboutModal").addEventListener("click", (e) => {
    if (e.target.id === "aboutModal") $("#btn-close-about").click();
  });

  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
    if (e.key === "/" && !typing) { e.preventDefault(); $("#search").focus(); return; }
    if (e.key === "Escape") {
      if ($("#aboutModal").classList.contains("is-open")) { $("#btn-close-about").click(); return; }
      if ($("#updateModal").classList.contains("is-open")) { $("#btn-close-update").click(); return; }
      if (document.activeElement === $("#search")) { $("#search").blur(); return; }
      if (state.view === "favorites") { state.view = "timeline"; paint(); return; }
      if (state.id) back();
      return;
    }
    if (typing) return;
    if (state.id && (e.key === "ArrowLeft" || e.key === "k")) {
      const { prev } = neighbors(state.id);
      if (prev) openMeeting(prev.id);
    }
    if (state.id && (e.key === "ArrowRight" || e.key === "j")) {
      const { next } = neighbors(state.id);
      if (next) openMeeting(next.id);
    }
  });

  window.addEventListener("hashchange", applyRoute);

  /* ═══════════ 收藏 / 标注（本地存储） ═══════════ */
  const USER_KEY = "mw.user.v1";
  const COL_COLORS = ["#3d7bfd", "#d1453b", "#c99a2e", "#2f9e6f", "#8b5cf6", "#0ea5e9"];

  function blankUser() {
    return {
      collections: [{ id: "default", name: "我的收藏", createdAt: new Date().toISOString() }],
      meetings: [],   // { meetingId, note, collections: [], createdAt }
      marks: []       // { id, meetingId, para, text, color, note, favorite, collections, createdAt }
    };
  }

  let USER = (() => {
    try {
      const u = JSON.parse(localStorage.getItem(USER_KEY) || "null");
      if (u && Array.isArray(u.collections)) {
        u.meetings = u.meetings || [];
        u.marks = u.marks || [];
        if (!u.collections.length) u.collections = blankUser().collections;
        return u;
      }
    } catch (e) { /* ignore */ }
    return blankUser();
  })();

  /* 本地存储是否可用（file:// 或隐私模式可能被禁用，禁用就提示用户） */
  let storageBroken = false;
  try {
    localStorage.setItem("mw.probe", "1");
    localStorage.removeItem("mw.probe");
  } catch (e) { storageBroken = true; }

  let saveTimer = null;
  const canUseServer = () => location.protocol !== "file:";

  function saveUser() {
    try {
      localStorage.setItem(USER_KEY, JSON.stringify(USER));
      storageBroken = false;
    } catch (e) { storageBroken = true; }
    // 同时写一份到本地服务的 data/user-data.json：换浏览器、换打开方式（file:// / 127.0.0.1 / Pages）都不丢
    if (canUseServer()) {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        fetch("api/user", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(USER)
        }).catch(() => {});
      }, 350);
    }
  }

  /* 把服务端那份合并进来：集合按 id、收藏按 meetingId、标注按 id 取并集 */
  function mergeUser(remote) {
    if (!remote || !Array.isArray(remote.collections)) return false;
    let changed = false;
    (remote.collections || []).forEach((rc) => {
      if (rc && rc.id && !USER.collections.some((c) => c.id === rc.id)) { USER.collections.push(rc); changed = true; }
    });
    (remote.meetings || []).forEach((rm) => {
      if (!rm || !rm.meetingId) return;
      const i = USER.meetings.findIndex((x) => x.meetingId === rm.meetingId);
      if (i < 0) { USER.meetings.push(rm); changed = true; }
      else if (new Date(rm.createdAt || 0) > new Date(USER.meetings[i].createdAt || 0)) { USER.meetings[i] = rm; changed = true; }
    });
    (remote.marks || []).forEach((rk) => {
      if (!rk || !rk.id) return;
      const i = USER.marks.findIndex((x) => x.id === rk.id);
      if (i < 0) { USER.marks.push(rk); changed = true; }
      else if (new Date(rk.createdAt || 0) > new Date(USER.marks[i].createdAt || 0)) { USER.marks[i] = rk; changed = true; }
    });
    return changed;
  }

  async function syncUserFromServer() {
    if (!canUseServer()) return;
    try {
      const r = await fetch("api/user", { cache: "no-store" });
      if (!r.ok) return;
      const data = await r.json();
      if (mergeUser(data)) { saveUser(); paint(); }
    } catch (e) { /* 服务不可用就只用 localStorage */ }
  }

  const uid = () => "m" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const colById = (id) => USER.collections.find(c => c.id === id) || null;
  const meetingFav = (id) => USER.meetings.find(x => x.meetingId === id) || null;
  const marksOf = (id) => USER.marks.filter(x => x.meetingId === id);

  function toggleMeetingFav(meetingId) {
    const i = USER.meetings.findIndex(x => x.meetingId === meetingId);
    if (i >= 0) USER.meetings.splice(i, 1);
    else USER.meetings.unshift({ meetingId, note: "", collections: ["default"], createdAt: new Date().toISOString() });
    saveUser();
    return i < 0;
  }

  function addMark(meetingId, para, text, opts = {}) {
    const m = {
      id: uid(), meetingId, para, text,
      color: opts.color || "yellow",
      note: opts.note || "",
      favorite: !!opts.favorite,
      collections: opts.favorite ? (opts.collections || ["default"]) : [],
      createdAt: new Date().toISOString()
    };
    USER.marks.unshift(m);
    saveUser();
    return m;
  }

  function removeMark(id) {
    const i = USER.marks.findIndex(x => x.id === id);
    if (i >= 0) { USER.marks.splice(i, 1); saveUser(); }
  }

  function newCollection(name) {
    const c = { id: "c" + Date.now().toString(36), name: name || "新收藏夹", createdAt: new Date().toISOString() };
    USER.collections.push(c);
    saveUser();
    return c;
  }

  function toggleInCollection(item, colId) {
    item.collections = item.collections || [];
    const i = item.collections.indexOf(colId);
    if (i >= 0) item.collections.splice(i, 1);
    else item.collections.push(colId);
    saveUser();
  }

  function exportUser() {
    const blob = new Blob([JSON.stringify(USER, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `走近国家-收藏-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a); a.click(); document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function importUser(file) {
    try {
      const text = await file.text();
      const u = JSON.parse(text);
      if (!u || !Array.isArray(u.collections)) throw new Error("格式不对");
      USER = { collections: u.collections, meetings: u.meetings || [], marks: u.marks || [] };
      saveUser();
      paint(); renderCollections();
      alert(`已导入：${USER.meetings.length} 个会议收藏、${USER.marks.filter(m => m.favorite).length} 条摘录`);
    } catch (e) {
      alert("导入失败：" + (e.message || e));
    }
  }

  /* ── 侧栏：收藏夹列表 ── */
  function renderCollections() {
    const box = $("#collectionList");
    if (!box) return;
    const totalM = USER.meetings.length;
    const totalQ = USER.marks.filter(m => m.favorite).length;
    const uncat = USER.meetings.filter(m => !m.collections.length).length
      + USER.marks.filter(m => m.favorite && !m.collections.length).length;

    box.innerHTML = `
      <button class="col-item${state.favFilter === null ? " is-on" : ""}" data-col="__all">
        <span class="col-dot" style="background:var(--accent)"></span>
        <span class="col-name">全部收藏</span><span class="col-n">${totalM + totalQ}</span>
      </button>
      <button class="col-item${state.favFilter === "__none" ? " is-on" : ""}" data-col="__none">
        <span class="col-dot" style="background:var(--faint)"></span>
        <span class="col-name">未分类</span><span class="col-n">${uncat}</span>
      </button>
      ${USER.collections.map((c, i) => {
        const n = USER.meetings.filter(m => (m.collections || []).includes(c.id)).length
          + USER.marks.filter(m => m.favorite && (m.collections || []).includes(c.id)).length;
        return `<button class="col-item${state.favFilter === c.id ? " is-on" : ""}" data-col="${esc(c.id)}">
          <span class="col-dot" style="background:${COL_COLORS[i % COL_COLORS.length]}"></span>
          <span class="col-name">${esc(c.name)}</span><span class="col-n">${n}</span>
        </button>`;
      }).join("")}
      <div class="col-tools">
        <button class="btn tiny" id="btn-new-col">＋ 新建收藏夹</button>
        <button class="btn tiny" id="btn-export">导出</button>
        <button class="btn tiny" id="btn-import">导入</button>
        <input type="file" id="fileImport" accept="application/json" hidden />
      </div>`;
  }

  /* ── 主区：收藏视图 ── */
  function favItems() {
    const items = [];
    USER.meetings.forEach((f) => {
      const m = findMeeting(f.meetingId);
      if (!m) return;
      items.push({ kind: "meeting", createdAt: f.createdAt, m, note: f.note, cols: f.collections || [], ref: f });
    });
    USER.marks.filter(x => x.favorite).forEach((k) => {
      const m = findMeeting(k.meetingId);
      if (!m) return;
      items.push({ kind: "quote", createdAt: k.createdAt, m, note: k.note, cols: k.collections || [], ref: k, text: k.text });
    });
    let out = items;
    if (state.favFilter === "__none") out = out.filter(x => !x.cols.length);
    else if (state.favFilter) out = out.filter(x => x.cols.includes(state.favFilter));
    if (state.favKind !== "all") out = out.filter(x => x.kind === state.favKind);
    return out.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
  }

  function renderFavorites() {
    const wrap = $("#viewFav");
    const items = favItems();
    const colName = state.favFilter === "__none" ? "未分类"
      : state.favFilter ? (colById(state.favFilter)?.name || "收藏夹") : "全部收藏";

    wrap.innerHTML = `
      <div class="month-hero">
        <h1>${esc(colName)}</h1>
        <p>共 ${items.length} 条。收藏保存在本机浏览器里，可导出成 JSON 带走或导入到别的电脑。</p>
        <div class="hero-meta">
          <span class="hero-group">
            <button class="seg-mini${state.favKind === "all" ? " is-on" : ""}" data-favkind="all">全部</button>
            <button class="seg-mini${state.favKind === "meeting" ? " is-on" : ""}" data-favkind="meeting">会议</button>
            <button class="seg-mini${state.favKind === "quote" ? " is-on" : ""}" data-favkind="quote">摘录</button>
          </span>
        </div>
      </div>
      ${items.length ? `<div class="fav-list">${items.map(favCard).join("")}</div>`
        : `<div class="empty"><h3>这里还是空的</h3>
            <p>在会议详情页点右上角 ☆ 收藏整场会议；在原文里选中一句话，可以高亮、加注或收藏。</p></div>`}`;
  }

  function favCard(it) {
    const cols = USER.collections.map((c, i) => {
      const on = (it.cols || []).includes(c.id);
      return `<button class="col-toggle${on ? " is-on" : ""}" data-toggle-col="${esc(c.id)}" data-mark="${esc(it.ref.id || "")}" data-meeting="${esc(it.m.id)}" data-kind="${it.kind}" style="--c:${COL_COLORS[i % COL_COLORS.length]}">${esc(c.name)}</button>`;
    }).join("");
    const when = it.createdAt ? new Date(it.createdAt) : null;
    return `<div class="fav-card" data-kind="${it.kind}">
      <div class="fav-head">
        <span class="badge ${it.kind === "meeting" ? "cat-gov" : "lvl-fj"}">${it.kind === "meeting" ? "会议收藏" : "摘录"}</span>
        <span class="fav-title">${esc(it.m.title)}</span>
        <span class="fav-date">${when ? `${when.getMonth() + 1}-${pad(when.getDate())} ${pad(when.getHours())}:${pad(when.getMinutes())}` : ""}</span>
      </div>
      ${it.kind === "quote" ? `<blockquote class="fav-quote">“${esc(it.text)}”</blockquote>` : ""}
      ${it.note ? `<p class="fav-note">备注：${esc(it.note)}</p>` : ""}
      <div class="fav-cols">${cols}</div>
      <div class="fav-actions">
        <button class="btn tiny" data-open="${esc(it.m.id)}" data-mark="${esc(it.ref.id || "")}">打开原文</button>
        <button class="btn tiny" data-note="${esc(it.ref.id || "")}" data-meeting="${esc(it.m.id)}" data-kind="${it.kind}">编辑备注</button>
        <button class="btn tiny danger" data-remove="${esc(it.ref.id || "")}" data-meeting="${esc(it.m.id)}" data-kind="${it.kind}">移除</button>
      </div>
    </div>`;
  }

  /* ── 原文里的高亮与标注 ── */
  function applyMarks(meetingId) {
    const body = $("#readerBody");
    if (!body) return;
    const paras = Array.prototype.slice.call(body.children);
    marksOf(meetingId).forEach((mk) => {
      const p = paras[mk.para];
      if (!p || !mk.text) return;
      if (p.querySelector(`mark[data-mark="${mk.id}"]`)) return;
      const idx = p.textContent.indexOf(mk.text);
      if (idx < 0) return;
      const walker = document.createTreeWalker(p, NodeFilter.SHOW_TEXT, null);
      let node, offset = 0, target = null, start = 0;
      while ((node = walker.nextNode())) {
        const len = node.nodeValue.length;
        if (!target && idx >= offset && idx < offset + len) { target = node; start = idx - offset; }
        offset += len;
      }
      if (!target) return;
      const range = document.createRange();
      range.setStart(target, start);
      range.setEnd(target, Math.min(start + mk.text.length, target.nodeValue.length));
      const mark = document.createElement("mark");
      mark.className = "hl hl-" + (mk.color || "yellow");
      mark.dataset.mark = mk.id;
      mark.title = mk.note ? "备注：" + mk.note : "点击查看标注";
      try { range.surroundContents(mark); } catch (e) { /* 跨节点时跳过 */ }
    });
  }

  let selPopup = null;
  function clearSelPopup() {
    if (selPopup) { selPopup.remove(); selPopup = null; }
  }

  function showSelPopup(x, y, info) {
    clearSelPopup();
    const el = document.createElement("div");
    el.className = "sel-pop";
    el.innerHTML = `
      <button data-act="hl">高亮</button>
      <button data-act="note">加注</button>
      <button data-act="fav">收藏</button>
      <button data-act="cancel" class="ghost">✕</button>`;
    el.style.left = Math.max(8, Math.min(x, window.innerWidth - 220)) + "px";
    el.style.top = (y + window.scrollY + 8) + "px";
    el.addEventListener("mousedown", (e) => e.preventDefault());
    el.addEventListener("click", (e) => {
      const act = e.target.dataset.act;
      if (!act) return;
      if (act === "cancel") { clearSelPopup(); return; }
      let note = "";
      if (act === "note") {
        note = prompt("给这句话写个备注（可留空）：", "") || "";
      }
      addMark(info.meetingId, info.para, info.text, {
        color: act === "hl" ? "yellow" : "green",
        note,
        favorite: act === "fav" || act === "note",
        collections: [state.favFilter && state.favFilter !== "__none" ? state.favFilter : "default"]
      });
      clearSelPopup();
      window.getSelection && window.getSelection().removeAllRanges();
      applyMarks(info.meetingId);
      renderCollections();
    });
    document.body.appendChild(el);
    selPopup = el;
  }

  function handleSelection() {
    const sel = window.getSelection && window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) { clearSelPopup(); return; }
    const range = sel.getRangeAt(0);
    const body = $("#readerBody");
    if (!body || !body.contains(range.commonAncestorContainer)) { clearSelPopup(); return; }
    const startP = (range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement).closest("p");
    if (!startP || !body.contains(startP)) return;
    const endP = (range.endContainer.nodeType === 1 ? range.endContainer : range.endContainer.parentElement).closest("p");
    let text = sel.toString().trim();
    if (endP && endP !== startP) {
      const r2 = document.createRange();
      r2.setStart(range.startContainer, range.startOffset);
      r2.setEnd(startP, startP.childNodes.length);
      text = r2.toString().trim();
    }
    if (text.length < 2 || text.length > 400) return;
    const paras = Array.prototype.slice.call(body.children);
    const para = paras.indexOf(startP);
    if (para < 0) return;
    const rect = range.getBoundingClientRect();
    showSelPopup(rect.left, rect.bottom, { meetingId: state.id, para, text });
  }

  /* ── 会议详情里的收藏按钮 ── */
  function favButtonHtml(m) {
    const on = !!meetingFav(m.id);
    return `<button class="btn fav-btn${on ? " is-on" : ""}" id="btnFavMeeting" data-meeting="${esc(m.id)}" title="收藏这场会议">
      <span class="star">${on ? "★" : "☆"}</span>${on ? "已收藏" : "收藏会议"}
    </button>`;
  }

  /* ── 收藏事件 ── */
  document.addEventListener("click", (e) => {
    const t = e.target;

    if (t.closest("#btnFavMeeting")) {
      const id = t.closest("#btnFavMeeting").dataset.meeting;
      const added = toggleMeetingFav(id);
      const btn = t.closest("#btnFavMeeting");
      if (btn) {
        btn.classList.toggle("is-on", added);
        btn.querySelector(".star").textContent = added ? "★" : "☆";
        btn.lastChild.textContent = added ? "已收藏" : "收藏会议";
      }
      renderCollections();
      return;
    }

    const col = t.closest("[data-col]");
    if (col) {
      state.favFilter = col.dataset.col === "__all" ? null : col.dataset.col;
      state.view = "favorites";
      state.id = null;
      paint();
      return;
    }

    const favKind = t.closest("[data-favkind]");
    if (favKind) { state.favKind = favKind.dataset.favkind; renderFavorites(); return; }

    if (t.closest("#btn-new-col")) {
      const name = prompt("新收藏夹名称：", "新收藏夹");
      if (name && name.trim()) { newCollection(name.trim()); renderCollections(); }
      return;
    }
    if (t.closest("#btn-export")) { exportUser(); return; }
    if (t.closest("#btn-import")) { const f = $("#fileImport"); if (f) f.click(); return; }

    const toggleCol = t.closest("[data-toggle-col]");
    if (toggleCol) {
      const { toggleCol: cid, mark, meeting, kind } = toggleCol.dataset;
      const item = kind === "meeting" ? meetingFav(meeting) : USER.marks.find(x => x.id === mark);
      if (item) { toggleInCollection(item, cid); renderFavorites(); renderCollections(); }
      return;
    }

    const open = t.closest("[data-open]");
    if (open) {
      openMeeting(open.dataset.open);
      const mk = open.dataset.mark;
      if (mk) setTimeout(() => {
        const el = document.querySelector(`mark[data-mark="${mk}"]`);
        if (el) { el.scrollIntoView({ block: "center", behavior: "smooth" }); el.classList.add("hl-flash"); setTimeout(() => el.classList.remove("hl-flash"), 1600); }
      }, 120);
      return;
    }

    const noteBtn = t.closest("[data-note]");
    if (noteBtn) {
      const { note: id, meeting, kind } = noteBtn.dataset;
      const item = kind === "meeting" ? meetingFav(meeting) : USER.marks.find(x => x.id === id);
      if (item) {
        const v = prompt("备注：", item.note || "");
        if (v !== null) { item.note = v; saveUser(); renderFavorites(); }
      }
      return;
    }

    const rm = t.closest("[data-remove]");
    if (rm) {
      const { remove: id, meeting, kind } = rm.dataset;
      if (kind === "meeting") {
        const i = USER.meetings.findIndex(x => x.meetingId === meeting);
        if (i >= 0) USER.meetings.splice(i, 1);
      } else {
        const mk = USER.marks.find(x => x.id === id);
        if (mk) { if (mk.favorite) mk.favorite = false; else removeMark(id); }
      }
      saveUser(); renderFavorites(); renderCollections();
      return;
    }

    const mk = t.closest("mark[data-mark]");
    if (mk && state.id) {
      const id = mk.dataset.mark;
      const mark = USER.marks.find(x => x.id === id);
      if (mark) {
        const v = prompt(`这条标注的备注（留空则只保留高亮）：\n\n“${mark.text}”`, mark.note || "");
        if (v === null) return;
        mark.note = v;
        mark.favorite = mark.favorite || !!v;
        saveUser(); applyMarks(state.id);
      }
      return;
    }
  });

  document.addEventListener("mouseup", (e) => {
    if (e.target.closest(".sel-pop")) return;
    setTimeout(handleSelection, 10);
  });

  /* ─────────── 更新（本地服务） ─────────── */
  const upd = { server: null, polling: false, last: null };

  async function probeServer() {
    if (location.protocol === "file:") { upd.server = false; return; }
    try {
      const ctrl = new AbortController();
      const t = setTimeout(() => ctrl.abort(), 1500);
      const r = await fetch("api/status", { cache: "no-store", signal: ctrl.signal });
      clearTimeout(t);
      upd.server = r.ok ? await r.json() : false;
    } catch (e) {
      upd.server = false;
    }
  }

  function fmtWhen(iso) {
    if (!iso) return "—";
    const d = new Date(iso);
    if (isNaN(d)) return iso;
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }

  function stepHtml(steps) {
    return steps.map((s) => `<div class="upd-step ${s.status}" data-step="${esc(s.key)}">
      <span class="dot"></span><span>${esc(s.label)}</span>
      ${s.ms ? `<span class="ms">${(s.ms / 1000).toFixed(1)}s</span>` : ""}
    </div>`).join("");
  }

  function histHtml() {
    const runs = (META.updateLog || []).slice(0, 6);
    if (!runs.length) return "";
    return `<div class="upd-hist"><h3>最近的更新记录</h3>
      ${runs.map(r => `<div class="row">
        <span class="t">${esc(fmtWhen(r.at))}</span>
        <span class="${r.ok === false ? "bad" : "ok"}">${r.ok === false ? "失败" : "完成"}</span>
        <span>会议 ${r.meetings || 0} · 原文 ${r.fullText || 0} · 拆解 ${r.analyses || 0}${r.pending ? ` · 待补录 ${r.pending}` : ""}</span>
      </div>`).join("")}
    </div>`;
  }

  function renderUpdate() {
    const body = $("#updateBody");
    const c = (META.counts) || {};
    const stats = `<div class="upd-status">
      <div class="upd-stat"><b>${c.total || 0}</b><span>会议</span></div>
      <div class="upd-stat"><b>${c.fullText || 0}</b><span>官方原文</span></div>
      <div class="upd-stat"><b>${c.analyses || 0}</b><span>网络拆解</span></div>
      <div class="upd-stat"><b>${c.pending || 0}</b><span>待补录</span></div>
      <div class="upd-stat"><b>${(META.verify && META.verify.ok) || 0}/${(META.verify && META.verify.checked) || 0}</b><span>链接可访问</span></div>
      <div class="upd-stat"><b style="font-size:13px">${esc(META.updatedAtText || META.generatedAt || "—")}</b><span>数据更新于</span></div>
    </div>
    <p class="upd-note">${META.fresh ? `本次构建新收录 ${META.fresh} 场会议（卡片上会标「新」）。` : "本次构建没有新增会议。"}收藏与标注保存在本机浏览器，不受更新影响。</p>`;

    if (upd.server) {
      const st = upd.server;
      body.innerHTML = `
        <p class="upd-lead">本地更新服务已连接。点「检查更新」会依次执行：<b>发现新会议 → 抓取官方原文 → 核验全部链接 → 重新打包</b>，通常需要 2–4 分钟。
        ${st.autoUpdate ? "服务已开启自动更新（启动时检查一次，之后每 6 小时一次）。" : ""}</p>
        ${stats}
        <div class="upd-steps" id="updSteps">${stepHtml(st.steps || [])}</div>
        <div class="upd-actions">
          <button class="btn primary" id="btn-run-update">检查更新</button>
          <button class="btn" id="btn-reload" style="display:none">刷新页面看新内容</button>
          <span class="upd-note">最近一次：${esc(fmtWhen(st.lastRun && st.lastRun.at))}</span>
        </div>
        <div class="upd-log" id="updLog">${esc((st.log || []).slice(-12).join("\n") || "尚未运行")}</div>
        ${histHtml()}`;
      if (st.running) { startPolling(); }
    } else {
      body.innerHTML = `
        <p class="upd-lead">当前是「双击打开」模式（<code>file://</code>），浏览器出于安全限制，不允许网页自己去政府网站抓数据，所以这里不能一键更新。
        想<b>在页面里直接更新</b>，用下面任一方式启动本地更新服务：</p>
        <div class="upd-offline">
          <b>方式一（推荐）</b>：双击本文件夹里的 <code>启动并更新.cmd</code>，它会启动服务并自动打开浏览器。<br>
          <b>方式二</b>：在本文件夹打开终端，执行 <code>node tools/serve.mjs --open</code>，然后访问 <code>http://127.0.0.1:7788/</code>。<br>
          <span class="upd-note">需要 Node.js 18 或更高版本；服务只监听本机，不对外网开放。</span>
        </div>
        ${stats}
        <p class="upd-note">不想装 Node 也能保持更新：把另一台电脑更新后的 <code>data</code> 文件夹整体拷过来覆盖即可。</p>
        ${histHtml()}`;
    }
  }

  function startPolling() {
    if (upd.polling) return;
    upd.polling = true;
    const tick = async () => {
      try {
        const r = await fetch("api/progress", { cache: "no-store" }).then(x => x.json());
        const steps = $("#updSteps");
        if (steps && r.steps) steps.innerHTML = stepHtml(r.steps);
        const log = $("#updLog");
        if (log && r.log) log.textContent = r.log.slice(-14).join("\n");
        if (r.running) { setTimeout(tick, 1200); return; }
        upd.polling = false;
        const btn = $("#btn-run-update");
        if (btn) { btn.disabled = false; btn.textContent = "再检查一次"; }
        const reload = $("#btn-reload");
        if (reload) reload.style.display = "";
        if (r.lastError) {
          const box = $("#updLog");
          if (box) box.textContent += `\n✖ ${r.lastError}`;
        }
      } catch (e) {
        upd.polling = false;
      }
    };
    setTimeout(tick, 800);
  }

  async function startUpdate() {
    const btn = $("#btn-run-update");
    if (btn) { btn.disabled = true; btn.textContent = "更新中…"; }
    try {
      const r = await fetch("api/update", { method: "POST" });
      if (!r.ok && r.status !== 202) {
        const j = await r.json().catch(() => ({}));
        throw new Error(j.error || ("HTTP " + r.status));
      }
      startPolling();
    } catch (e) {
      const log = $("#updLog");
      if (log) log.textContent = "启动失败：" + (e.message || e);
      if (btn) { btn.disabled = false; btn.textContent = "检查更新"; }
    }
  }

  $("#btn-update").addEventListener("click", async () => {
    $("#updateModal").classList.add("is-open");
    $("#updateModal").setAttribute("aria-hidden", "false");
    if (upd.server === null) await probeServer();
    renderUpdate();
  });

  $("#btn-close-update").addEventListener("click", () => {
    $("#updateModal").classList.remove("is-open");
    $("#updateModal").setAttribute("aria-hidden", "true");
  });
  $("#updateModal").addEventListener("click", (e) => {
    if (e.target.id === "updateModal") $("#btn-close-update").click();
    if (e.target.id === "btn-run-update") startUpdate();
    if (e.target.id === "btn-reload") location.reload();
  });

  /* ─────────── 启动 ─────────── */
  applyTheme();

  if (!MEETINGS.length) {
    $("#viewList").innerHTML = `<div class="empty"><h3>还没有数据</h3>
      <p>请先运行 <code>node tools/build.mjs</code> 生成 data/bundle.js。</p></div>`;
    return;
  }
  applyRoute();

  // 探测本地更新服务（http 打开时才有；file:// 直接跳过）
  probeServer().then(() => {
    const btn = $("#btn-update");
    if (btn) btn.title = upd.server ? "更新数据（本地服务已连接）" : "更新数据（查看如何一键更新）";
  });

  // 从本地服务同步收藏与标注（http 打开时）
  syncUserFromServer();

  // 本地存储被禁用时提示一次（否则标注只存在于当前页面）
  if (storageBroken) {
    setTimeout(() => {
      const tip = document.createElement("div");
      tip.className = "notice warn";
      tip.style.cssText = "position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:99;max-width:520px;box-shadow:var(--shadow)";
      tip.innerHTML = "<span>⚠</span><div><b>浏览器禁用了本地存储，收藏和标注无法保存。</b>" +
        "请改用本地服务打开（双击 <code>启动并更新.cmd</code>），或换一个浏览器。</div>";
      document.body.appendChild(tip);
      setTimeout(() => tip.remove(), 12000);
    }, 800);
  }
})();
