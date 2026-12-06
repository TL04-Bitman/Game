# 实验一：基于 GDI 的二维游戏地图场景绘制

本项目完成实验一要求：用 **C++ / MFC / GDI** 绘制一张传统 RPG 风格的
**等距（isometric）菱形地图**。地图由 18×18 个菱形地砖组成，地形数据来自
二维数组，颜色来自调色板，所有内容在运行时程序化生成，不依赖任何外部图片、
地图文件或其它资源。

![运行截图](screenshot.png)

## 交付内容

```text
lab1-isometric-map/
├─ mfc/                      # 实验要求的 MFC 单文档工程（主交付）
│  ├─ Lab1IsometricMapMFC.sln
│  ├─ Lab1IsometricMapMFC.vcxproj
│  ├─ Lab1IsometricMap.cpp/.h    # CWinApp 入口
│  ├─ MainFrm.cpp/.h             # 主框架窗口
│  ├─ Lab1Doc.cpp/.h             # 文档类
│  ├─ Lab1View.cpp/.h            # 视图、定时器、键盘
│  ├─ MfcMapRenderer.cpp/.h      # CDC → HDC 转接（画面交给 shared 渲染器）
│  ├─ Lab1IsometricMap.rc        # 菜单 / 字符串资源
│  └─ README.md                  # MFC 编译说明
├─ shared/                   # 两个版本共用的地图数据与渲染器
│  ├─ MapData.cpp/.h
│  ├─ MapRenderer.cpp/.h         # 渲染器（Win32 与 MFC 共用同一份绘制代码）
│  └─ PixelArt.h                 # 程序化烘焙的 Minecraft 像素材质 + 像素装饰
├─ win32/                    # 无需 MFC 的 Win32 预览版（本机已编译验证）
│  ├─ main.cpp
│  ├─ build.ps1
│  └─ build/Lab1IsometricMap.exe
├─ screenshot.png            # Win32 预览版运行截图
└─ README.md
```

## 为什么有两个版本

实验要求的技术栈是 **MFC**，因此 `mfc/` 是正式交付。当前机器没有安装
Visual Studio 的 **C++ MFC 组件**，且没有管理员权限，无法在本机编译 MFC 工程。
为了能立即验证地图生成与渲染效果，另外提供了使用同一套 `shared/` 代码的
**Win32 + GDI 预览版**，已用 MSVC 14.44 编译并运行截图。

两个版本的绘制算法、调色板、地图生成器完全一致：MFC 版没有另写一套绘制代码，
`CMfcMapRenderer::Render` 直接把 `CDC*` 转成 `HDC` 交给共享的
`lab1::MapRenderer`，再由 MFC 的 `OnDraw` / `Invalidate` / 定时器驱动重绘，
因此两版画面逐像素相同。

## MFC 版本编译

1. Visual Studio Installer → 修改 → 单个组件 → 安装
   “适用于最新 v143 生成工具的 C++ MFC”。
2. 打开 `mfc/Lab1IsometricMapMFC.sln`，选择 `Debug|x64`，按 `F5`。

详细说明见 [`mfc/README.md`](mfc/README.md)。

## Win32 预览版编译

在 “Developer PowerShell for VS 2022” 中：

```powershell
cd win32
.\build.ps1
.\build\Lab1IsometricMap.exe
```

或手动：

```powershell
cl /nologo /std:c++17 /EHsc /O2 /DUNICODE /D_UNICODE /D_WINDOWS `
   main.cpp ../shared/MapData.cpp ../shared/MapRenderer.cpp `
   /Fe:build/Lab1IsometricMap.exe /link user32.lib gdi32.lib
```

## 操作

| 输入 | 功能 |
| --- | --- |
| `R` | 换一个种子重新生成地图 |
| `空格` | 暂停 / 继续水波与云层动画 |
| `Esc` | 退出 |

## 实现要点

1. **地图数据**：`lab1::MapData` 使用 18×18 的 `tiles`、`heights`、`decor`
   三个二维数组；`generate(seed)` 负责生成。
2. **程序化地形**：
   - 4 层分形值噪声（`fbm`）决定草地、水面、沙地、石地；
   - 手工雕刻一个椭圆湖泊与一片石质高原；
   - 用正弦曲线铺一条 3 格宽、贯穿全图的路；
   - 对高度做两轮邻域平滑，避免过陡落差；
   - 根据森林噪声和随机数放置树、岩石、花。
3. **调色板**：`kTerrainStyles[TERRAIN_COUNT]` 为每种地形提供
   顶面 / 左立面 / 右立面三种颜色。
4. **等距投影**：
   `sx = originX + (x - y) * tw / 2`，
   `sy = originY + (x + y) * th / 2 - z * heightStep`。
5. **遮挡关系**：按 `x + y` 从小到大绘制，等价于从远到近；
   只有相邻格更低时才绘制侧壁，形成立体台阶。
6. **像素材质**：`shared/PixelArt.h` 按 Minecraft 方块的配色，把五种地形各自
   程序化烘焙成 3 张变体（顶面 + 左右立面）。顶面用 GDI 的 `PlgBlt` 把矩形位图
   斜切成等距菱形，立面切平行四边形，最近邻采样、不做抗锯齿；
   纹素数随窗口自适应（格子宽 / 4），保证每个纹素正好 2×1 个屏幕像素，
   放大缩小都不会出现半行纹素被抽掉的糊边。
7. **像素装饰**：树、岩石、花全部由整像素方块拼成，不用椭圆和抗锯齿斜线；
   树用 2 纹素宽树干 + 逐行收窄的树冠，阴影用三行台阶模拟。
8. **动画**：水面材质每 0.1 秒重烘一次（10 fps 像素动画），云层随时间横向漂移。
9. **像素风背景**：`PixelArt.h` 里的 `Sky` / `Sun` / `Cloud` / `MountainRange` /
   `StairDiamondShadow`，统一以 `BgUnit = 宽/180`（4~12 的偶数）为方块：
   - 天空是 10 档定量色带，档与档之间用一行棋盘抖动（`DitherSeam`）接缝，
     远看有梯度、近看全是方块，不做真正的渐变；
   - 太阳是一块纯色方块 + 一格亮黄描边，硬边无光晕；
   - 云是三层方块团（长条 / 短团 / 双峰 3 种外形），底部压一档淡蓝；
   - 两层远山把山脊高度量化到方块列，边缘只有台阶，山体分三档色阶并撒像素颗粒；
   - 岛下投影把菱形量化成一级级横条，不再用平滑多边形。
10. **双缓冲**：先绘制到内存 DC，再一次 `BitBlt` 到屏幕；
    `OnEraseBkgnd` 返回 `TRUE`，彻底消除闪烁。
11. **文字**：标题、副标题、种子、操作提示、地形图例和暂停提示。

## 与实验要求逐条对照

| # | 要求 | 实现 |
| --- | --- | --- |
| 1 | 等距菱形地图、菱形地砖 | `drawTile` 用 `PlgBlt` 把顶面贴图斜切成菱形，18×18 拼接 |
| 2 | 二维数组定义地砖类型 | `MapData::tiles[ROWS][COLS]` |
| 3 | 调色板指定颜色 | `kTerrainStyles[]` + `PixelArt.h` 里的材质配色表 |
| 4 | `CPen` / `CBrush` / `Polygon` | `fillPoly`（`DC_PEN` / `DC_BRUSH` + `Polygon`）、`FillSolidRect` |
| 5 | 伪随机噪声 / 手工预置 | `fbm` + 湖泊 / 高原 / 道路规则 |
| 6 | 程序化天空 / 远景 | `drawSky`：定量色带天空 + 方块云 + 台阶状远山 + 像素化投影 |
| 7 | 双缓冲避免闪烁 | `lab1::MapRenderer::render` 内存 DC + `BitBlt` |
| 8 | 重绘时完整显示 | `CLab1View::OnDraw` + `OnSize` 触发重绘 |
| 9 | `TextOut` 输出标题 | `drawHud` 使用 `TextOutW` |

## 已知限制

- MFC 版本因本机缺少 MFC 组件而未在本机编译（`msbuild` 报 MSB8041
  “此项目需要 MFC 库”）；工程结构与源码已按 VS2022 v143 + Unicode + 动态 MFC
  配置，安装组件后可直接生成。
- `screenshot.png` 来自 Win32 预览版（客户区 1500×880）；MFC 版复用同一份
  `shared/MapRenderer`，画面一致，只是窗口多出菜单栏和 MFC 框架外观。
- 地图固定为 18×18；如需更大尺寸，修改 `MapData::ROWS/COLS` 后重新生成即可。
