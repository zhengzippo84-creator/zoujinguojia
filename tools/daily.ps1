# 每日更新：发现新会议 → 抓原文 → 核验链接 → 重新打包
# 用法：powershell -ExecutionPolicy Bypass -File tools\daily.ps1
#       powershell -ExecutionPolicy Bypass -File tools\daily.ps1 -NoImport   只看有没有新会议
param([switch]$NoImport)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$extra = @()
if ($NoImport) { $extra += "--no-import" }
node tools/auto-update.mjs @extra

if ($LASTEXITCODE -eq 0) {
  Write-Host "完成。打开 index.html 即可看到最新数据。" -ForegroundColor Green
} else {
  Write-Host "更新过程中出现问题，请查看上面的输出。" -ForegroundColor Yellow
}
