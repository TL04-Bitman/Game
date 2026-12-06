# 启动 Windows 桌面版《英雄快跑》，按一次空格开始奔跑，然后截图到 PNG。
# 用法（在仓库根目录）：
#   powershell -ExecutionPolicy Bypass -File .\experiments\lab2-hero-run\tools\capture-windows.ps1
#   powershell ... -Out temp\run.png -Play 0        # 只截开始界面
#   powershell ... -Play 2600                       # 按空格开始，跑 2.6 秒后截图
#   powershell ... -ClientW 1024 -ClientH 600       # 先把客户区改成 1024x600 再截图
param(
    [string]$Out = 'screenshot-windows.png',
    [string]$Configuration = 'Release',
    [int]$BootMs = 6000,      # 等 Cocos 原生窗口出来
    [int]$Play = 0,           # >0 时先按一次键，再等这么多毫秒后截图
    [int]$Vk = 0x20,          # 虚拟键码：0x20 空格、0x25/0x27 左右、0x41/0x44 A/D、0x52 R
    [int]$ClientW = 0,        # >0 时先把客户区调整到该尺寸，用于验证窗口缩放后的重排
    [int]$ClientH = 0
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing

$project = Resolve-Path (Join-Path $PSScriptRoot '..')
$exe = Join-Path $project "build\windows\proj\$Configuration\lab2-hero-run.exe"
if (-not (Test-Path $exe)) {
    throw "未找到 $exe，请先运行 build-windows.ps1"
}

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinCap2 {
    [StructLayout(LayoutKind.Sequential)] public struct RECT { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
    [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
    [DllImport("user32.dll")] public static extern bool GetClientRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr h, out RECT r);
    [DllImport("user32.dll")] public static extern bool ClientToScreen(IntPtr h, ref POINT p);
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr h, IntPtr hdc, uint flags);
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int cx, int cy, uint flags);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool PostMessage(IntPtr h, uint msg, IntPtr wParam, IntPtr lParam);
}
"@

# 1) 必须在 exe 所在目录启动：Cocos 原生程序按相对路径找 Resources\ 与 data\。
$procDir = Split-Path -Parent $exe
$sw = [System.Diagnostics.Stopwatch]::StartNew()
$proc = Start-Process -FilePath $exe -WorkingDirectory $procDir -PassThru

# 2) 等主窗口出现（原生引擎初始化要几秒）。
$handle = [IntPtr]::Zero
while ($sw.ElapsedMilliseconds -lt $BootMs) {
    Start-Sleep -Milliseconds 250
    $proc.Refresh()
    if ($proc.HasExited) { throw "游戏进程已退出，退出码 $($proc.ExitCode)" }
    if ($proc.MainWindowHandle -ne [IntPtr]::Zero) { $handle = $proc.MainWindowHandle; break }
}
if ($handle -eq [IntPtr]::Zero) {
    $proc | Stop-Process -Force
    throw '未找到主窗口'
}

[WinCap2]::SetProcessDPIAware() | Out-Null
[WinCap2]::ShowWindow($handle, 5) | Out-Null   # SW_SHOW
[WinCap2]::SetWindowPos($handle, [IntPtr]::Zero, 120, 60, 0, 0, 0x0001 -bor 0x0004) | Out-Null  # 移到可见处，尺寸不改
[WinCap2]::SetForegroundWindow($handle) | Out-Null

# 3) BootMs 是“从启动到截图”的总等待：窗口出现后继续等，越过 Cocos 启动画面与场景加载。
$remain = $BootMs - [int]$sw.ElapsedMilliseconds
if ($remain -gt 0) { Start-Sleep -Milliseconds $remain }

# 3.5) 可选：把客户区改成指定尺寸，验证缩放后的重排。
if ($ClientW -gt 0 -and $ClientH -gt 0) {
    $c = New-Object WinCap2+RECT
    $w = New-Object WinCap2+RECT
    [WinCap2]::GetClientRect($handle, [ref]$c) | Out-Null
    [WinCap2]::GetWindowRect($handle, [ref]$w) | Out-Null
    $bw = ($w.Right - $w.Left) - ($c.Right - $c.Left)
    $bh = ($w.Bottom - $w.Top) - ($c.Bottom - $c.Top)
    [WinCap2]::SetWindowPos($handle, [IntPtr]::Zero, 0, 0, ($ClientW + $bw), ($ClientH + $bh), 0x0004) | Out-Null
    Start-Sleep -Milliseconds 1500   # 等 Cocos 按新画布尺寸重排
}

# 4) 可选：向窗口发一次按键（默认空格 = 开始/跳跃），再等一会儿让画面跑起来。
#    前台焦点可能抢不到（VS Code 等窗口在前），这里直接 PostMessage 给 SDL 窗口发
#    WM_KEYDOWN/WM_KEYUP，绕开焦点限制。
if ($Play -gt 0) {
    $scan = switch ($Vk) { 0x25 { 0x4B } 0x27 { 0x4D } 0x41 { 0x1E } 0x44 { 0x20 } 0x52 { 0x13 } 0x50 { 0x19 } default { 0x39 } }
    $down = [IntPtr](1 -bor ($scan -shl 16))
    $up = [IntPtr](1 -bor ($scan -shl 16) -bor (1 -shl 30) -bor (1 -shl 31))
    [WinCap2]::SetForegroundWindow($handle) | Out-Null
    Start-Sleep -Milliseconds 400
    [WinCap2]::PostMessage($handle, 0x0100, [IntPtr]$Vk, $down) | Out-Null   # WM_KEYDOWN
    Start-Sleep -Milliseconds 70
    [WinCap2]::PostMessage($handle, 0x0101, [IntPtr]$Vk, $up) | Out-Null     # WM_KEYUP
    Start-Sleep -Milliseconds $Play
}

# 4) 截图。Cocos 原生窗口是 OpenGL 交换链，PrintWindow 往往只能拿到首帧或全黑，
#    因此优先直接抓屏（窗口已置于前台），抓不到再退回 PrintWindow。
$rect = New-Object WinCap2+RECT
[WinCap2]::GetClientRect($handle, [ref]$rect) | Out-Null
$origin = New-Object WinCap2+POINT
[WinCap2]::ClientToScreen($handle, [ref]$origin) | Out-Null
$width = $rect.Right - $rect.Left
$height = $rect.Bottom - $rect.Top
if ($width -le 0 -or $height -le 0) {
    $proc | Stop-Process -Force
    throw "客户区尺寸异常：$width x $height"
}

function Test-AllDark([System.Drawing.Bitmap]$bmp, [int]$w, [int]$h) {
    $dark = 0
    for ($i = 0; $i -lt 40; $i++) {
        $x = [int]($w * (($i % 8) + 0.5) / 8)
        $y = [int]($h * ([Math]::Floor($i / 8) + 0.5) / 5)
        $c = $bmp.GetPixel($x, $y)
        if (($c.R + $c.G + $c.B) -lt 12) { $dark++ }
    }
    return ($dark -ge 36)
}

$bmp = New-Object System.Drawing.Bitmap($width, $height)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.CopyFromScreen($origin.X, $origin.Y, 0, 0, $bmp.Size)
if (Test-AllDark $bmp $width $height) {
    $hdc = $g.GetHdc()
    $ok = [WinCap2]::PrintWindow($handle, $hdc, 3)   # PW_CLIENTONLY | PW_RENDERFULLCONTENT
    $g.ReleaseHdc($hdc)
    if (-not $ok) { Write-Host '[WARN] 抓屏与 PrintWindow 都失败' -ForegroundColor Yellow }
    else { Write-Host '[INFO] 屏幕内容为空，已改用 PrintWindow' -ForegroundColor Yellow }
}

$outPath = if ([System.IO.Path]::IsPathRooted($Out)) { $Out } else { Join-Path $project $Out }
$bmp.Save($outPath, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()
$proc | Stop-Process -Force
Write-Host "saved $outPath ($width x $height)"
