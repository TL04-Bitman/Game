# Cocos Creator 3.8.8 环境自检
# 用法：.\verify-env.ps1
. (Join-Path $PSScriptRoot 'env.ps1')

Write-Host "`n== 路径检查 ==" -ForegroundColor Cyan

$checks = [ordered]@{
    'CocosCreator.exe' = (Join-Path $env:COCOS_CREATOR_HOME 'CocosCreator.exe')
    'snapshot_blob.bin' = (Join-Path $env:COCOS_CREATOR_HOME 'snapshot_blob.bin')
    'JDK 17 (java.exe)' = (Join-Path $env:JAVA_HOME 'bin\java.exe')
    'Android SDK (adb.exe)' = (Join-Path $env:ANDROID_HOME 'platform-tools\adb.exe')
    'sdkmanager.bat' = (Join-Path $env:ANDROID_HOME 'cmdline-tools\latest\bin\sdkmanager.bat')
    'NDK source.properties' = (Join-Path $env:ANDROID_NDK_HOME 'source.properties')
    'SDK CMake 3.22.1' = (Join-Path $env:ANDROID_HOME 'cmake\3.22.1\bin\cmake.exe')
    'VS2022 cl.exe' = 'E:\vs\VC\Tools\MSVC\14.44.35207\bin\Hostx64\x64\cl.exe'
}

foreach ($item in $checks.GetEnumerator()) {
    if (Test-Path $item.Value) {
        Write-Host ("  [OK]   {0}" -f $item.Key) -ForegroundColor Green
    } else {
        Write-Host ("  [MISS] {0} -> {1}" -f $item.Key, $item.Value) -ForegroundColor Red
    }
}

Write-Host "`n== 版本检查 ==" -ForegroundColor Cyan
cmd /c "`"$env:JAVA_HOME\bin\java.exe`" -version 2>&1"
cmd /c "`"$env:ANDROID_HOME\platform-tools\adb.exe`" version 2>&1"
cmd /c "`"$env:ANDROID_HOME\cmdline-tools\latest\bin\sdkmanager.bat`" --version 2>&1"
cmd /c "`"$env:ANDROID_HOME\cmake\3.22.1\bin\cmake.exe`" --version 2>&1"

$creatorVersion = (Get-Item (Join-Path $env:COCOS_CREATOR_HOME 'CocosCreator.exe')).VersionInfo.ProductVersion
Write-Host ("  CocosCreator = {0}" -f $creatorVersion)
Write-Host ("  NDK          = {0}" -f (Get-Content (Join-Path $env:ANDROID_NDK_HOME 'source.properties') | Select-String 'Pkg.Revision').Line)

Write-Host "`n自检完成。" -ForegroundColor Green
