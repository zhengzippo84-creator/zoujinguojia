@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo   未检测到 Node.js，无法启动本地更新服务。
  echo   你仍然可以双击 index.html 离线查看全部内容。
  echo   需要「一键更新」时，请先安装 Node.js 18+：https://nodejs.org/
  echo.
  pause
  exit /b 1
)
echo.
echo   正在启动「走近国家」本地服务，浏览器会自动打开…
echo   关闭这个窗口即停止服务。
echo.
node tools\serve.mjs --open
pause
