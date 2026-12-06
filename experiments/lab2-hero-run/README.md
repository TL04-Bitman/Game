# 实验二：二维游戏场景绘制 —— 英雄快跑

本项目完成实验二的“英雄快跑”横版跑酷游戏：主角在持续向左滚动的夜景地图上奔跑，
跳过尖刺、木箱与旋转锯片，收集星币，跑得越远分数越高。场景、角色、地形、障碍物、
星币、粒子和 HUD **全部在运行时程序化绘制**，不加载任何图片、音频或 Tiled `.tmx` 地图。
画面沿用实验一的**像素画**规格：所有形状先画进 `PixelArt.PixelCanvas`（按纹素网格对齐、
同色矩形合并后一次 `fill`），再交给 `Graphics` 提交，所以山体、砖块、木箱、人物
都是整块色块拼成、边缘硬朗的像素图。

![Windows 原生窗口版运行截图](screenshot-windows.png)

> **环境说明**：实验指导书以 cocos2d-x C++ 为参考技术栈，本机安装的是
> **Cocos Creator 3.8.8**（cocos2d-x 的后续 2D/3D 引擎）。项目使用 Creator 的
> 2D 场景、组件系统、TypeScript 与 `Graphics` 绘图 API 实现同等功能，未使用
> 任何外部美术资源。
>
> **两种运行方式**：同一份 `HeroRun.ts` 既能构建成 Web 版，也能构建成 **Windows
> 原生窗口程序**（Cocos 原生 + V8，双击 exe 直接玩，不需要浏览器和本地服务器）。
> 课程演示与提交使用 **Windows 桌面版**，见下文“运行 Windows 桌面版”。

## 交付内容

```text
lab2-hero-run/
├─ assets/
│  ├─ main.scene                 # 主场景：Canvas + Camera + HeroRun 组件
│  └─ scripts/
│     ├─ HeroRun.ts              # 全部游戏逻辑（约 1060 行）
│     └─ PixelArt.ts             # 像素画共用模块：PixelCanvas、调色板、精灵与贴图原语
│                                #   （与实验三同一份，保证两个实验的画风一致）
├─ package.json                  # Creator 3.8.8 项目标识
├─ settings/                     # 2D 渲染管线与项目设置
├─ build-windows.ps1             # 命令行构建 Windows 桌面（原生窗口）版
├─ 启动实验二（Windows）.bat      # 双击即玩：找到 exe 就直接启动，否则先构建
├─ tools/
│  ├─ make-scene.ps1             # 从仓库根目录生成 main.scene
│  ├─ cdp-check.js               # 无头浏览器端到端自检 + 截图
│  ├─ cdp-eval.js                # 在运行中的游戏页面执行表达式
│  └─ capture-windows.ps1        # 启动原生窗口、按空格开跑并截图
├─ build/web-desktop/            # 已构建、可直接运行的 Web 版（含一键启动脚本）
├─ build/windows/                # 已构建的 Windows 原生版（proj\Release\lab2-hero-run.exe）
├─ native/engine/                # native 工程模板：win64/main.cpp（DPI）、Classes/Game.cpp（窗口）
├─ screenshot.png                # 游戏运行截图（封面，Web 版）
├─ screenshot-title.png          # 开始界面（Web 版）
├─ screenshot-gameover.png       # 碰撞结算界面（Web 版）
├─ screenshot-windows.png        # 原生窗口版：奔跑中
├─ screenshot-windows-title.png  # 原生窗口版：开始界面
├─ screenshot-windows-gameover.png # 原生窗口版：碰撞结算
└─ README.md
```

详细的实验报告（设计、算法、测试数据、问题与解决）见 [`REPORT.md`](REPORT.md)。

## 打开与运行

### 在编辑器中运行

1. 启动 Cocos Creator 3.8.8，选择“打开其他项目”，指向本目录
   `experiments/lab2-hero-run`。
2. 打开 `assets/main.scene`，确认层级为 `Canvas → HeroRun`。
3. 点击编辑器顶部的预览按钮（浏览器预览或模拟器预览）。

也可以用命令行启动编辑器：

```powershell
& "$env:USERPROFILE\Cocos\Creator\3.8.8\CocosCreator.exe" --project (Resolve-Path .\experiments\lab2-hero-run)
```

### 运行 Windows 桌面版（原生窗口，推荐）

游戏可以编译成真正的 Windows 窗口程序：Cocos Creator 导出 native 工程（C++ + V8），
CMake 生成 x64 解决方案，MSBuild 编译出 `lab2-hero-run.exe`。运行时不启动浏览器、
不需要本地 HTTP 服务器，直接一个 1280×720 的可调整窗口。

一键构建（在仓库根目录，首次编译引擎约 8 分钟，之后增量几秒）：

```powershell
powershell -ExecutionPolicy Bypass -File .\experiments\lab2-hero-run\build-windows.ps1
# 默认 Release（不含 V8 调试端口）：发布/演示用这个
# 调试版：追加 -Configuration Debug
# 只重编 C++（脚本没改）：追加 -SkipCreator
```

已构建好的产物：

```text
build/windows/proj/Release/lab2-hero-run.exe    # 主程序（约 9 MB，另需同目录下的 dll）
build/windows/proj/Release/Resources/           # 打包后的脚本与资源（必须与 exe 同级）
build/windows/proj/Debug/                       # 追加 -Configuration Debug 时才生成
```

启动方式：

- 双击实验目录根部的 `启动实验二（Windows）.bat`（找不到 exe 时会询问是否立即构建）；
- 或手动运行：
  ```powershell
  cd .\experiments\lab2-hero-run\build\windows\proj\Release
  .\lab2-hero-run.exe
  ```

> Cocos 原生程序按**当前工作目录**查找 `Resources\`，所以务必先 `cd` 到 exe 所在目录
> （启动脚本已经处理）。窗口失去焦点后先点一下窗口再按空格。
> 最高分写入 `%LOCALAPPDATA%\lab2-hero-run\jsb.sqlite`（`sys.localStorage` 的原生实现），
> 与浏览器里的记录互不相通。

原生版截图（自动跑 2.6 秒后抓取，脚本见 `tools/capture-windows.ps1`）：

```powershell
powershell -ExecutionPolicy Bypass -File .\experiments\lab2-hero-run\tools\capture-windows.ps1 -Play 2600
```

![Windows 原生窗口版运行截图](screenshot-windows.png)

窗口为 1280×720（与设计分辨率一致），可自由缩放，游戏会读取实际画布尺寸重新布局
地面与 HUD。另两张截图为 `screenshot-windows-title.png`（开始界面）与
`screenshot-windows-gameover.png`（碰撞结算）。

### 构建并在浏览器中运行

在仓库根目录执行：

```powershell
powershell -ExecutionPolicy Bypass -File .\experiments\lab2-hero-run\build-web.ps1
```

构建完成后启动一个静态服务器（不能直接双击 `index.html`，ES Module 需要 HTTP）：

```powershell
cd .\experiments\lab2-hero-run\build\web-desktop
python -m http.server 8765
```

浏览器打开 <http://127.0.0.1:8765/>。工程的设计分辨率为 1280×720，Canvas 使用自适应
策略按窗口缩放；当前测试窗口下图幅为 1280×960，脚本会读取实际 `UITransform` 尺寸来
布局地面与 HUD。

**一键启动（Windows）**：直接双击
`build/web-desktop/启动实验二.bat`。脚本会检查 8765 端口：如果服务器已运行就直接
打开浏览器，否则自动启动 `python -m http.server` 并等待页面可访问后再打开默认浏览器。
运行期间会保留一个最小化的 `Lab2 Hero Run Server` 控制台窗口，关闭该窗口即可停止服务。

### 自动化自检

先让页面运行在 `127.0.0.1:8765`，再用带远程调试端口的 Edge/Chrome 打开，例如：

```powershell
Start-Process msedge -ArgumentList @(
  '--headless=new', '--disable-gpu', '--remote-debugging-port=9222',
  '--window-size=1440,1120', 'http://127.0.0.1:8765/'
)
node .\experiments\lab2-hero-run\tools\cdp-check.js
```

脚本会检查运行时异常、场景与组件、HUD 文本，模拟空格开始、跳跃、碰撞死亡与重开，
并输出 `screenshot-title.png`、`screenshot-run.png`、`screenshot-gameover.png`。

## 操作

| 输入 | 功能 |
| --- | --- |
| `空格` / `↑` / `W` | 开始游戏、跳跃、死亡后重开 |
| `←` / `→` / `A` / `D` | 左右移动（屏幕上最多偏移 76px） |
| `P` / `Esc` | 暂停 / 继续 |
| `R` | 立即重新开始 |
| 鼠标左键 / 触摸 | 点按跳跃；点屏幕下部左右两侧可移动；开始、暂停、死亡界面均可点击继续 |

Canvas 带有 `tabindex`，用鼠标或触摸点一下画布即可让它获得键盘焦点。
Windows 原生版不需要这一步：窗口处于激活状态时直接按键即可，窗口在后台时先点一下窗口。

## 画面与玩法

- 26 段垂直渐变的黄昏天空，闪烁星星、方块太阳光晕、8 朵缓慢漂移的方块云；
- 两层视差远山，随奔跑速度产生不同位移；
- 44px 地砖组成的地面，有草地、岩石、沙土和深坑四种地形，带台阶与碎石细节；
- 3 种障碍：三连尖刺、木箱（像素精灵）、旋转锯片（方块轮盘）；
- 3 枚一组的星币，4 帧旋转的像素金币 + 一闪一闪的两格反光；
- 主角由 12×26 的字符画精灵绘制：红头盔、围巾、护目镜、青绿色护甲，
  4 帧奔跑循环（配 ±1 纹素踏步），跳跃时改用单帧张开姿态，围巾是身后三节方块；
- 奔跑尘土、落地尘土、收集星币的金色粒子、碰撞时的红色爆散粒子；
- 受伤时屏幕震动与红色闪屏，结算面板带半透明底色与描边；
- 分数 = 跑动距离 + 星币数 × 50，最高分保存在 `localStorage`；
- 速度从 330 px/s 随距离逐渐提升到 660 px/s，障碍间距由 310px 逐步压缩到 185px。

## 程序结构

`HeroRun.ts` 是带游戏逻辑的脚本，挂在 `Canvas` 节点上；`PixelArt.ts` 只提供像素画底座
（`PixelCanvas` + 调色板 + 精灵 + 各类贴图原语），不含任何玩法逻辑，实验三复用的是同一份：

| 模块 | 主要成员 | 作用 |
| --- | --- | --- |
| 生命周期 | `onLoad` / `start` / `update` / `onDestroy` | 读取画布尺寸、创建节点、绑定/解绑输入 |
| 状态机 | `GameState`：Ready / Running / Paused / Dead | 控制开始、暂停、死亡与重开 |
| 地形 | `terrainMap: number[][]` | `[地形类型, 台阶高度]`，按列无限向前生成 |
| 世界内容 | `obstacles` / `coinList` | 以世界坐标保存的障碍与星币 |
| 玩家 | `playerX` / `playerY` / `vy` / `grounded` | 自定义重力、跳跃、土狼时间与跳跃缓冲 |
| 绘制 | `draw()` → `drawSky` / `drawMountains` / `drawGround` / `drawPlayer` 等 | 每帧 `clear()` 后用统一 2px 纹素的 `PixelCanvas` 重绘世界层，HUD 用 `HudGfx` 重绘 |
| HUD | 7 个 `Label` + `HudGfx` | 分数、最高分、标题、提示、品牌文字与面板 |

关键坐标关系：

```text
世界坐标 worldX = scroll + playerX + playerOffset
屏幕坐标 sx     = 世界坐标 - scroll
地面高度        = groundBase + 台阶高度 × 38
```

`playerX` 固定在画面左侧约 27% 处，`scroll` 不断增加，等价于摄像机跟随玩家向右前进。
障碍和星币按 `[scroll - W/2 - 90, scroll + W/2 + 90]` 的可见范围绘制，并在玩家身后
280px 之外才回收，保证碰撞判定不会“提前删除”目标。

## 实现要点

1. **完全程序化美术**：不引入 SpriteFrame、纹理、图集或音频；`PixelArt.PixelCanvas`
   把 `Graphics` 包成一块纹素画布——所有坐标先 `snap()` 到纹素整数倍，同色矩形合并后
   一次 `fill()`，`layer()` 隔开需要半透明叠加的层。于是星空、远山、云朵、地形、障碍、
   主角、星币全部由整块色块拼成，边缘是硬边像素。HUD 字体使用系统字体（微软雅黑 /
   苹方），不打包字体文件。
2. **4 帧奔跑动画**：`frame = floor(runTime * 11) % HERO_RUN.length`，4 张 12×26 的
   字符画精灵按帧轮换，并叠加 ±1 纹素的上下踏步（`bob`）；跳跃改用单帧的 `HERO_JUMP`
   张开姿态；围巾用正弦波实时摆动。
3. **地形二维数组**：每列保存地形类型与台阶高度；草地、岩石、沙土、深坑由确定性
   随机数生成，并保证深坑不会连续出现；玩家可以自动跨上 38px 台阶。
4. **确定性随机**：使用线性同余生成器（LCG），每局由 `seed + runCount * 7919`
   重置，障碍、星币、地形都可复现，方便测试。
5. **跳跃手感**：重力 2350 px/s²、起跳速度 780 px/s，额外加入 0.11s 土狼时间与
   0.14s 跳跃缓冲，落地和起跳都会产生尘土粒子。
6. **碰撞检测**：玩家使用 26×54 的 AABB，与障碍矩形做重叠测试；掉入深坑也会死亡。
   碰撞后进入 Dead 状态，保留结算面板与最高分，点击/按 R/空格重开。
7. **难度递增**：`speed = 330 + min(330, distance * 0.16)`，生成间距随进度从
   310px 收紧到 185px，障碍类型与星币组合随机。
8. **视差与氛围**：星空固定在屏幕空间；两层远山以不同系数平移；云朵独立漂移并叠加
   奔跑速度；太阳用 `paintSquareSun()` 的四层台阶状方块叠出光晕（不用径向渐变）；
   速度线只在高速时出现。
9. **HUD**：`HudGfx` 绘制顶部信息条、底部提示条和居中结算面板，`Label` 负责文字。
   使用 `Label.enableOutline` / `outlineColor` / `outlineWidth` 做描边（Creator 3.8.8
   已移除独立的 `LabelOutline` 组件）。
10. **兼容性**：`onDestroy` 中解除所有 `input` 监听，避免热重载或切场景后重复触发。

## 与实验要求对照

| # | 要求 | 实现 |
| --- | --- | --- |
| 1 | 绘制二维游戏场景 | `draw()` 每帧绘制天空、山、地面、障碍、星币、玩家与粒子 |
| 2 | 用二维数组定义地图 | `terrainMap[col] = [type, step]`，运行时按列渲染 |
| 3 | 参考砖块编辑器制作地图 | 为满足“全程序化、无外部资源”，用数组 + 确定性随机代替 Tiled `.tmx`，效果等价且可复现 |
| 4 | 添加游戏玩家 | `drawPlayer()` 程序化绘制英雄，含 4 帧奔跑循环 |
| 5 | 物理与跳跃 | 自定义重力、起跳速度、土狼时间、跳跃缓冲与落地检测 |
| 6 | 键盘/触摸交互 | 空格/↑/W 跳跃，←→/AD 移动，P 暂停，R 重开，鼠标/触摸点按 |
| 7 | 碰撞检测与游戏结束 | AABB 障碍碰撞 + 深坑坠落，Dead 状态显示结算 |
| 8 | 地图滚动与摄像机跟随 | `scroll` 递增，玩家固定在屏幕左侧，世界向左滚动 |
| 9 | 程序化背景与视差 | 渐变天空、星星、太阳、云、两层视差远山 |
| 10 | 计分、状态机、重新开始 | 距离 + 星币计分，Ready/Running/Paused/Dead 四状态 |
| 11 | 难度递增 | 速度提升、障碍间距缩短、障碍组合随机 |
| 12 | 界面美观、交互正常 | 统一黄昏配色、描边文字、粒子、震屏、闪屏与响应式画布 |

## 验证结果

- Cocos Creator 3.8.8 命令行构建成功：`build/web-desktop/index.html`、
  `assets/main/index.js` 均生成，脚本中包含 `HeroRun` 与 `enableOutline`。
- 无头 Edge + CDP 实测：场景名为 `main`，`Canvas` 组件为
  `UITransform / Canvas / Widget / HeroRun`，7 个 HUD 文本均正确。
- 真实空格按键后状态由 `Ready(0)` 变为 `Running(1)`；跳跃后分数与距离持续增长。
- 不跳跃时约 126m 撞上尖刺，状态变为 `Dead(3)`，本次得分与最高分一致（126/126）。
- 死亡后重开恢复 `Running(1)`，分数归零，最高分保留；运行期间
  `window.__lab2Errors` 为空。
- 8 秒自动跳跃测试中最高收集 7 枚星币，验证星币碰撞与计分链路。

### Windows 原生版

- `build-windows.ps1` 一条命令完成 Creator native 导出 + MSBuild x64 编译，产物为
  `build/windows/proj/Release/lab2-hero-run.exe`（约 9 MB）与同目录 `Resources/`（约 4.5 MB）；
- 双击 `启动实验二（Windows）.bat` 直接进入 1280×720 窗口，标题栏为
  `英雄快跑 —— 实验二`（DPI 感知，150% 缩放屏上也不会被系统拉伸发虚）；
- 注入空格后 2.6 s 截图：分数 91、距离 91m，天空/远山/地形/深坑/尖刺/锯片/星币/HUD
  全部正常（`screenshot-windows.png`）；
- 持续不跳跃 15 s：126m 处撞障碍死亡，结算显示 本次 176 = 最高 176，与 Web 版
  126 + 1×50 的计分规则一致（`screenshot-windows-gameover.png`）；
- Release 构建关闭了 V8 调试端口（`USE_V8_DEBUGGER=0`），首次运行不再弹出
  Windows 防火墙授权；只有 Debug 版会监听 6086 调试端口；
- 把窗口拖成 1024×600（`capture-windows.ps1 -ClientW 1024 -ClientH 600`）后，
  HUD、地面与星币按新画布尺寸重排，右上角仍显示上一局的最高分（持久化生效）。

## 已知限制

- 没有音频：实验只要求场景、角色与交互，且“全程序化”约束下未引入音频文件。
- 地图不是 Tiled 编辑器产物，而是程序内二维数组；这是为了满足“不依赖 tmx/贴图”
  的定制要求，实验报告中有说明。
- Web 构建为 debug 版（便于查看日志）；原生版默认 Release。
- 最高分在 Web 版保存在浏览器 `localStorage`，在原生版保存在
  `%LOCALAPPDATA%\lab2-hero-run\jsb.sqlite`，两边互不相通。
- 触屏移动只在屏幕底部 34% 区域生效，桌面鼠标仍以跳跃为主。
- 原生版依赖同目录下的 dll（SDL2、libGLESv2、v8 等，构建时自动拷贝），
  因此分发时需要整份 `Release\` 目录，不能只拷贝 exe。
