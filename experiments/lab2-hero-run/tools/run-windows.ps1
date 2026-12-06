# 启动《英雄快跑》Windows 原生窗口版（被 启动实验二（Windows）.bat 调用，也可单独运行）。
#
# 功能：
#   1. 定位 exe：优先 build\windows\proj\Release\lab2-hero-run.exe，
#      找不到就退回到 dist\英雄快跑-*\ 里最新的发布目录；
#   2. 检查“脚本是否比 exe 旁边的 Resources\assets\main\index.js 新”——
#      Cocos 原生版把 TS 编译后的脚本打进 Resources\，改了 .ts 却不重新构建，
#      双击运行的还是旧素材，因此这里会提示（或按 -Rebuild 直接）重新构建；
#   3. 以 exe 所在目录为工作目录启动游戏（原生程序按相对路径找 Resources\）。
#
# 用法：
#   powershell -ExecutionPolicy Bypass -File .\tools\run-windows.ps1          # 直接启动
#   powershell -ExecutionPolicy Bypass -File .\tools\run-windows.ps1 -Rebuild # 强制重新构建再启动
#   powershell -ExecutionPolicy Bypass -File .\tools\run-windows.ps1 -CheckOnly  # 只做检查，不启动
param(
    [switch]$Rebuild,     # 无条件重新构建（Creator 导出 + MSBuild）
    [switch]$NoPrompt,    # 需要构建时不询问，直接构建
    [switch]$CheckOnly,   # 只检查状态并打印，不构建也不启动
    [string]$Configuration = 'Release'
)
$ErrorActionPreference = 'Stop'
$project = Resolve-Path (Join-Path $PSScriptRoot '..')

function Find-Exe {
    param([string]$Root, [string]$Configuration)
    $direct = Join-Path $Root "build\windows\proj\$Configuration\lab2-hero-run.exe"
    if (Test-Path $direct) { return (Get-Item $direct) }
    $dist = Join-Path $Root 'dist'
    if (Test-Path $dist) {
        $found = Get-ChildItem $dist -Directory -Filter '英雄快跑-*' -ErrorAction SilentlyContinue |
            Sort-Object LastWriteTime -Descending |
            ForEach-Object { Join-Path $_.FullName 'lab2-hero-run.exe' } |
            Where-Object { Test-Path $_ } |
            Select-Object -First 1
        if ($found) { return (Get-Item $found) }
    }
    return $null
}

$exe = Find-Exe -Root $project -Configuration $Configuration
$data = if ($exe) { Join-Path $exe.DirectoryName 'Resources\assets\main\index.js' } else { $null }

# 源码（脚本 + 场景）里最新的一次修改时间，用来判断 Resources 是否过期。
$sources = @(
    Get-ChildItem (Join-Path $project 'assets\scripts') -Filter *.ts -File -ErrorAction SilentlyContinue
    Get-Item (Join-Path $project 'assets\main.scene') -ErrorAction SilentlyContinue
) | Where-Object { $_ }
$sourceTime = ($sources | Measure-Object -Property LastWriteTime -Maximum).Maximum

$needBuild = $false
$reason = ''
if (-not $exe) {
    $needBuild = $true
    $reason = '还没有构建过 Windows 版（找不到 lab2-hero-run.exe）'
}
elseif (-not (Test-Path $data)) {
    $needBuild = $true
    $reason = "exe 旁边缺少 Resources\assets\main\index.js（发布目录不完整）：$($exe.DirectoryName)"
}
else {
    $dataTime = (Get-Item $data).LastWriteTime
    if ($sourceTime -and $sourceTime -gt $dataTime) {
        $needBuild = $true
        $reason = ('脚本比打包进去的资源新：assets 最新修改 {0:HH:mm:ss}，Resources 里的脚本包为 {1:HH:mm:ss}' -f $sourceTime, $dataTime)
    }
}

if ($exe) {
    Write-Host "可执行文件：$($exe.FullName)" -ForegroundColor DarkGray
    if (Test-Path $data) {
        Write-Host ('脚本包时间：{0:yyyy-MM-dd HH:mm:ss}（{1}）' -f (Get-Item $data).LastWriteTime, (Get-Item $data).Length) -ForegroundColor DarkGray
    }
    Write-Host ('源码最新：  {0:yyyy-MM-dd HH:mm:ss}' -f $sourceTime) -ForegroundColor DarkGray
}

if ($needBuild) {
    Write-Host "[WARN] $reason" -ForegroundColor Yellow
    Write-Host '       需要重新构建：Cocos Creator 导出 native 工程 + MSBuild 编译（增量约 1~2 分钟）。' -ForegroundColor Yellow
    if ($CheckOnly) { exit 2 }

    $buildScript = Join-Path $project 'build-windows.ps1'
    if (-not (Test-Path $buildScript)) { throw "未找到构建脚本：$buildScript" }

    $doBuild = [bool]$Rebuild
    if (-not $doBuild -and -not $NoPrompt) {
        $answer = Read-Host '现在构建吗？输入 Y 开始构建，直接回车退出'
        $doBuild = ($answer -match '^(y|Y|yes|YES|1)$')
    }
    if (-not $doBuild -and -not $NoPrompt) {
        Write-Host '[INFO] 已取消。之后可重新双击 启动实验二（Windows）.bat 并选择构建，或手动执行：' -ForegroundColor Yellow
        Write-Host "       powershell -ExecutionPolicy Bypass -File `"$buildScript`"" -ForegroundColor Yellow
        exit 1
    }

    Write-Host '==> 正在构建 Windows 原生版 ...' -ForegroundColor Cyan
    & $buildScript -Configuration $Configuration
    if ($LASTEXITCODE -ne 0 -and -not (Test-Path $exe.FullName)) {
        throw "构建失败（退出码 $LASTEXITCODE），详见 temp\logs\project.log"
    }
    $exe = Find-Exe -Root $project -Configuration $Configuration
    if (-not $exe) { throw '构建结束，但仍未找到 lab2-hero-run.exe' }
}
else {
    Write-Host '[OK] 资源与脚本均为最新。' -ForegroundColor Green
}

if ($CheckOnly) { exit 0 }

# Cocos 原生程序按“当前工作目录”找 Resources\，因此工作目录必须是 exe 所在目录。
Write-Host "启动：$($exe.FullName)" -ForegroundColor Green
Start-Process -FilePath $exe.FullName -WorkingDirectory $exe.DirectoryName | Out-Null
exit 0
