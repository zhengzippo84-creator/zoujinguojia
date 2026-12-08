# 贡献指南

欢迎补会议、纠错、加拆解、改界面。这个项目最看重的只有一件事：**信息可核验**。

## 三条硬规则

1. **只写抓得到的**。会议名称、日期、会期、出席范围、主要表述，必须来自你实际打开过的官方页面；
   抓不到就不写，或标成 `【待补写】`。
2. **原文不改写**。`data/fulltext/<id>.txt` 只放官方页面上的正文，不拼接、不润色；
   抓不到全文就把 `fullTextStatus` 设为 `excerpt` 或 `link-only`，并在 `notes` 说明。
3. **拆解必须有出处**。作者、平台、日期、链接齐全；`takeaways` 忠实原文，`quote` 必须是页面里真实出现的一句话。

## 怎么加一场会议

### 方式一：自动发现（推荐）

```bash
node tools/discover.mjs            # 看看有没有新会议
node tools/discover.mjs --import   # 导入为待补录条目（原文会自动抓取）
node tools/build.mjs               # 重新打包
```

导入的条目摘要以 `【待补写】` 开头，页面上会显示「待补录」徽标。补完摘要、要点、群体解读后重新 `build` 即可。

### 方式二：手动加一条

```bash
node tools/new-meeting.mjs --url "https://www.gov.cn/yaowen/....htm" --category party --level national
```

生成的草案在 `data/meetings/draft-*.json`，按下面的字段补齐。

## 数据字段

```jsonc
{
  "id": "cpc-20th-4th-plenary",        // 小写字母/数字/连字符，全库唯一
  "category": "party",                  // party（中国共产党）| gov（政府）
  "level": "national",                  // national（中央）| fujian（福建）
  "title": "中国共产党第二十届中央委员会第四次全体会议",
  "shortTitle": "二十届四中全会",
  "organ": "中共中央",
  "startDate": "2025-10-20",
  "endDate": "2025-10-23",
  "location": "北京",
  "docType": "公报",                    // 公报 | 决议 | 报告 | 会议通稿
  "tags": ["十五五规划"],
  "summary": "120-200 字，只陈述会议做了什么，不含评论",
  "keyPoints": ["来自官方通稿的要点，一条一句"],
  "fullTextUrl": "https://www.gov.cn/...",   // fetch-text 据此抓正文
  "fullTextStatus": "verbatim",              // verbatim | excerpt | link-only
  "sources": [
    { "title": "", "publisher": "新华社", "url": "", "publishedAt": "2025-10-23", "type": "official" }
  ],
  "analyses": [
    {
      "author": "", "platform": "微信公众号", "title": "", "url": "",
      "publishedAt": "", "kind": "official-commentary|institutional-research|individual-blogger",
      "takeaways": ["…"], "quote": "原文中的一句话"
    }
  ],
  "audiences": [{ "group": "学生干部", "points": ["…"] }],
  "notes": "不确定之处写这里"
}
```

群体解读放在 `data/audiences.json`，按会议 id 归档；拆解放在 `data/research/analyses*.json`，
用 `meetingHint` 写会议名称（`data/aliases.json` 里可以配别名）。

## 群体解读怎么写

- 每场会议挑 4-6 个**最相关**的群体，不要每场都用同一套；
- 每条 25-60 字，落到「该关注什么 / 可能要做什么 / 风险在哪」；
- 禁止「深入学习领会」「提高政治站位」这类可以套到任何会议上的句子；
- 不许编造原文没有的数字、政策、时间点；推演用「可能」「大概率」「值得留意」。

## 提交前自检

```bash
node tools/build.mjs        # 0 error；警告里不应有「缺少官方来源」
node tools/check-links.mjs  # 新增链接必须可访问
node tools/test-render.mjs  # 页面能正常渲染
```

## 提交 PR

- 一个 PR 只做一件事（补会议 / 修数据 / 改界面），便于 review；
- 说明里写清：加了哪些会议、数据来源链接、你核验过什么；
- 数据纠错请附官方链接与原文截图/摘录。
