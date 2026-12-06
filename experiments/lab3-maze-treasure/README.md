# 实验三：游戏中的人工智能 —— 迷宫寻宝

本项目完成实验三的“迷宫寻宝”：一张 30×20 的迷宫，小人站在左上角的起点，
用鼠标点击任意空地，程序用 **A\*** 算法求出一条路径，小人沿路径自动走到目标格，
踩到宝箱就收集并刷新下一个宝箱。点墙会显示“禁止通行”，点进封闭密室会得到
“寻路失败”的提示。

迷宫数据（二维数组）、A\* 搜索过程（CLOSED / OPEN 表）、路径线条、小人、宝箱、
粒子与 HUD **全部在运行时程序化绘制**，不加载任何图片资源。画面与实验一 / 实验二
共用同一套**像素画**规格：所有形状先画进 `PixelArt.PixelCanvas`（按 `unit` 对齐的
纹素网格，矩形合并后一次 `fill`），于是砖块、台阶、小人、宝箱都是由整块色块拼成、
边缘硬朗的像素图，而不是抗锯齿的圆角矩形与圆。

![运行截图](screenshot.png)

| 搜索过程（CLOSED 浅青 / OPEN 前沿橙色） | 走到宝箱并收集 |
| --- | --- |
| ![搜索过程](screenshot-search.png) | ![收集宝箱](screenshot-collect.png) |

| 四方向模式 | 点到墙上的禁止标记 |
| --- | --- |
| ![四方向](screenshot-4dir.png) | ![禁止通行](screenshot-blocked.png) |

> **环境说明**：实验指导书以 cocos2d-x C++ 为参考技术栈，本机安装的是
> **Cocos Creator 3.8.8**（cocos2d-x 的后续 2D/3D 引擎）。项目使用 Creator 的
> 2D 场景、组件系统、TypeScript 与 `Graphics` 绘图 API 实现同等功能，
> 并可在浏览器中直接运行。

## 交付内容

```text
lab3-maze-treasure/
├─ assets/
│  ├─ main.scene                 # 主场景：Canvas + Camera + MazeScene 组件
│  └─ scripts/
│     ├─ MazeMap.ts              # 地图数据：LCG 随机、迷宫生成、密室、toTmx / toAscii
│     ├─ AStar.ts                # A* 算法：OPEN / CLOSED 表、估价函数、四/八方向
│     ├─ PixelArt.ts             # 像素画共用模块：PixelCanvas、调色板、小人/宝箱精灵、
│     │                          #   天空/砖块/地面/墙体等绘制原语（与实验二同一份）
│     └─ MazeScene.ts            # 场景：像素绘制、鼠标/键盘交互、路径移动、HUD
├─ package.json                  # Creator 3.8.8 项目标识
├─ settings/                     # 2D 渲染管线与项目设置
├─ 启动实验三.bat                 # 一键启动：检查/按需构建 Web 版，起本地服务并开浏览器
├─ build-web.ps1                 # 命令行构建 Web Desktop 版
├─ tools/
│  ├─ astar-test.mjs             # Node 单元测试：地图、A*、Dijkstra 最优性对照
│  ├─ cdp-check.js               # 无头浏览器端到端自检 + 截图
│  ├─ cdp-eval.js                # 在运行中的游戏页面执行表达式
│  ├─ start-web-desktop.bat      # 一键启动 Web 版的模板（构建时自动复制到产物目录）
│  └─ out/                       # 测试输出：maze-20261029.tmx / .txt、测试日志
├─ build/web-desktop/            # 已构建、可直接运行的 Web 版
├─ screenshot*.png               # 运行截图
├─ README.md
└─ REPORT.md
```

详细的实验报告（需求分析、设计、A\* 推导、测试数据、课后思考、问题分析）见
[`REPORT.md`](REPORT.md)。

## 打开与运行

### 在编辑器中运行

1. 启动 Cocos Creator 3.8.8，选择“打开其他项目”，指向本目录
   `experiments/lab3-maze-treasure`。
2. 打开 `assets/main.scene`，层级为 `Canvas（挂 MazeScene）→ Camera`。
3. 点击编辑器顶部的预览按钮。

命令行启动编辑器：

```powershell
& "$env:USERPROFILE\Cocos\Creator\3.8.8\CocosCreator.exe" --project (Resolve-Path .\experiments\lab3-maze-treasure)
```

### 构建并在浏览器中运行

在仓库根目录执行：

```powershell
powershell -ExecutionPolicy Bypass -File .\experiments\lab3-maze-treasure\build-web.ps1
```

脚本用 `CocosCreator.exe --build` 构建，把 `build/web-desktop/index.html` 等产物
写到 `build/web-desktop/`，并把 `tools/start-web-desktop.bat` 复制进去。
（Creator 命令行成功时的退出码是 **36**，脚本已按此判断。）

**一键启动（Windows，推荐）**：直接双击本目录下的 `启动实验三.bat`。脚本会：

1. 检查 `build/web-desktop/index.html`，缺失时询问是否调用 `build-web.ps1` 现场构建，
   构建完成后再继续（命令行传 `/y` 或 `/build` 可跳过询问）；
2. 找到产物里的 `启动实验三.bat`（缺失时自动从 `tools/start-web-desktop.bat` 复制）
   并交给它启动；
3. 使用 **8766** 端口（刻意与实验二的 8765 区分开，两个实验可以同时跑），端口空闲时
   自动 `python -m http.server`，等页面返回 200 后再打开默认浏览器。

构建产物必须通过 HTTP 打开（ES Module 不支持 `file://`）：

```powershell
cd .\experiments\lab3-maze-treasure\build\web-desktop
python -m http.server 8765
```

浏览器打开 <http://127.0.0.1:8765/>。

**在产物目录里启动**：`build/web-desktop/启动实验三.bat` 是构建时复制进去的同一份
脚本，只能在该目录内使用；它的行为与项目根目录的入口一致：检查 8766 端口，
必要时自动启动 `python -m http.server` 并等待页面可访问，然后打开默认浏览器。

### 自动化自检

单元测试（不需要引擎，直接跑 TypeScript 逻辑）：

```powershell
cd .\experiments\lab3-maze-treasure
node .\tools\astar-test.mjs
```

端到端自检（真实浏览器 + CDP）：

```powershell
Start-Process msedge -ArgumentList @(
  '--headless=new', '--disable-gpu', '--enable-unsafe-swiftshader',
  '--remote-debugging-port=9222', '--window-size=1440,1120',
  'http://127.0.0.1:8765/'
)
cd .\experiments\lab3-maze-treasure
node .\tools\cdp-check.js
```

`cdp-check.js` 默认连 `http://127.0.0.1:8765/`；如果页面开在别的端口（例如用一键脚本的
8766），先设置环境变量再运行：

```powershell
$env:LAB3_URL = 'http://127.0.0.1:8766/'
node .\tools\cdp-check.js
```

`cdp-check.js` 会刷新页面后检查：场景与组件、4 个 Graphics 节点、HUD 文本、
迷宫尺寸与密室数量，然后用**真实的鼠标点击**（`mousemove/mousedown/mouseup`）
点宝箱格、用**真实的键盘事件**按 `D` / `空格` / `R`，再点一次墙体，
最后输出 19 条断言与 5 张截图。

## 操作

| 输入 | 功能 |
| --- | --- |
| 鼠标左键点击空地 | A\* 从当前站位寻路到该格，小人沿路径走过去 |
| 鼠标左键点击墙体 | 在该格显示禁止图标，HUD 提示“这里是墙，禁止通行” |
| `空格` | 直接寻路到宝箱 |
| `R` | 换一张迷宫（种子 +1），宝箱与步数清零 |
| `V` | 显示 / 隐藏搜索过程（CLOSED 表与 OPEN 表前沿） |
| `D` | 四方向 / 八方向寻路切换，并立即重新寻路验证 |
| 触摸屏点击 | 与鼠标左键相同（`TOUCH_END` 事件） |

## 画面与玩法

- 深色渐变背景 + 双层点状纹理，棋盘四周有外框与内阴影；
- 地面格用米色砖纹（每格用种子哈希挑选点缀位置，保证同一张图每次一样）；
- 墙体格用蓝灰色砖块 + 深色缝隙，外圈整圈是墙，迷宫不会“漏边”；
- 宝箱：金色箱体、深色箱盖、锁扣与光晕，带上下轻微浮动；
- 小人：蓝色制服 + 浅色脸 + 红色安全帽，走路时按纹素上下踏步、左右换帧；
- 路径：一条奶油色方块台阶带 + 每格中心一个白色节点方块，能一眼看出 A\* 选中的走向；
- 鼠标悬停：格子四角画像素角标（地面青色 / 墙体红色），点到墙上的格子则弹出一个闪烁的像素叉；
- 搜索过程：CLOSED 表格子青色，OPEN 表（前沿）橙色，可直观看到 A\* 的扩张过程；
- 封闭密室：暗红色格子 + “×” 标记，点进去会返回寻路失败的提示；
- 收集宝箱时爆出 22 颗金色像素粒子；
- 顶部 HUD 显示标题、种子与方向、宝箱数 / 步数 / A\* 扩展节点数 / 路径长度 / 耗时；
  底部提示条列出全部快捷键。

## 程序结构

四个脚本职责分明，`MazeScene.ts` 挂在 `Canvas` 上：

| 文件 | 主要成员 | 作用 |
| --- | --- | --- |
| `MazeMap.ts` | `MAP_WIDTH=30` / `MAP_HEIGHT=20` / `UNIT=30`、`Lcg`、`generate()`、`isWall()`、`reachableFrom()`、`toTmx()`、`toAscii()` | 地图数据层：生成迷宫与封闭密室、导出 Tiled 地图与 ASCII 图 |
| `AStar.ts` | `NodeStatus`、`initMap()`、`resetStatus()`、`search()`、`heuristic()`、`calculateValues()`、`ifChangeParent()`、`checkNeighboringNodes()` | 算法层：OPEN / CLOSED 表 + 四/八方向 + 估价函数可切换 |
| `PixelArt.ts` | `PixelCanvas`（`rect` / `layer` / `flush`）、`snap`、`hash`、`drawSprite`、`stairLine`、`paintSky` / `paintWallBlock` / `paintFloorCell`、`MAZE_HERO_WALK`、`CHEST_SPRITE` | 表现层底座：把坐标吸附到纹素网格上画像素色块，并提供小人/宝箱精灵与各类贴图原语 |
| `MazeScene.ts` | `onLoad/start/update/onDestroy`、`layout()`、`pickAt()`、`walkTo()`、`stepMove()`、`onArrive()`、`draw*()`、`drawCross()` | 表现层：节点创建、像素绘制、输入、移动与 HUD |

关键坐标关系（棋盘翻转，迷宫第 0 行在最上面）：

```text
纹素边长          unit = max(2, round(raw / 13 / 2) * 2)          // raw 为格子的理论边长
格子边长          tile = max(unit*2, floor(raw / (unit*2)) * (unit*2))
格子中心局部坐标  px = boardLeft + (x + 0.5) * tile
                  py = boardBottom + (MAP_HEIGHT - 1 - y + 0.5) * tile
屏幕坐标 → 格子   先 convertToNodeSpaceAR 得到局部坐标，再按上式反解
```

棋盘尺寸由画布尺寸决定：`raw = min((W-56)/30, (H-HUD_TOP-HUD_BOTTOM-10)/20)`，
所以窗口放大时格子自动变大；`update()` 中检测到画布尺寸变化会重新布局。
所有像素坐标都会被 `PixelCanvas` 吸附到 `unit` 的整数倍上，`tile` 也取 `unit` 的偶数倍，
这样格心、格线与纹素网格三者对齐，放大后不会出现半像素糊边。

## 实现要点

1. **等价于 Tiled 的二维数组地图**：指导书要求用 Tiled 画 `superMaze.tmx`；本项目
   在运行时用二维数组 `tiles[x][y]`（0 地面 / 1 墙体）生成同样 30×20、每格 30px、
   图层名 `mainLayer` 的地图，`toTmx()` 还能把它导出成 Tiled 可直接打开的
   `.tmx`（见 `tools/out/maze-20261029.tmx`），两种方式等价。
2. **递归回溯凿迷宫 + 打通环路**：先铺满墙，再在奇数坐标的“单元”之间用显式栈做
   递归回溯凿通，最后随机打通若干墙形成环路，让八方向寻路有“抄近道”的空间。
3. **封闭密室**：找“死胡同尽头 → 唯一邻居 → 邻居的另一格”的三段结构，把最后一格
   砌成墙，于是前两格变成四面封闭的密室；生成后用 `reachableFrom()` 验证
   除密室外全部地面仍可从起点到达。默认种子下有 2 个密室（共 4 格）。
4. **A\* 与指导书的对应**：`calculateValues()` 算 g/h/f，`ifChangeParent()` 在发现更短
   g 时改父节点，`checkNeighboringNodes()` 检查 8 个方向，`search()` 是主循环。
   两处工程改进：(a) OPEN 表用按 f 升序维护的数组代替链表，f 相同时优先 h 小的节点；
   (b) 允许“重开 CLOSED 表”，减少因估价函数不满足一致性而被提前关闭造成的偏差
   （八方向 + 曼哈顿仍会有 16/277 条次优，说明估价函数必须与移动模型匹配）。
5. **禁止贴角斜穿**：对角线移动时要求两个正交邻居都不是墙，否则路径会从两堵墙的
   夹角里挤过去，视觉上“穿墙”。
6. **估价函数可切换**：八方向默认对角距离 `max(dx,dy)+0.4*min(dx,dy)`，四方向用曼哈顿
   距离。指导书原版（八方向 + 曼哈顿 + 1.4 斜走）会高估，实测 277 个目标里有 16 条
   次优路径（详见 REPORT 第七节）。
7. **状态机与定时更新**：`Idle` / `Moving` 两态；`stepMove(dt)` 按“格/秒”推进，
   一帧内用预算循环走完多格，走完后 `onArrive()` 更新站位、累计步数、判断是否
   踩到宝箱——对应指导书的 `moveOnPath()` + `update()` 定时判定。
8. **触摸/鼠标/键盘统一入口**：`TOUCH_END`、`MOUSE_UP`、`KeyCode.SPACE/R/V/D` 全部
   走 `pickAt()` / `walkTo()`，屏幕坐标经 `convertToNodeSpaceAR` 转成格子，
   和指导书 `onTouchBegan` 里 `x/UNIT`、`(visibleSize.height-y)/UNIT` 的换算等价。
9. **确定性随机**：一切随机都来自 `Lcg(seed)`（`Math.imul` 线性同余），同一种子的
   迷宫、宝箱位置、地面装饰完全一致，方便复现与自动化测试。
10. **兼容性**：`onDestroy` 中解除全部 `input` 监听；`Label` 用
    `enableOutline / outlineColor / outlineWidth` 做描边（3.8.8 已移除 `LabelOutline`）。
11. **像素画渲染管线**：`PixelArt.ts` 的 `PixelCanvas` 把 `Graphics` 包成一块“纹素画布”——
    所有坐标先 `snap()` 到 `unit` 的整数倍，同色矩形在同一次提交里合并成一个
    `fill()`，最后 `flush()` 一次性画完。于是墙砖、地砖、台阶、小人、宝箱全由整块
    色块拼成，边缘是硬边像素；`layer()` 用来隔开需要半透明叠加的层（光晕、悬停高亮），
    避免同一层内重叠处叠出深色斑。
    - 小人 2 帧行走动画（`MAZE_HERO_WALK`）是 8×11 的字符画，按精灵自身尺寸换算纹素
      边长，站在格心不会溢到相邻格子；`drawTreasure()` 的宝箱 `CHEST_SPRITE` 同理；
    - 每格砖缝的点缀位置由 `hash(x, y, seed)` 决定，同一张迷宫每次渲染完全一样；
    - 路径是用 `stairLine()`（按纹素台阶前进）画的奶油色带子，逐格再叠一个白色节点方块；
      “禁止通行”的叉由 `drawCross()` 每步落一块 2×2 纹素拼成——对角线上用台阶线会因
      吸附错位成断续的方格，逐纹素叠方块才是连续的像素叉。

## 与实验要求对照

| # | 指导书 3.5 实验要求 | 本实现 |
| --- | --- | --- |
| 1 | 使用 Tiled 创建 30×20 迷宫地图，配置图层与资源 | 运行时生成等价的 `tiles[x][y]` 二维数组，并用 `toTmx()` 导出可被 Tiled 打开的 `.tmx`（30×20、`mainLayer`、图块 30px） |
| 2 | 修改 A\* 相关函数（`calculateValues` / `ifChangeParent` / `checkNeighboringNodes` / `aStar`） | `AStar.ts` 一一对应实现，斜走 1.4、直走 1.0，OPEN / CLOSED 表与父节点更新完整 |
| 3 | 建立 `MazeScene`，实现地图加载、精灵显示、触摸交互、路径绘制、自动移动 | `MazeScene.ts` 程序化绘制地图/小人/宝箱/路径，支持鼠标、触摸、键盘，`stepMove()` 沿路径自动移动 |
| 4 | 验证可达位置寻路成功、不可达位置给出提示 | 277 个可达目标全部返回合法路径；封闭密室与墙体点击分别给出“寻路失败”“禁止通行” |
| 5 | 撰写报告：目的、环境、关键实现、截图、问题分析、总结 | 见 [`REPORT.md`](REPORT.md) |
| 6 | 课后思考：四方向 vs 八方向、启发式函数影响、障碍物附近搜索改进 | REPORT 第七节：四/八方向实测对比、曼哈顿估价导出的 16/277 次优路径、禁止贴角斜穿与 CLOSED 重开 |

## 验证结果

- Cocos Creator 3.8.8 命令行构建成功（退出码 36），生成 `build/web-desktop/`
  共 28 个文件、约 6.6 MB（含一键启动脚本 `启动实验三.bat`）。
- `node tools/astar-test.mjs`：**24 / 24 项通过**，包含 277 个目标的 A\* 与 Dijkstra
  逐条最优性对照、密室失败场景、四/八方向对比。
- 无头 Edge + CDP：**19 / 19 项通过**，`window.__lab3Errors` 为空；真实鼠标点击宝箱格
  `(23,11)` 后得到 38 格路径、扩展 111 个节点、代价 1122、耗时 15ms；走完后 `collected=1`、
  累计 37 步；按 `D` 切四方向后按空格重寻路得到 19 格路径、扩展 19 个节点；
  点击墙体 `(2,14)` 只产生禁止标记与提示、不移动；按 `R` 后种子变为 20261030，
  地面格 280、密室 2 个、计数清零。

## 已知限制

- 迷宫不是 Tiled 编辑器的产物，而是运行时二维数组；这是项目“不依赖外部图片/地图”
  的定制约束所致，地图尺寸、图层结构、瓦片密度与指导书一致，且可导出 `.tmx`。
- 八方向默认使用对角距离估价（比指导书原版的曼哈顿更“贴合”1.4 的对角代价）；
  指导书的写法仍保留为可选参数，并在报告中给出对比数据。
- 宝箱只在可达区域内刷新，且与小人当前站位曼哈顿距离 ≥ 10 格，因此不会出现
  “开局就在脚下”或“宝箱不可达”的退化情况。
- Web 构建为 debug 版（便于看日志）；发布时可改为 release。
- 移动速度与格宽成比例（9 格/秒），窗口越大看起来越快，这是为了保持“格/秒”的
  手感一致。
