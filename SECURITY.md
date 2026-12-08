# 安全说明

## 凭据

- 飞书应用凭据只从环境变量 `FEISHU_APP_ID` / `FEISHU_APP_SECRET`，或本地文件 `data/feishu.json` 读取。
- `data/feishu.json` 已在 `.gitignore` 中，**不要提交**。仓库里只有示例文件 `data/feishu.example.json`。
- 如果误提交了凭据：立即在飞书开放平台重置 `app_secret`，并从 git 历史中清除该文件。

## 本地更新服务

`tools/serve.mjs` 只监听 `127.0.0.1`，不对外网开放；它会在本机执行 `node` 子进程来更新数据。
请不要把它改成 `0.0.0.0` 后暴露到公网。

## 数据可信度

本项目只抓取官方页面，并在页面上标注链接状态。如果你发现某条记录与官方原文不一致，
请按「数据纠错」模板提 issue，附上官方链接。
