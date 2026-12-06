@echo off
setlocal EnableExtensions
chcp 65001 >nul
cd /d "%~dp0"

title 实验三 迷宫寻宝 - 一键启动
set "BUILD_DIR=%~dp0build\web-desktop"
set "BUILD_PS1=%~dp0build-web.ps1"
set "TEMPLATE=%~dp0tools\start-web-desktop.bat"

echo ============================================================
echo  实验三：游戏中的人工智能 —— 迷宫寻宝（A* 寻路）
echo  目录：%~dp0
echo ============================================================
echo.

rem 1) 没有 Web 构建时，先询问是否调用 Cocos Creator 构建。
rem    注意：不能用 if (... ) 块套 set/判断，块内 %VAR% 取的是解析前的旧值。
if exist "%BUILD_DIR%\index.html" goto have_build

echo [WARN] 未找到 Web 构建产物：build\web-desktop\index.html
echo [WARN] 需要用 Cocos Creator 3.8.8 命令行构建，约 1~3 分钟。
echo.
set "DO_BUILD="
if /i "%~1"=="/y" set "DO_BUILD=1"
if /i "%~1"=="/build" set "DO_BUILD=1"
if /i "%~1"=="--build" set "DO_BUILD=1"
if defined DO_BUILD goto build
set /p "DO_BUILD=现在构建吗？输入 Y 开始构建，直接回车退出："
if /i "%DO_BUILD%"=="Y" goto build
if /i "%DO_BUILD%"=="1" goto build

echo [INFO] 已取消。之后可再次双击本脚本并选择构建，或手动执行：
echo        powershell -ExecutionPolicy Bypass -File "%BUILD_PS1%"
echo.
pause
exit /b 1

:build
if not exist "%BUILD_PS1%" (
    echo [ERROR] 未找到构建脚本：%BUILD_PS1%
    pause
    exit /b 1
)

echo [INFO] 正在调用 Cocos Creator 构建 Web Desktop 版 ...
powershell -NoProfile -ExecutionPolicy Bypass -File "%BUILD_PS1%"
if errorlevel 1 (
    echo [ERROR] 构建失败，请查看上面的输出或 temp\logs\project.log
    pause
    exit /b 1
)
if not exist "%BUILD_DIR%\index.html" (
    echo [ERROR] 构建进程已结束，但未找到 %BUILD_DIR%\index.html
    pause
    exit /b 1
)

:have_build

rem 2) 产物里的一键启动脚本文件名带中文，这里用通配符查找，避免代码页问题。
set "LAUNCHER="
for %%F in ("%BUILD_DIR%\*.bat") do set "LAUNCHER=%%~fF"
if not defined LAUNCHER (
    if exist "%TEMPLATE%" (
        echo [INFO] 产物缺少启动脚本，正在从 tools 复制 ...
        copy /y "%TEMPLATE%" "%BUILD_DIR%\start-web-desktop.bat" >nul
        for %%F in ("%BUILD_DIR%\*.bat") do set "LAUNCHER=%%~fF"
    )
)
if not defined LAUNCHER (
    echo [ERROR] 未找到可用的启动脚本，请重新运行构建：
    echo        powershell -ExecutionPolicy Bypass -File "%BUILD_PS1%"
    pause
    exit /b 1
)

rem 3) 交给产物里的脚本：检查 8766 端口 -> 必要时起 python -m http.server -> 打开浏览器。
echo [INFO] 使用启动脚本：%LAUNCHER%
call "%LAUNCHER%"
if errorlevel 1 (
    echo [ERROR] 启动失败，请检查上面的错误信息。
    pause
    exit /b 1
)
exit /b 0
