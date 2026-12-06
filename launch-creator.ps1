# 使用 3.8.8 专用环境启动 Cocos Creator，并打开当前项目
# 用法：.\launch-creator.ps1
param(
    [string]$ProjectPath = $PSScriptRoot
)

. (Join-Path $PSScriptRoot 'env.ps1')

$exe = Join-Path $env:COCOS_CREATOR_HOME 'CocosCreator.exe'
if (-not (Test-Path $exe)) {
    throw "未找到 CocosCreator.exe: $exe"
}

Write-Host "启动 Cocos Creator 3.8.8 ..." -ForegroundColor Cyan
Start-Process -FilePath $exe -ArgumentList @('--project', $ProjectPath)
