# 上架到 GitHub

这份文件说明怎么把项目变成 GitHub 仓库并发布成网站。**不需要改任何代码**。

## 0. 前置

- 装 Git：<https://git-scm.com/downloads>（Windows 装完会带 Git Bash）
- 有 GitHub 账号
- 项目目录：`走近国家/`（就是本文件所在目录的上一层）

## 1. 本地初始化

在项目目录里打开终端（Windows：在地址栏输入 `cmd` 回车），执行：

```bash
git init
git add .
git commit -m "feat: 走近国家 v1.0.0 — 党和国家重要会议观察"
git branch -M main
```

> 首次使用 git 需要先设置身份：
> `git config --global user.name "你的名字"` 和 `git config --global user.email "你的邮箱"`

## 2. 在 GitHub 建仓库

网页端 <https://github.com/new>：

- Repository name：`zoujin-guojia`（或任意名字）
- 可见性：Public（要公开数据就选这个）
- **不要**勾选 "Add a README / .gitignore / license"（本地已经有了）

建好后复制仓库地址，然后：

```bash
git remote add origin https://github.com/<你的用户名>/zoujin-guojia.git
git push -u origin main
```

> 如果提示要密码，用 **Personal Access Token** 代替密码：
> GitHub → Settings → Developer settings → Personal access tokens → Generate new token（勾 `repo`）。

## 3. 开启 GitHub Pages（自动发布网站）

1. 仓库 → **Settings → Pages**
2. **Source** 选 **GitHub Actions**
3. 到 **Actions** 标签页，等 `部署到 GitHub Pages` 跑完
4. 站点地址：`https://<你的用户名>.github.io/zoujin-guojia/`

`pages.yml` 只发布会用到的东西（`index.html` + `assets/` + `data/bundle.js`），
不会把 19 万字的原文 txt 一起推上去。

## 4. 开启每日自动更新

`.github/workflows/update.yml` 需要能往仓库里提交数据，所以：

1. 仓库 → **Settings → Actions → General**
2. 找到 **Workflow permissions**，选 **Read and write permissions** → Save
3. 到 **Actions** 标签页，选 `每日更新数据` → **Run workflow** 手动试一次

跑完会自动提交一条 `chore(data): 自动更新 YYYY-MM-DD`。

> 定时任务用 UTC 写：`0 0 * * *` = 北京时间 08:00。
> GitHub 的定时任务在仓库长期无活动时可能被暂停，介意的话可加一个每月手动触发。

## 5. 可选：飞书凭据（不要提交）

飞书直推不在 CI 里跑，只在你本机用：

```bash
copy data\feishu.example.json data\feishu.json
# 编辑 data/feishu.json 填入 app_id / app_secret
node tools/feishu.mjs --check
node tools/feishu.mjs --push
```

`data/feishu.json` 已在 `.gitignore` 里，不会进仓库。

## 6. 常见问题

**中文文件名会不会有问题？**
不会。仓库、Actions、Pages 都支持 UTF-8 路径；`.gitattributes` 已统一换行符。

**仓库会不会太大？**
当前约 2 MB（主要是 `data/bundle.js` 1 MB + 原文 txt 0.6 MB），远低于 GitHub 限制。

**Pages 打开是 404？**
确认 Source 选的是 GitHub Actions，并且 `部署到 GitHub Pages` 这个 workflow 已经成功；
项目站点路径要带仓库名（`/zoujin-guojia/`），不能只访问根域名。

**Actions 里 `git push` 失败（403）？**
回到第 4 步，把 Workflow permissions 改成 Read and write。

**想换许可证？**
改 `LICENSE`（代码）和 `DATA-LICENSE.md`（数据）两个文件即可，README 里的徽章链接也指向它们。
