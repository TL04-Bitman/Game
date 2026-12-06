$ErrorActionPreference = 'Stop'

$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$shared = Join-Path (Split-Path -Parent $here) 'shared'
$outDir = Join-Path $here 'build'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

# 找 vcvars64.bat：本机的 VS 装在非默认盘（E:\vs），没有 vswhere，
# 所以按 vswhere -> 开发者命令行 -> PATH 里的 cl.exe -> 各盘符常见目录 依次尝试。
function Find-VcVars64 {
    $vswherePaths = @(
        (Join-Path ${env:ProgramFiles(x86)} 'Microsoft Visual Studio\Installer\vswhere.exe'),
        (Join-Path $env:ProgramFiles 'Microsoft Visual Studio\Installer\vswhere.exe')
    )
    foreach ($vswhere in $vswherePaths) {
        if ($vswhere -and (Test-Path $vswhere)) {
            $vsPath = & $vswhere -latest -products '*' -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath | Select-Object -First 1
            if ($vsPath) {
                $vcvars = Join-Path $vsPath 'VC\Auxiliary\Build\vcvars64.bat'
                if (Test-Path $vcvars) {
                    return $vcvars
                }
            }
        }
    }

    if ($env:VCINSTALLDIR) {
        $vcvars = Join-Path $env:VCINSTALLDIR 'Auxiliary\Build\vcvars64.bat'
        if (Test-Path $vcvars) {
            return $vcvars
        }
    }

    $cl = Get-Command cl.exe -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($cl) {
        # ...\VC\Tools\MSVC\<ver>\bin\Hostx64\x64\cl.exe -> ...\VC\Auxiliary\Build\vcvars64.bat
        $vcDir = Split-Path -Parent (Split-Path -Parent (Split-Path -Parent (Split-Path -Parent $cl.Source)))
        $vcvars = Join-Path $vcDir 'Auxiliary\Build\vcvars64.bat'
        if (Test-Path $vcvars) {
            return $vcvars
        }
    }

    $patterns = @(
        '*\VC\Auxiliary\Build\vcvars64.bat',
        'Microsoft Visual Studio\*\*\VC\Auxiliary\Build\vcvars64.bat',
        'Program Files\Microsoft Visual Studio\*\*\VC\Auxiliary\Build\vcvars64.bat',
        'Program Files (x86)\Microsoft Visual Studio\*\*\VC\Auxiliary\Build\vcvars64.bat'
    )
    foreach ($root in (Get-PSDrive -PSProvider FileSystem).Root) {
        foreach ($pattern in $patterns) {
            $hit = Get-Item -Path (Join-Path $root $pattern) -ErrorAction SilentlyContinue | Select-Object -First 1
            if ($hit) {
                return $hit.FullName
            }
        }
    }
    return $null
}

$vcvars = Find-VcVars64
if (-not $vcvars) {
    throw "vcvars64.bat not found. Please install Visual Studio 2022 with C++ build tools."
}

$cmd = "call `"$vcvars`" >nul 2>nul && cl /nologo /std:c++17 /utf-8 /EHsc /O2 /W3 /DUNICODE /D_UNICODE " +
       "`"$here\main.cpp`" `"$shared\MapData.cpp`" `"$shared\MapRenderer.cpp`" " +
       "/Fe`"$outDir\Lab1IsometricMap.exe`" /Fo$outDir\ " +
       "/link /SUBSYSTEM:WINDOWS user32.lib gdi32.lib"

Write-Host "vcvars64: $vcvars"
Write-Host "Building lab 1 Win32 preview..."
# 本机没装 vswhere.exe，vcvars64.bat 内部会往 stderr 抱怨一句；用 2>&1 合并，
# 免得 $ErrorActionPreference = 'Stop' 把这条 stderr 当成脚本错误。
$prevErrorAction = $ErrorActionPreference
$ErrorActionPreference = 'Continue'
cmd.exe /c $cmd 2>&1 | ForEach-Object { Write-Host $_ }
$buildCode = $LASTEXITCODE
$ErrorActionPreference = $prevErrorAction
if ($buildCode -ne 0) {
    throw "Build failed with exit code $buildCode"
}

$exe = Join-Path $outDir 'Lab1IsometricMap.exe'
Write-Host "Build OK: $exe"
exit 0
