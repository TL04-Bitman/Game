# 构建实验三的 Web Desktop 版本。
# 用法（在仓库根目录）：powershell -ExecutionPolicy Bypass -File .\experiments\lab3-maze-treasure\build-web.ps1
$ErrorActionPreference = 'Stop'
$project = Join-Path $PSScriptRoot ''
$creator = Join-Path $env:USERPROFILE 'Cocos\Creator\3.8.8\CocosCreator.exe'
if (-not (Test-Path $creator)) {
    throw "未找到 Cocos Creator 3.8.8：$creator"
}

# 当前终端若把 Electron 当作 Node 启动，Creator 会报 "bad option: --project"。
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
Remove-Item Env:ELECTRON_NO_ATTACH_CONSOLE -ErrorAction SilentlyContinue

# Creator 是 GUI 进程，不能用 $LASTEXITCODE 判断，必须显式等待进程结束。
$args = @(
    '--project', $project,
    '--build', 'platform=web-desktop;debug=true;buildPath=project://build;outputName=web-desktop'
)
$p = Start-Process -FilePath $creator -ArgumentList $args -PassThru -Wait

# Creator 3.8 的 CLI 退出码：36 = 构建成功，32 = 参数不合法，34 = 构建出错。
if ($p.ExitCode -ne 0 -and $p.ExitCode -ne 36) {
    throw "Cocos Creator 构建失败，退出码 $($p.ExitCode)；详情见 temp/logs/project.log"
}
$output = Join-Path $PSScriptRoot 'build\web-desktop\index.html'
if (-not (Test-Path $output)) {
    throw "构建进程结束，但未找到输出：$output"
}

# 把一键启动脚本放进产物目录（每次构建会清空 build/，所以由构建脚本负责复制）
# 文件名里的中文用字符码拼出来，避免脚本在不同代码页下解析出非法路径。
$launcher = Join-Path $PSScriptRoot 'tools\start-web-desktop.bat'
if (Test-Path $launcher) {
    $launcherName = ([string][char]0x542F + [char]0x52A8 + [char]0x5B9E + [char]0x9A8C + [char]0x4E09) + '.bat'  # 启动实验三.bat
    $target = Join-Path $PSScriptRoot ('build\web-desktop\' + $launcherName)
    Copy-Item -LiteralPath $launcher -Destination $target -Force
    Write-Host ("已复制启动脚本：" + $launcherName) -ForegroundColor Green
}

Write-Host '构建完成：experiments/lab3-maze-treasure/build/web-desktop/' -ForegroundColor Green
