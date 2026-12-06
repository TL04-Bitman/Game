# Cocos Creator 3.8.8 开发环境（仅在当前 PowerShell 会话生效）
# 用法：在项目根目录执行  . .\env.ps1
# 说明：本机无管理员权限，所有组件均安装在用户目录。

# VS Code 终端会注入 ELECTRON_RUN_AS_NODE=1；
# 它会让 CocosCreator.exe 以 Node 模式启动并报 "bad option: --project"，必须先清除。
Remove-Item Env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
Remove-Item Env:ELECTRON_NO_ATTACH_CONSOLE -ErrorAction SilentlyContinue

$CocosHome   = 'C:\Users\33006\Cocos'
$JdkHome     = Join-Path $CocosHome 'jdk17\jdk-17.0.20.1+1'
$CreatorHome = Join-Path $CocosHome 'Creator\3.8.8'
$AndroidSdk  = Join-Path $env:LOCALAPPDATA 'Android\Sdk'
$AndroidNdk  = Join-Path $AndroidSdk 'ndk\22.1.7171670'

foreach ($p in @($JdkHome, $CreatorHome, $AndroidSdk, $AndroidNdk)) {
    if (-not (Test-Path $p)) {
        Write-Warning "路径不存在，请检查安装: $p"
    }
}

$env:JAVA_HOME          = $JdkHome
$env:ANDROID_HOME       = $AndroidSdk
$env:ANDROID_SDK_ROOT   = $AndroidSdk
$env:ANDROID_NDK_HOME   = $AndroidNdk
$env:NDK_ROOT           = $AndroidNdk
$env:COCOS_CREATOR_HOME = $CreatorHome

# 将 JDK17 / adb / sdkmanager / Creator 放到 PATH 最前面，避免命中系统里的 JDK 23
$prepend = @(
    (Join-Path $JdkHome 'bin'),
    (Join-Path $AndroidSdk 'platform-tools'),
    (Join-Path $AndroidSdk 'cmdline-tools\latest\bin'),
    $CreatorHome
)
$current = ($env:PATH -split ';') | Where-Object { $_ -and ($_ -notin $prepend) }
$env:PATH = ($prepend + $current) -join ';'

Write-Host 'Cocos Creator 3.8.8 环境已加载：' -ForegroundColor Green
Write-Host "  JAVA_HOME          = $env:JAVA_HOME"
Write-Host "  ANDROID_HOME       = $env:ANDROID_HOME"
Write-Host "  ANDROID_NDK_HOME   = $env:ANDROID_NDK_HOME"
Write-Host "  COCOS_CREATOR_HOME = $env:COCOS_CREATOR_HOME"
Write-Host ''
Write-Host '验证：java -version / adb version / sdkmanager --version' -ForegroundColor DarkGray
