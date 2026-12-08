# -*- coding: utf-8 -*-
"""把 data/bundle.js 里的会议数据导出成一个 xlsx（5 个工作表），
   飞书多维表格可以直接导入 xlsx，一个文件生成 5 张数据表。
   用法：python tools/make_feishu_xlsx.py
"""
import datetime
import json
import os
import re
import sys

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter

DATE_COLS = {"日期", "结束日期", "发布日期"}


def as_date(v):
    """把 2026-12-04 变成真正的日期单元格，飞书导入后会识别成日期列。"""
    if not isinstance(v, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", v.strip()):
        return v
    try:
        return datetime.date.fromisoformat(v.strip())
    except ValueError:
        return v


def as_datetime(v):
    if not isinstance(v, str) or len(v) < 16:
        return v
    try:
        return datetime.datetime.fromisoformat(v.strip().replace(" ", "T")[:16])
    except ValueError:
        return v

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BUNDLE = os.path.join(ROOT, "data", "bundle.js")
OUT_DIR = os.path.join(ROOT, "飞书导入")
OUT = os.path.join(OUT_DIR, "走近国家-会议数据.xlsx")

CAT = {"party": "中国共产党", "gov": "政府"}
LVL = {"national": "中央", "fujian": "福建"}
KIND = {
    "official-commentary": "官方评论",
    "institutional-research": "机构研究",
    "individual-blogger": "个人博主",
}


def load():
    with open(BUNDLE, "r", encoding="utf-8") as f:
        raw = f.read()
    start = raw.index("{")
    end = raw.rindex(";")
    return json.loads(raw[start:end])


def meeting_rows(ms):
    rows = []
    for m in ms:
        rows.append({
            "会议ID": m.get("id", ""),
            "日期": m.get("startDate", ""),
            "结束日期": m.get("endDate", ""),
            "类别": CAT.get(m.get("category"), m.get("category", "")),
            "层级": LVL.get(m.get("level"), m.get("level", "")),
            "会议名称": m.get("title", ""),
            "简称": m.get("shortTitle", ""),
            "召集机关": m.get("organ", ""),
            "地点": m.get("location", ""),
            "文件类型": m.get("docType", ""),
            "标签": "、".join(m.get("tags") or []),
            "摘要": m.get("summary", ""),
            "要点": "\n".join(f"{i+1}. {p}" for i, p in enumerate(m.get("keyPoints") or [])),
            "原文链接": (m.get("sources") or [{}])[0].get("url") or m.get("fullTextUrl") or "",
            "原文状态": {"verbatim": "全文", "excerpt": "节选"}.get(m.get("fullTextStatus"), "仅链接"),
            "收录时间": (m.get("firstSeen") or "").replace("T", " ")[:16],
            "待补录": "是" if m.get("pending") else "",
            "拆解数": len(m.get("analyses") or []),
            "群体解读数": len(m.get("audiences") or []),
        })
    return rows


def fulltext_rows(ms):
    return [{
        "会议ID": m.get("id", ""),
        "会议名称": m.get("title", ""),
        "日期": m.get("startDate", ""),
        "字数": len(m.get("fullText") or ""),
        "正文": m.get("fullText") or "",
    } for m in ms if m.get("fullText")]


def analysis_rows(ms):
    rows = []
    for m in ms:
        for a in m.get("analyses") or []:
            rows.append({
                "会议ID": m.get("id", ""),
                "会议名称": m.get("title", ""),
                "作者": a.get("author", ""),
                "平台": a.get("platform", ""),
                "类型": KIND.get(a.get("kind"), a.get("kind", "")),
                "标题": a.get("title", ""),
                "链接": a.get("url", ""),
                "发布日期": a.get("publishedAt", ""),
                "要点": "\n".join(f"{i+1}. {t}" for i, t in enumerate(a.get("takeaways") or [])),
                "引文": a.get("quote", ""),
            })
    return rows


def audience_rows(ms):
    rows = []
    for m in ms:
        for g in m.get("audiences") or []:
            for i, p in enumerate(g.get("points") or []):
                rows.append({
                    "会议ID": m.get("id", ""),
                    "会议名称": m.get("title", ""),
                    "日期": m.get("startDate", ""),
                    "群体": g.get("group", ""),
                    "序号": i + 1,
                    "要点": p,
                })
    return rows


def watch_rows(meta):
    return [{
        "标题": w.get("title", ""),
        "预计时间": w.get("expect", ""),
        "状态": w.get("status", ""),
        "是否已收录": "是" if w.get("covered") else "",
        "备注": w.get("note", ""),
    } for w in (meta.get("watchlist") or [])]


WIDTHS = {
    "会议ID": 34, "日期": 12, "结束日期": 12, "类别": 10, "层级": 8,
    "会议名称": 46, "简称": 26, "召集机关": 18, "地点": 8, "文件类型": 12,
    "标签": 30, "摘要": 60, "要点": 60, "原文链接": 46, "原文状态": 10,
    "收录时间": 16, "待补录": 8, "拆解数": 8, "群体解读数": 10,
    "字数": 8, "正文": 80, "作者": 22, "平台": 12, "类型": 12,
    "标题": 46, "链接": 46, "发布日期": 12, "引文": 50,
    "群体": 16, "序号": 6, "预计时间": 16, "状态": 10, "是否已收录": 10, "备注": 40,
}


def write_sheet(wb, name, rows, first=False):
    ws = wb.active if first else wb.create_sheet()
    ws.title = name
    if not rows:
        ws.append(["（暂无数据）"])
        return ws
    cols = list(rows[0].keys())
    ws.append(cols)
    head_fill = PatternFill("solid", fgColor="F2F4F8")
    for c, name_ in enumerate(cols, start=1):
        cell = ws.cell(row=1, column=c)
        cell.font = Font(bold=True)
        cell.fill = head_fill
        cell.alignment = Alignment(vertical="center")
        ws.column_dimensions[get_column_letter(c)].width = WIDTHS.get(name_, 18)
    for r in rows:
        ws.append([as_date(r.get(c, "")) if c in DATE_COLS else
                   (as_datetime(r.get(c, "")) if c == "收录时间" else r.get(c, ""))
                   for c in cols])
    for c, name_ in enumerate(cols, start=1):
        if name_ in DATE_COLS:
            for row in ws.iter_rows(min_row=2, max_row=ws.max_row, min_col=c, max_col=c):
                for cell in row:
                    cell.number_format = "yyyy-mm-dd"
        elif name_ == "收录时间":
            for row in ws.iter_rows(min_row=2, max_row=ws.max_row, min_col=c, max_col=c):
                for cell in row:
                    cell.number_format = "yyyy-mm-dd hh:mm"
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = f"A1:{get_column_letter(len(cols))}{len(rows)+1}"
    # 长文本自动换行
    for row in ws.iter_rows(min_row=2, max_row=min(len(rows) + 1, 400)):
        for cell in row:
            if isinstance(cell.value, str) and len(cell.value) > 40:
                cell.alignment = Alignment(wrap_text=True, vertical="top")
    return ws


def main():
    data = load()
    ms = data.get("meetings") or []
    meta = data.get("meta") or {}
    os.makedirs(OUT_DIR, exist_ok=True)

    wb = Workbook()
    write_sheet(wb, "会议", meeting_rows(ms), first=True)
    write_sheet(wb, "会议原文", fulltext_rows(ms))
    write_sheet(wb, "拆解与提炼", analysis_rows(ms))
    write_sheet(wb, "群体解读", audience_rows(ms))
    write_sheet(wb, "近期关注", watch_rows(meta))
    wb.save(OUT)

    size = os.path.getsize(OUT)
    print(f"✓ {os.path.relpath(OUT, ROOT)}  {size/1024:.0f} KB")
    for name, rows in [("会议", meeting_rows(ms)), ("会议原文", fulltext_rows(ms)),
                       ("拆解与提炼", analysis_rows(ms)), ("群体解读", audience_rows(ms)),
                       ("近期关注", watch_rows(meta))]:
        print(f"  · {name}: {len(rows)} 行 / {len(rows[0]) if rows else 0} 列")


if __name__ == "__main__":
    main()
