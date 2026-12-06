# 命令行构建 Web Desktop（Cocos Creator 3.8.8）
# 用法：.\build-web.ps1            # debug
#       .\build-web.ps1 -Mode release
param(
    [ValidateSet('debug', 'release')]
    [string]$Mode = 'debug'
)

. (Join-Path $PSScriptRoot 'env.ps1')

$exe    = Join-Path $env:COCOS_CREATOR_HOME 'CocosCreator.exe'
$logDir = Join-Path $PSScriptRoot 'build\logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$stdout = Join-Path $logDir "web-$Mode.out.log"
$stderr = Join-Path $logDir "web-$Mode.err.log"

$debugValue = ($Mode -eq 'debug')

# 生成构建配置：debug 必须是布尔值，不能用字符串 "true"/"false"（否则会被默认成 true）
$config = [ordered]@{
    platform   = 'web-desktop'
    debug      = $debugValue
    buildPath  = 'project://build'
    outputName = 'web-desktop'
    packages   = [ordered]@{}
}
$configPath = Join-Path $logDir "web-$Mode-config.json"
[IO.File]::WriteAllText($configPath, ($config | ConvertTo-Json -Depth 8), (New-Object Text.UTF8Encoding($false)))
$buildArgs = "configPath=$configPath"


Write-Host "构建 web-desktop ($Mode) ..." -ForegroundColor Cyan
$proc = Start-Process -FilePath $exe `
    -ArgumentList @('--project', $PSScriptRoot, '--build', $buildArgs) `
    -PassThru -Wait -NoNewWindow `
    -RedirectStandardOutput $stdout -RedirectStandardError $stderr

Write-Host "Creator 退出码: $($proc.ExitCode)"
Write-Host "日志: $stdout"

switch ($proc.ExitCode) {
    36 { Write-Host '构建成功：build\web-desktop' -ForegroundColor Green }
    32 { Write-Host '构建参数不合法，请查看日志' -ForegroundColor Red }
    34 { Write-Host '构建过程出错，请查看日志' -ForegroundColor Red }
    default { Write-Host '未知退出码，请查看日志' -ForegroundColor Yellow }
}
exit $proc.ExitCode
