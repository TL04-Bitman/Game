param(
    [Parameter(Mandatory = $true)][string]$Exe,
    [Parameter(Mandatory = $true)][string]$Out,
    [int]$WaitMs = 1800,
    [int]$ClientW = 0,
    [int]$ClientH = 0
)

Add-Type -AssemblyName System.Drawing
Add-Type @"
using System;
using System.Runtime.InteropServices;
public class WinCap {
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
}
"@

# 让本脚本自己按物理像素工作：否则 150% DPI 下 GetClientRect 会返回虚拟化后的尺寸，
# 截出来的图只有窗口左上角的一部分（HUD、图例全被裁掉）。
[WinCap]::SetProcessDPIAware() | Out-Null

$proc = Start-Process -FilePath $Exe -PassThru
Start-Sleep -Milliseconds $WaitMs
$proc.Refresh()
$handle = $proc.MainWindowHandle
if ($handle -eq [IntPtr]::Zero) {
    $proc | Stop-Process -Force
    throw "main window not found"
}

[WinCap]::ShowWindow($handle, 5) | Out-Null
[WinCap]::SetWindowPos($handle, [IntPtr]::Zero, 0, 0, 0, 0, 0x0001 -bor 0x0040) | Out-Null

# 可选：把客户区调整到指定尺寸，用来验证窗口缩放后的贴图重烘。
if ($ClientW -gt 0 -and $ClientH -gt 0) {
    $wc = New-Object WinCap+RECT
    $ww = New-Object WinCap+RECT
    [WinCap]::GetClientRect($handle, [ref]$wc) | Out-Null
    [WinCap]::GetWindowRect($handle, [ref]$ww) | Out-Null
    $bw = ($ww.Right - $ww.Left) - ($wc.Right - $wc.Left)
    $bh = ($ww.Bottom - $ww.Top) - ($wc.Bottom - $wc.Top)
    [WinCap]::SetWindowPos($handle, [IntPtr]::Zero, 0, 0, ($ClientW + $bw), ($ClientH + $bh), 0x0040) | Out-Null
}

[WinCap]::SetForegroundWindow($handle) | Out-Null
Start-Sleep -Milliseconds 700

$rect = New-Object WinCap+RECT
[WinCap]::GetClientRect($handle, [ref]$rect) | Out-Null
$origin = New-Object WinCap+POINT
[WinCap]::ClientToScreen($handle, [ref]$origin) | Out-Null

$width = $rect.Right - $rect.Left
$height = $rect.Bottom - $rect.Top
if ($width -le 0 -or $height -le 0) {
    $proc | Stop-Process -Force
    throw "bad client size $width x $height"
}

$bmp = New-Object System.Drawing.Bitmap($width, $height)
$g = [System.Drawing.Graphics]::FromImage($bmp)
$hdc = $g.GetHdc()
# PW_CLIENTONLY(1) | PW_RENDERFULLCONTENT(2)：即使窗口被遮挡也能拿到客户区内容。
$ok = [WinCap]::PrintWindow($handle, $hdc, 3)
$g.ReleaseHdc($hdc)
if (-not $ok) {
    $g.CopyFromScreen($origin.X, $origin.Y, 0, 0, $bmp.Size)
}
$bmp.Save($Out, [System.Drawing.Imaging.ImageFormat]::Png)
$g.Dispose()
$bmp.Dispose()

$proc | Stop-Process -Force
Write-Host "saved $Out ($width x $height)"
