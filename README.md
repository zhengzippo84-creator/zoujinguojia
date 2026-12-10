<p align="center"><img src="assets/icons/icon-door-steps-192.png" width="96" alt="走近国家"></p>

# 走近国家

> 党和国家重要会议的时间轴：**官方原文 + 网络拆解与出处 + 对不同群体的意义**。
> 纯静态、可离线、能自动更新。

[![License: MIT](https://img.shields.io/badge/license-MIT-3d7bfd.svg)](LICENSE)
[![Data: CC BY 4.0](https://img.shields.io/badge/data-CC%20BY%204.0-2f9e6f.svg)](DATA-LICENSE.md)
[![Node](https://img.shields.io/badge/node-%3E%3D18-5fa04e.svg)](package.json)
[![会议](https://img.shields.io/badge/%E4%BC%9A%E8%AE%AE-59-c1272d.svg)](#数据)
[![原文](https://img.shields.io/badge/%E5%8E%9F%E6%96%87-58%20%E7%AF%87-c1272d.svg)](#数据)
[![链接核验](https://img.shields.io/badge/%E9%93%BE%E6%8E%A5%E6%A0%B8%E9%AA%8C-106%2F106-45b26b.svg)](#数据怎么保证真实)

把「党和国家重要会议」做成一条可检索的时间轴：左侧按年、精确到月；点开月份，按
**中国共产党 / 政府** 分类列出会议，精确到日期；每场会议都能看到**完整原文**、
**网络各博主的拆解与提炼（带出处）**，以及**这场会议对不同群体的意义**。
地方会议目前收录到**福建省**。

**English**: A self-contained, offline-first static site that tracks important meetings of the CPC and
the Chinese government — full official texts, third-party analyses with sources, and audience-specific
takeaways. Data is scraped from official pages, every link is verified, and a daily GitHub Action keeps
it up to date. No build step, no dependencies, no server required.

![界面结构示意](docs/preview.svg)

## 特性

- **原文可核验**：每场会议附官方原文（共 53 篇、约 19.6 万字），一键跳回发布机构原页对照
- **拆解带出处**：37 篇官方评论 / 机构研究 / 个人博主解读，保留作者、平台、日期、链接与原文引句
- **群体视角**：293 组「对不同群体的意义」，覆盖学生干部、普通学生、应届毕业生、党政工作者、
  基层干部、创业者、企业老板、打工人、农民与县域经营者、教师与科研人员、台胞台青等
- **收藏与标注**：收藏整场会议；在原文里选中一句话即可高亮 / 加注 / 收藏；收藏夹可分类、可导出导入
- **三档外观**：深色 / 白天 / 护眼（暖纸底、低蓝光），可手动切换或跟随系统
- **更新时间可见**：顶栏显示数据更新时间，详情页显示「收录于」，本次新增标「新」
- **自动更新**：一条命令完成「发现新会议 → 抓原文 → 核验链接 → 打包」，GitHub Action 每天自动跑
- **纯静态**：双击 `index.html` 就能用；也能打包成单文件 HTML 或便携版 zip，断网可读
- **导出飞书**：一个 xlsx 含 5 张工作表，多维表格直接导入；也支持 API 直推

## 快速开始

### 1. 直接打开（不需要任何环境）

```text
双击 index.html
```

或双击 `打开.cmd`（Windows）。数据已打包进 `data/bundle.js`，**不联网也能看**。

### 2. 本地服务（可在页面里一键更新）

```bash
node tools/serve.mjs --open     # 或双击「启动并更新.cmd」
```

浏览器打开 `http://127.0.0.1:7788/`，左下角 **⟳** →「检查更新」，
页面里实时显示四步进度：发现新会议 → 抓取官方原文 → 核验全部链接 → 重新打包。
服务只监听本机，关掉终端即停止；开着时每 6 小时自动检查一次。

### 3. GitHub Pages

> 从零到上线的完整步骤（建仓库、推送、开 Pages、开自动更新权限）见 [docs/PUBLISH.md](docs/PUBLISH.md)。

Fork 后到 **Settings → Pages → Source** 选 **GitHub Actions**，`pages.yml` 会自动把
`index.html + assets + data/bundle.js` 发布成站点（推送 `main` 即触发）。

## 数据

| 项目 | 数量 |
| --- | --- |
| 会议 | **59 场**（中国共产党 26 · 政府 33 · 其中福建 26） |
| 时间跨度 | 2025-01 — 2026-12（20 个月有记录） |
| 官方原文 | **58 篇 / 约 20.1 万字** |
| 网络拆解 | **37 篇** |
| 群体解读 | **322 组** |
| 链接核验 | **106/106 可访问** |

已覆盖：

- **中央 · 党**：二十届四中全会、五中全会，中央经济工作会议，中央农村工作会议，中央城市工作会议，
  二十届中央纪委四次/五次全会，重点中央政治局会议（含决定召开全会的场次）
- **中央 · 政府**：2025/2026 全国两会与政府工作报告，全国政协开幕，国务院第七至十次全体会议，
  国务院第三/四次廉政工作会议，国务院常务会议（2025-04 至 2026-11 重点场次）
- **福建**：省第十二次党代会、省委十二届一次全会、省委十一届七至十一次全会，
  省十四届人大三次/四次会议与政府工作报告，省委经济工作会议，省委农村工作会议，
  省纪委全会，省政府党组会议与常务会议，数字中国建设峰会（第八/九届）

## 数据怎么保证真实

1. **只取官方页面**：中国政府网、新华社、共产党员网、福建省人民政府门户网站、东南网（福建日报）、
   各省直部门网站；每条记录都带 `sources`（标题、发布者、日期、链接）。
2. **原文不改写**：`fetch-text.mjs` 抓取正文后原样保存，只清理网页版式噪音（图片说明、备案号等）；
   抓不到全文就标 `excerpt` / `link-only`，绝不硬凑。
3. **链接实测**：`check-links.mjs` 对每条来源实际发请求，失败自动重试一次；
   连不上（status=0）只标「待核验」，不冤枉成「失效」。
4. **拆解归作者**：只摘录归纳，不改原意；`quote` 必须是页面里真实出现的一句话。
5. **群体解读标明性质**：这是本项目整理的非官方解读，页面上有明确提示，不能替代原文与正式文件。

## 自动更新

```mermaid
flowchart LR
  A[官方页面<br/>gov.cn · fj.gov.cn · fjsen] -->|discover.mjs| B[候选会议]
  B -->|fetch-text.mjs| C[data/fulltext]
  C -->|build.mjs| D[data/bundle.js]
  D --> E[index.html]
  B -->|check-links.mjs| F[链接核验]
  F --> D
```

- 本地：`node tools/auto-update.mjs`（发现 → 抓取 → 核验 → 打包）
- 定时：`.github/workflows/update.yml` 每天 08:00（Asia/Shanghai）自动跑并提交变更
- 待补录：自动导入的条目摘要以 `【待补写】` 开头，页面上显示「待补录」徽标，补完即转正

## 收藏与标注

- 会议详情页右上角 **☆ 收藏会议**
- 在「会议原文」里**选中一句话** → 浮出工具条：**高亮 / 加注 / 收藏**
- 点已有高亮可改备注；备注为空时只保留高亮
- 左侧「收藏」→「＋ 新建收藏夹」，一条收藏可归入多个夹子；支持导出 / 导入 JSON
- 数据存在浏览器 `localStorage`，**不随数据更新丢失**

## 同步到飞书

```bash
node tools/feishu.mjs --csv     # 生成 飞书导入/（xlsx + 5 个 CSV + 说明）
node tools/feishu.mjs --push    # 需要 app_id/app_secret，自动建多维表格并写入
```

xlsx 含 5 张表：**会议 / 会议原文 / 拆解与提炼 / 群体解读 / 近期关注**。
类别列区分「中国共产党 / 政府」，层级列区分「中央 / 福建」，可直接用来分组建视图。

## 目录结构

```text
.
├─ index.html              入口（双击打开）
├─ assets/                 样式与前端逻辑（无框架、无构建）
├─ data/
│  ├─ bundle.js            页面实际读取的数据（build 生成，已入库以便直接打开）
│  ├─ meetings/*.json      会议主数据
│  ├─ fulltext/<id>.txt    官方原文
│  ├─ research/            拆解草稿（analyses*.json）
│  ├─ audiences.json       各会议「对不同群体的意义」
│  ├─ watchlist.json       近期关注（待召开 / 待补录）
│  ├─ aliases.json         会议简称 → id 映射
│  ├─ seen.json            首次收录时间
│  └─ update-log.json      每次更新记录
├─ tools/                  零依赖 Node 脚本
│  ├─ auto-update.mjs      一条命令跑完更新
│  ├─ discover.mjs         发现新会议（官方栏目页 + 检索，可 --import）
│  ├─ fetch-text.mjs       抓官方原文
│  ├─ check-links.mjs      实测链接
│  ├─ build.mjs            校验 + 打包 bundle.js
│  ├─ serve.mjs            本地更新服务（页面内一键更新）
│  ├─ new-meeting.mjs      手动补一条
│  ├─ package.mjs          便携版 / 单文件版
│  ├─ feishu.mjs           飞书导出 / 直推
│  ├─ make_feishu_xlsx.py  生成飞书 xlsx（需要 Python + openpyxl）
│  └─ test-render.mjs      DOM 桩渲染测试（无浏览器也能验页面逻辑）
└─ .github/workflows/      每日更新 + Pages 部署
```

## 开发

```bash
npm run build      # 校验 + 打包 data/bundle.js
npm run update     # 发现 → 抓取 → 核验 → 打包
npm run serve      # 本地服务（http://127.0.0.1:7788/）
npm run check      # 实测全部链接
npm run test       # 渲染冒烟测试
npm run package    # 便携版 + 单文件版 + zip
npm run feishu     # 导出飞书导入包
```

无需 `npm install`：**零依赖**，只要 Node 18+。

## 已知边界

- 中央政治局会议只收**重点场次**（决定召开全会、分析经济形势等），不是逐月全收
- 福建省以下的地市会议暂未收录；其他省份暂未收录
- 少数会议原文为官方转载页（如省直部门网站），已在 `notes` 注明
- 2026 年中央经济工作会议（通常 12 月中旬）等尚未召开的会议，列在「近期关注」里

## 免责声明

本项目与任何党政机关、媒体机构无隶属关系。会议原文著作权归原发布机构；
「对不同群体的意义」为非官方解读，不构成政策依据。详见 [DATA-LICENSE.md](DATA-LICENSE.md)。

## 许可

- 代码：[MIT](LICENSE)
- 整理的数据：[CC BY 4.0](DATA-LICENSE.md)

欢迎补会议、纠错、加拆解 —— 请先读 [CONTRIBUTING.md](CONTRIBUTING.md)。
