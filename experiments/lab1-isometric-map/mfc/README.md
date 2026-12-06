# 实验一：MFC / GDI 等距菱形地图

本目录是实验一的 **MFC 单文档（SDI）** 版本，全部地形、地砖、装饰物与背景均由
GDI 在运行时程序化绘制，不读取任何图片、地图或其它资源文件。

## 1. 环境要求

| 项目 | 要求 |
| --- | --- |
| IDE | Visual Studio 2019 / 2022（工程使用 v143 工具集，可用 VS2022 打开） |
| 工作负载 | **使用 C++ 的桌面开发** |
| 单个组件 | **适用于最新 v143 生成工具的 C++ MFC**（英文名：C++ MFC for latest v143 build tools） |
| Windows SDK | 10.0（工程写的是 `10.0`，由 VS 自动选择最新已安装版本） |
| 字符集 | Unicode |

> 本机当前只安装了 C++ 桌面工作负载，**没有安装 MFC 组件**，因此这里交付的是
> 完整可编译源码与工程文件，无法在本机直接生成 exe。安装 MFC 组件后即可编译。

安装方式：打开 **Visual Studio Installer** → 修改 → 单个组件 → 搜索 `MFC` →
勾选 “适用于最新 v143 生成工具的 C++ MFC” → 修改。

## 2. 编译与运行

1. 用 Visual Studio 打开 `Lab1IsometricMapMFC.sln`。
2. 选择 `Debug|x64`（或 `Release|x64`，也支持 Win32）。
3. 按 `F5` 编译并运行。

命令行方式（在 “Developer PowerShell for VS 2022” 中）：

```powershell
msbuild .\Lab1IsometricMapMFC.sln /p:Configuration=Release /p:Platform=x64
.\build\x64\Release\Lab1IsometricMapMFC.exe
```

输出目录为 `mfc/build/<Platform>/<Configuration>/`。

## 3. 操作

| 按键 / 菜单 | 功能 |
| --- | --- |
| `R` / 文件 → 重新生成地图 | 用线性同余种子重新生成整张地图 |
| `空格` / 文件 → 暂停/继续 | 暂停或继续水波与云层动画 |
| `Esc` | 退出 |
| 帮助 → 关于 | 显示实验说明 |

## 4. 代码结构

| 文件 | 作用 |
| --- | --- |
| `Lab1IsometricMap.cpp/.h` | `CWinApp` 入口，注册单文档模板与 “关于” 对话框 |
| `MainFrm.cpp/.h` | 主框架窗口，设置初始大小与标题 |
| `Lab1Doc.cpp/.h` | 文档类；地图由种子生成，无需序列化外部数据 |
| `Lab1View.cpp/.h` | 视图类；33 ms 定时器驱动动画，处理键盘与重绘 |
| `MfcMapRenderer.cpp/.h` | 只做 `CDC*` → `HDC` 的转接；画面内容交给共享渲染器 |
| `../shared/MapRenderer.cpp/.h` | 与 Win32 预览版完全共用的渲染器：天空、云、地砖、立面、树石花、HUD、双缓冲 |
| `../shared/PixelArt.h` | 程序化烘焙的 Minecraft 像素材质、像素风格的树 / 石 / 花，以及像素风背景（天空 / 太阳 / 云 / 远山 / 投影） |
| `../shared/MapData.cpp/.h` | 与 Win32 预览版共用的 18×18 地图生成器与调色板 |

## 5. 绘制要点

- **坐标变换**：逻辑格 `(x, y)` → 屏幕
  `sx = originX + (x - y) * tileW / 2`，
  `sy = originY + (x + y) * tileH / 2 - height * heightStep`。
- **调色板**：`lab1::kTerrainStyles[]` 提供五种地形的基础色，实际材质由
  `PixelArt.h` 按 Minecraft 方块配色程序化烘焙成位图。
- **像素材质**：每种地形烘焙 3 张变体（顶面 + 左右两个立面），用 `PlgBlt`
  把矩形位图斜切成等距菱形 / 平行四边形，最近邻采样，不做抗锯齿。
  纹素数随窗口大小自适应（格子宽 / 4），纹素大小时刻保持 2×1 屏幕像素。
- **遮挡顺序**：按 `x + y` 从 0 到 `COLS + ROWS - 2` 绘制，等价于从远到近。
- **立体感**：仅在相邻格更低时绘制左/右立面，左侧整体压暗到 60%、右侧 84%。
- **水面动画**：每 0.1 秒重烘水面贴图（10 fps 的像素动画）。
- **像素风背景**：`drawSky` 调 `PixelArt.h` 的 `Sky` / `Sun` / `Cloud` /
  `MountainRange`，岛下投影用 `StairDiamondShadow`。方块尺寸统一取
  `BgUnit = 宽/180`（4~12 的偶数）：天空是 10 档纯色 + 档间棋盘抖动，
  远山按方块列量化山脊高度（边缘只有台阶），太阳与云都是整块方块，
  全程没有渐变和抗锯齿。
- **双缓冲**：`lab1::MapRenderer::render` 内部用
  `CreateCompatibleDC` + `CreateCompatibleBitmap` 画完整帧，再一次 `BitBlt` 到窗口；
  视图的 `OnEraseBkgnd` 返回 `TRUE` 消除闪烁。
- **文字**：`TextOutW` 输出标题、种子、操作提示与地形图例。

## 6. 与实验要求的对应关系

| 实验要求 | 实现位置 |
| --- | --- |
| 等距菱形地图 | `shared/MapRenderer.cpp` 的 `drawTile` / `drawScene` |
| 二维数组定义地形 | `lab1::MapData::tiles[ROWS][COLS]` |
| 调色板取色 | `lab1::kTerrainStyles` + `PixelArt.h` 的材质配色表 |
| `CPen` / `CBrush` / `Polygon` | `fillPoly`（`DC_PEN` / `DC_BRUSH` + `Polygon`）、`FillSolidRect` |
| 伪随机噪声生成 | `MapData::fbm` + 湖泊/高原/道路规则 |
| 程序化天空远景 | `drawSky`：十档色带天空 + 方块云 + 台阶状远山 + 像素化投影 |
| 双缓冲 | `lab1::MapRenderer::render`（内存 DC + `BitBlt`） |
| `OnDraw` 重绘 | `CLab1View::OnDraw` → `CMfcMapRenderer::Render` |
| `TextOut` 标题 | `drawHud` 使用 `TextOutW` |

## 7. 常见问题

- **MSB8041：此项目需要 MFC 库**（`Microsoft.CppBuild.targets` 报错）：本机未安装
  MFC/ATL 组件，只有 ATL（`atlmfc\lib\x64` 里只有 `atls.lib`，没有 `afxwin.h`）。
  按第 1 节安装后重新生成即可，与源码无关。
- **LNK2019 / 找不到 afxwin.h**：同上，没有安装 MFC 组件，请按第 1 节安装。
- **中文乱码**：源文件均为 UTF-8；`.rc` 已加 `#pragma code_page(65001)`。
  若 VS 仍按本地代码页读取，可在 “文件 → 高级保存选项” 中确认编码为 UTF-8。
- **窗口打开后地图太小 / 地砖出现黑条纹**：渲染器按客户区自动缩放，并按新的
  格子宽重烘像素材质（纹素数 = 格子宽 / 4），拖动窗口不会出现抽行条纹。
