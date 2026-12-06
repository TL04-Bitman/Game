# 课程实验交付

本目录包含《游戏软件开发》课程的三个实验，均可独立打开；实验一附带已编译的
Win32 预览版，实验二附带已编译的 **Windows 原生窗口版**（也可构建 Web 版），
实验三附带可直接运行的 Web 构建。

| 实验 | 技术栈 | 运行方式 | 截图 |
| --- | --- | --- | --- |
| [实验一：基于 GDI 的二维游戏地图场景绘制](lab1-isometric-map/README.md) | C++ / MFC（主交付）、Win32 + GDI（本机预览） | `win32/build/Lab1IsometricMap.exe` 或 VS2022 打开 MFC 工程 | [screenshot.png](lab1-isometric-map/screenshot.png) |
| [实验二：二维游戏场景绘制 —— 英雄快跑](lab2-hero-run/README.md) | Cocos Creator 3.8.8 / TypeScript / Graphics（Web + Windows 原生） | 双击 `lab2-hero-run/启动实验二（Windows）.bat`，或运行 `build/windows/proj/Release/lab2-hero-run.exe` | [screenshot-windows.png](lab2-hero-run/screenshot-windows.png) |
| [实验三：迷宫寻宝 —— A\* 寻路](lab3-maze-treasure/README.md) | Cocos Creator 3.8.8 / TypeScript / Graphics | Creator 打开工程，或运行 `build/web-desktop` | [screenshot.png](lab3-maze-treasure/screenshot.png) |

## 文档

- 实验一：[README](lab1-isometric-map/README.md) · [实验报告](lab1-isometric-map/REPORT.md) ·
  [MFC 编译说明](lab1-isometric-map/mfc/README.md)
- 实验二：[README](lab2-hero-run/README.md) · [实验报告](lab2-hero-run/REPORT.md)
- 实验三：[README](lab3-maze-treasure/README.md) · [实验报告](lab3-maze-treasure/REPORT.md)

## 一键构建 / 运行

实验一（Win32 预览版，需要 VS2022 C++ 工具）：

```powershell
cd experiments/lab1-isometric-map/win32
.\build.ps1
.\build\Lab1IsometricMap.exe
```

实验二（Windows 原生窗口版，需要 VS2022 C++ 工具 + Cocos Creator 3.8.8）：

```powershell
powershell -ExecutionPolicy Bypass -File .\experiments\lab2-hero-run\build-windows.ps1
# 产物：experiments/lab2-hero-run/build/windows/proj/Release/lab2-hero-run.exe
# 或直接双击 experiments/lab2-hero-run/启动实验二（Windows）.bat
```

实验二（Cocos Creator 3.8.8 Web 版）：

```powershell
powershell -ExecutionPolicy Bypass -File .\experiments\lab2-hero-run\build-web.ps1
cd experiments/lab2-hero-run/build/web-desktop
python -m http.server 8765
# 浏览器打开 http://127.0.0.1:8765/
```

实验三（Cocos Creator 3.8.8 Web 版，迷宫寻宝 + A\* 寻路）：

```powershell
powershell -ExecutionPolicy Bypass -File .\experiments\lab3-maze-treasure\build-web.ps1
cd experiments/lab3-maze-treasure/build/web-desktop
python -m http.server 8765
# 浏览器打开 http://127.0.0.1:8765/
# 或直接双击实验目录根部的 启动实验三.bat（自动检查/构建 + 8766 端口服务，可与实验二同时运行）
```

三个实验的所有美术与地图均在运行时程序化生成，不依赖外部图片、音频或 Tiled
地图文件。
