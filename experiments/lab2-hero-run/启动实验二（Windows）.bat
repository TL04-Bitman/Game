@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

title 实验二 英雄快跑 - 一键启动（Windows 原生窗口）

echo ============================================================
echo  实验二：二维游戏场景绘制 —— 英雄快跑（像素风）
echo  目录：%~dp0
echo ============================================================
echo.

rem 参数：/build（或 --build / -rebuild）表示无条件重新构建后再启动。
set "EXTRA="
if /i "%~1"=="/build" set "EXTRA=-Rebuild"
if /i "%~1"=="--build" set "EXTRA=-Rebuild"
if /i "%~1"=="-rebuild" set "EXTRA=-Rebuild"

rem 交给 tools\run-windows.ps1：
rem   找到 exe 且 Resources 里的脚本不比 assets 旧 -> 直接启动；
rem   否则提示（或按 /build 直接）重新构建，构建完再启动。
powershell -NoProfile -ExecutionPolicy Bypass -File "%~dp0tools\run-windows.ps1" %EXTRA%
set "CODE=%ERRORLEVEL%"

if not "%CODE%"=="0" (
    echo.
    if "%CODE%"=="2" (
        echo [INFO] 当前程序不是最新的，请重新双击本脚本并选择构建，或用：
        echo        "%~dp0启动实验二（Windows）.bat" /build
    ) else (
        echo [ERROR] 启动失败，退出码 %CODE%，请查看上面的提示。
    )
    echo.
    pause
    exit /b %CODE%
)

rem 游戏是独立窗口，这里立即退出，不占用命令行。
exit /b 0
