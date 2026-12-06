# 构建实验二的 Windows 桌面（原生窗口）版本。
# 用法（在仓库根目录）：
#   powershell -ExecutionPolicy Bypass -File .\experiments\lab2-hero-run\build-windows.ps1
#   powershell -ExecutionPolicy Bypass -File .\experiments\lab2-hero-run\build-windows.ps1 -Configuration Debug
#   powershell -ExecutionPolicy Bypass -File .\experiments\lab2-hero-run\build-windows.ps1 -SkipCreator   # 只重编 C++（改过脚本后仍要跑一次完整构建）
#   powershell -ExecutionPolicy Bypass -File .\experiments\lab2-hero-run\build-windows.ps1 -SkipCreator -Dist -Zip
#       # 额外把 exe + dll + Resources 复制到 dist\英雄快跑\ 并打成 dist\英雄快跑-Windows.zip（交作业用）
#
# 流程：Cocos Creator CLI 导出 native 工程（生成 build\windows\proj\*.sln）
#       -> MSBuild 编译 x64 -> 输出 build\windows\proj\<Config>\lab2-hero-run.exe
#
# 默认 Release：引擎不开 V8 调试器，进程不会监听调试端口，首次运行不会弹 Windows 防火墙。
# Debug 版带 CC_DEBUG 与 V8 inspector（6086 调试端口），系统会弹一次防火墙授权，属正常现象。
param(
    [ValidateSet('Debug', 'Release')]
    [string]$Configuration = 'Release',
    [switch]$SkipCreator,
    [switch]$Dist,   # 复制成可直接拷走的发布目录
    [switch]$Zip     # 与 -Dist 一起用：再打一个 zip
)
$ErrorActionPreference = 'Stop'

$project = $PSScriptRoot
$creator = Join-Path $env:USERPROFILE 'Cocos\Creator\3.8.8\CocosCreator.exe'
$buildDir = Join-Path $project 'build\windows'
$exePath = Join-Path $buildDir "proj\$Configuration\lab2-hero-run.exe"

# ---------------------------------------------------------------- 1. Creator 导出 native 工程
if (-not $SkipCreator) {
    if (-not (Test-Path $creator)) {
        throw "未找到 Cocos Creator 3.8.8：$creator"
    }
    # 当前终端若把 Electron 当作 Node 启动，Creator 会报 "bad option: --project"。
    Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
    Remove-Item Env:ELECTRON_NO_ATTACH_CONSOLE -ErrorAction SilentlyContinue

    $debugFlag = if ($Configuration -eq 'Debug') { 'true' } else { 'false' }
    Write-Host "==> Cocos Creator 导出 Windows native 工程（debug=$debugFlag）" -ForegroundColor Cyan
    $creatorArgs = @(
        '--project', $project,
        '--build', "platform=windows;debug=$debugFlag;buildPath=project://build;outputName=windows"
    )
    # Creator 是 GUI 进程，不能用 $LASTEXITCODE 判断，必须显式等待进程结束。
    $startedAt = Get-Date
    $p = Start-Process -FilePath $creator -ArgumentList $creatorArgs -PassThru -Wait

    # Creator 3.8.8 原生导出成功时退出码也可能是 36（Electron 侧的历史遗留），
    # 且资源没变化时 data\ 下的文件不会重写，所以用“本次是否产生新的构建日志”判定成败。
    $builderLogs = Get-ChildItem (Join-Path $project 'temp\builder\log') -Filter 'windows*.log' -ErrorAction SilentlyContinue
    $logTime = ($builderLogs | Measure-Object -Property LastWriteTime -Maximum).Maximum
    $exported = $logTime -and ($logTime -ge $startedAt)
    if (-not $exported) {
        throw "Cocos Creator 导出失败（退出码 $($p.ExitCode)，temp\builder\log 无新日志）；详见 temp/logs/project.log"
    }
    if ($p.ExitCode -ne 0) {
        Write-Host "    [WARN] Creator 退出码 $($p.ExitCode)，但产物已更新，继续编译" -ForegroundColor Yellow
    }
}
else {
    Write-Host '==> 跳过 Creator 导出，直接复用 build\windows\proj' -ForegroundColor Yellow
}

$sln = Get-ChildItem (Join-Path $buildDir 'proj') -Filter *.sln -ErrorAction SilentlyContinue |
    Select-Object -First 1
if (-not $sln) {
    throw "未找到 CMake 生成的可视化工程（build\windows\proj\*.sln）；请先不带 -SkipCreator 运行本脚本。"
}

# ---------------------------------------------------------------- 2. MSBuild 编译 x64
$vswhere = Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'
$msbuild = $null
if (Test-Path $vswhere) {
    $msbuild = & $vswhere -latest -products * -requires Microsoft.Component.MSBuild `
        -find 'MSBuild\**\Bin\MSBuild.exe' | Select-Object -First 1
}
if (-not $msbuild -and (Test-Path 'E:\vs\MSBuild\Current\Bin\MSBuild.exe')) {
    $msbuild = 'E:\vs\MSBuild\Current\Bin\MSBuild.exe'
}
if (-not $msbuild -or -not (Test-Path $msbuild)) {
    throw '未找到 MSBuild.exe，请确认已安装 Visual Studio 2022 的“使用 C++ 的桌面开发”工作负载。'
}

Write-Host "==> MSBuild 编译 $($sln.Name) [$Configuration|x64]（首次编译引擎约 8 分钟，增量几秒）" -ForegroundColor Cyan
Write-Host "    $msbuild" -ForegroundColor DarkGray
& $msbuild $sln.FullName "/p:Configuration=$Configuration" '/p:Platform=x64' /m /nologo /v:m
if ($LASTEXITCODE -ne 0) {
    throw "MSBuild 编译失败，退出码 $LASTEXITCODE"
}

# ---------------------------------------------------------------- 3. 结果
if (-not (Test-Path $exePath)) {
    throw "编译进程结束，但未找到可执行文件：$exePath"
}
Write-Host ''
Write-Host "构建完成：$exePath" -ForegroundColor Green
Write-Host "双击 启动实验二（Windows）.bat 即可开始游戏，或直接运行上面的 exe。" -ForegroundColor Green

# ---------------------------------------------------------------- 4. 可选：发布目录 / 压缩包
# exe 必须与 dll、Resources\ 同级才能跑，单独拷一个 exe 会给别人（没有 VS 运行库、找不到资源）。
if ($Dist) {
    $srcDir = Split-Path -Parent $exePath
    $stamp = Get-Date -Format 'yyyyMMdd-HHmm'
    $outDir = Join-Path $project "dist\英雄快跑-$Configuration-$stamp"

    Write-Host ''
    Write-Host "==> 复制发布目录：$outDir" -ForegroundColor Cyan
    New-Item -ItemType Directory -Force -Path $outDir | Out-Null
    # 只取运行必需的：exe + 全部 dll + Resources\（跳过 .lib/.exp/.pdb 等编译中间产物）
    Get-ChildItem $srcDir -File | Where-Object { $_.Extension -in '.exe', '.dll' } |
        Copy-Item -Destination $outDir -Force
    Copy-Item (Join-Path $srcDir 'Resources') $outDir -Recurse -Force

    # 发布目录里的启动器只负责“切到自身目录再启动”（原生程序按工作目录找 Resources\）。
    $launcher = @"
@echo off
cd /d "%~dp0"
start "" "%~dp0lab2-hero-run.exe"
"@
    Set-Content -Path (Join-Path $outDir '启动英雄快跑.bat') -Value $launcher -Encoding ASCII

    $files = Get-ChildItem $outDir -Recurse -File
    $mb = [math]::Round((($files | Measure-Object Length -Sum).Sum / 1MB), 1)
    Write-Host ("    {0} 个文件，共 {1} MB" -f $files.Count, $mb) -ForegroundColor Green

    # 注意：$zip 与参数 $Zip 是同一个变量（PowerShell 变量名不区分大小写），
    # 直接赋值会因 switch 类型的参数不可改而报错，所以这里用 $zipPath。
    if ($Zip) {
        $zipPath = "$outDir.zip"
        Write-Host "==> 打包：$zipPath" -ForegroundColor Cyan
        Compress-Archive -Path (Join-Path $outDir '*') -DestinationPath $zipPath -CompressionLevel Optimal -Force
        Write-Host ("    {0} MB" -f [math]::Round((Get-Item $zipPath).Length / 1MB, 1)) -ForegroundColor Green
    }
}
