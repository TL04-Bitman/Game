@echo off
setlocal
chcp 65001 >nul
cd /d "%~dp0"

rem lab3 uses 8766 so that it does not clash with lab2 (8765).
set "PORT=8766"
set "URL=http://127.0.0.1:%PORT%/"

if not exist "index.html" (
  echo [ERROR] index.html not found.
  echo Put this script in the build\web-desktop directory.
  pause
  exit /b 1
)

set "RUNNING=0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "if (Get-NetTCPConnection -LocalPort %PORT% -State Listen -ErrorAction SilentlyContinue) { exit 0 } else { exit 1 }"
if not errorlevel 1 set "RUNNING=1"

if "%RUNNING%"=="1" (
  echo [INFO] Server is already running on port %PORT%.
  goto open
)

where python >nul 2>nul
if not errorlevel 1 (
  set "PY=python"
) else (
  where py >nul 2>nul
  if not errorlevel 1 (
    set "PY=py -3"
  ) else (
    echo [ERROR] Python 3 was not found.
    echo Install Python 3 and enable "Add Python to PATH", then try again.
    pause
    exit /b 1
  )
)

echo [INFO] Starting HTTP server on port %PORT% ...
start "Lab3 Maze Treasure Server" /min cmd /c "%PY% -m http.server %PORT% --bind 127.0.0.1"

echo [INFO] Waiting for the server to become ready ...
powershell -NoProfile -ExecutionPolicy Bypass -Command "$u='%URL%'; for($i=0;$i -lt 50;$i++){ try { $r=Invoke-WebRequest -Uri $u -UseBasicParsing -TimeoutSec 1; if($r.StatusCode -eq 200){ exit 0 } } catch {}; Start-Sleep -Milliseconds 200 }; exit 1"
if errorlevel 1 (
  echo [ERROR] Server did not start in time.
  echo Check whether port %PORT% is blocked or already used by another program.
  pause
  exit /b 1
)

:open
echo [INFO] Opening %URL%
start "" "%URL%"
exit /b 0
