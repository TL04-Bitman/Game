# 构建实验二的 Web Desktop 版本。
# 用法（在仓库根目录）：powershell -ExecutionPolicy Bypass -File .\experiments\lab2-hero-run\build-web.ps1
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path $PSScriptRoot '..\..')
$project = Join-Path $PSScriptRoot ''
$creator = Join-Path $env:USERPROFILE 'Cocos\Creator\3.8.8\CocosCreator.exe'
if (-not (Test-Path $creator)) {
    throw "未找到 Cocos Creator 3.8.8：$creator"
}

# 当前终端若把 Electron 当作 Node 启动，Creator 会报 "bad option: --project"。
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
Remove-Item Env:ELECTRON_NO_ATTACH_CONSOLE -ErrorAction SilentlyContinue

# Creator 是 GUI 进程，不能用 $LASTEXITCODE 判断；而且 3.8.8 无头构建结束后
# 即使产物完整也会返回 36，所以这里按"产物是否刷新"来判定成功，退出码只做提示。
$stamp = (Get-Date).AddMinutes(-3)
$args = @(
    '--project', $project,
    '--build', 'platform=web-desktop;debug=true;buildPath=project://build;outputName=web-desktop'
)
$p = Start-Process -FilePath $creator -ArgumentList $args -PassThru -Wait
$output = Join-Path $PSScriptRoot 'build\web-desktop\index.html'
$bundle = Join-Path $PSScriptRoot 'build\web-desktop\assets\main\index.js'
if (-not (Test-Path $output)) {
    throw "构建进程结束，但未找到输出：$output；详见 temp/logs/project.log"
}
if (-not (Test-Path $bundle)) {
    throw "构建输出里缺少脚本包：$bundle"
}
if ((Get-Item $bundle).LastWriteTime -lt $stamp) {
    throw "脚本包没有刷新（$bundle），构建可能被中断；详见 temp/logs/project.log"
}
if ($p.ExitCode -ne 0) {
    Write-Host "提示：Creator 退出码 $($p.ExitCode)（3.8.8 无头构建后的常规退出码），产物已校验为最新。" -ForegroundColor DarkYellow
}
Write-Host '构建完成：experiments/lab2-hero-run/build/web-desktop/' -ForegroundColor Green

