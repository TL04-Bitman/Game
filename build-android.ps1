# 命令行构建 Android（Cocos Creator 3.8.8）
# 用法：.\build-android.ps1            # debug
#       .\build-android.ps1 -Mode release
# 产物：build\android\proj（可用 Android Studio 打开），
#       APK 在 build\android\proj\app\build\outputs\apk 或 build\android\build\app\publish
param(
    [ValidateSet('debug', 'release')]
    [string]$Mode = 'debug'
)

. (Join-Path $PSScriptRoot 'env.ps1')

$exe = Join-Path $env:COCOS_CREATOR_HOME 'CocosCreator.exe'
$logDir = Join-Path $PSScriptRoot 'build\logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null

# 以项目内配置为基础，写入本次构建的临时配置（不修改原文件）
$config = Get-Content (Join-Path $PSScriptRoot 'build-config-android.json') -Raw | ConvertFrom-Json
$config.debug = ($Mode -eq 'debug')
$config.packages.android.sdkPath  = $env:ANDROID_HOME.Replace('\', '/')
$config.packages.android.ndkPath  = $env:ANDROID_NDK_HOME.Replace('\', '/')
$config.packages.android.javaHome = $env:JAVA_HOME.Replace('\', '/')
$tmpConfig = Join-Path $logDir 'android-config.json'
[IO.File]::WriteAllText($tmpConfig, ($config | ConvertTo-Json -Depth 10), (New-Object Text.UTF8Encoding($false)))

$stdout = Join-Path $logDir "android-$Mode.out.log"
$stderr = Join-Path $logDir "android-$Mode.err.log"

Write-Host "构建 android ($Mode) ..." -ForegroundColor Cyan
$proc = Start-Process -FilePath $exe `
    -ArgumentList @('--project', $PSScriptRoot, '--build', "configPath=$tmpConfig") `
    -PassThru -Wait -NoNewWindow `
    -RedirectStandardOutput $stdout -RedirectStandardError $stderr

Write-Host "Creator 退出码: $($proc.ExitCode)"
Write-Host "日志: $stdout"

switch ($proc.ExitCode) {
    36 { Write-Host '构建成功：build\android' -ForegroundColor Green }
    32 { Write-Host '构建参数不合法，请查看日志' -ForegroundColor Red }
    34 { Write-Host '构建过程出错，请查看日志' -ForegroundColor Red }
    default { Write-Host '未知退出码，请查看日志' -ForegroundColor Yellow }
}
exit $proc.ExitCode
