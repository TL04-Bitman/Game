# 实验三实验报告：游戏中的人工智能 —— 迷宫寻宝

| 项目 | 内容 |
| --- | --- |
| 课程 | 游戏软件开发 |
| 实验 | 实验三 游戏中的人工智能——迷宫寻宝（综合型，4 学时） |
| 开发环境 | Windows 11 + Cocos Creator 3.8.8 + TypeScript + Node.js 24.18.0 + Microsoft Edge（无头，CDP 自动化） |
| 交付目录 | `experiments/lab3-maze-treasure/` |

## 一、实验目的

1. 掌握 Tiled 地图编辑器的基本操作，能够创建 30×20 的迷宫瓦片地图；
2. 理解 A\* 寻路算法的原理以及 OPEN 表、CLOSED 表的作用；
3. 掌握 A\* 中估价函数、相邻节点检查与父节点更新的实现方法；
4. 掌握 `MazeScene` 场景类的建立与初始化方法；
5. 掌握触摸事件监听、路径绘制、精灵移动与定时器更新的实现方法；
6. 综合运用 A\* 算法完成迷宫寻宝游戏，并设计简洁直观的交互界面。

## 二、实验环境

| 组件 | 版本 / 说明 |
| --- | --- |
| 操作系统 | Windows 11 |
| 引擎 | Cocos Creator 3.8.8（`C:\Users\33006\Cocos\Creator\3.8.8`） |
| 语言 | TypeScript（引擎内置编译），Node.js 24.18.0（直接执行 `.ts` 跑算法单元测试） |
| 渲染 | 2D 管线，`cc.Graphics` + `cc.Label`，无任何图片/音频资源 |
| 浏览器 | Microsoft Edge（`--headless=new`，`--remote-debugging-port=9222`） |
| 构建 | `CocosCreator.exe --build platform=web-desktop`，退出码 36 表示成功 |

> 指导书以 cocos2d-x C++ 为参考技术栈（`MazeScene::init` / `onTouchBegan` /
> `moveOnPath` / `update`）。本机安装的是 cocos2d-x 的后续产品 Cocos Creator 3.8.8，
> 因此用 TypeScript 的 `Component` 生命周期、`input` 事件系统与 `Graphics` API
> 实现同样的功能，并在第七、八节说明与 C++ 版本的差异。

## 三、需求分析

指导书 3.4 的 7 个步骤与 3.5 的 6 条要求可归纳为以下功能点：

| 编号 | 功能 | 验收标准 |
| --- | --- | --- |
| F1 | 迷宫地图 | 30 列 × 20 行，单图层，墙体/地面两类瓦片 |
| F2 | 场景初始化 | 场景名 `MazeScene`，加载地图、放置起点小人、放置宝箱、绘制 HUD |
| F3 | 触摸/鼠标交互 | 点击空地寻路；点击墙体只显示禁止标记不移动；点击不可达区域给出失败提示 |
| F4 | A\* 寻路 | 直走代价 1.0 边长、斜走 1.4 边长；维护 OPEN / CLOSED 表与父节点指针 |
| F5 | 路径绘制与自动移动 | 画出从起点到目标的折线，小人在定时更新中沿路径逐格移动 |
| F6 | 到达判定 | 小人走到宝箱格后 `collected+1`、宝箱刷新到新的可达位置、清空上一次的搜索着色、把当前格设为新起点 |
| F7 | 交互界面 | 显示宝箱数、步数、搜索统计；提供换迷宫、切换四/八方向、查看搜索过程等快捷操作 |

## 四、总体设计

### 4.1 模块划分

```text
MazeMap.ts（数据层）
   ├─ MAP_WIDTH=30 / MAP_HEIGHT=20 / UNIT=30
   ├─ Lcg                    线性同余随机数（可复现）
   ├─ generate(seed)         铺墙 → 递归回溯凿通 → 打通环路 → 起点壁龛
   │                         → 中央大厅 → 封闭密室 → 连通性校验
   ├─ isWall / inBounds / reachableFrom
   └─ toTmx / toAscii        导出 Tiled 地图与 ASCII 文本
                 ▲
                 │ tiles[x][y]
AStar.ts（算法层）
   ├─ initMap(maze) / resetStatus()
   ├─ search(maze, origin, destination)
   ├─ heuristic()            manhattan / octile
   ├─ calculateValues()      g / h / f
   ├─ ifChangeParent()       OPEN 表内的改父节点，CLOSED 表则重开
   └─ checkNeighboringNodes() 4 或 8 方向，禁止贴角斜穿
                 ▲
                 │ SearchResult { path, closed, open, stats }
PixelArt.ts（像素画底座，与实验二共用同一份）
   ├─ PixelCanvas            snap + 同色矩形合并 + layer() / flush()
   ├─ SKY / SAND / STONE …   调色板常量，hash() 确定性哈希
   ├─ drawSprite / stairLine / octagon / paintSky / paintWallBlock / paintFloorCell
   └─ MAZE_HERO_WALK / CHEST_SPRITE      像素精灵（字符画）
                 ▲
                 │ 像素原语
MazeScene.ts（表现层）
   ├─ onLoad / start / update / onDestroy
   ├─ createNodes / layout          Graphics×4 + Label×5
   ├─ pickAt / walkTo / stepMove   输入 → 寻路 → 移动
   ├─ onArrive / spawnTreasure     到达结算与新宝箱
   └─ drawStatic / drawBoard / drawOverlay / drawActors
```

数据层与算法层是**纯 TypeScript，不 import 任何 `cc` 模块**，所以不启动引擎也能测：
`tools/astar-test.mjs` 把 `assets/scripts/MazeMap.ts`、`AStar.ts` 复制到临时目录改名为
`.mts`（补上 ESM 需要的扩展名），交给 Node 24 的类型擦除直接执行——测的就是游戏里
运行的那份源码，不是另写一遍的副本。

### 4.2 场景节点结构

```text
main.scene
└─ Canvas（UITransform + Canvas + Widget + MazeScene）
   ├─ Camera（UI 相机）
   ├─ BgGfx      背景与 HUD 底条
   ├─ BoardGfx   棋盘：地面 / 墙体 / 密室 / 外框
   ├─ OverlayGfx 搜索过程（CLOSED / OPEN）与路径
   ├─ ActorGfx   宝箱、小人、粒子
   ├─ Title / Seed / Info / Hint / Tip  五个 Label
```

创建顺序即绘制顺序：`Graphics` 节点先创建、`Label` 后创建，所以文字永远在最上层。

### 4.3 坐标映射

迷宫第 0 行在屏幕最上方，而 Creator 的 UI 坐标系 y 轴向上，因此绘制与拾取都用翻转公式：

```text
px = boardLeft   + (x + 0.5) * tile
py = boardBottom + (MAX_Y - y + 0.5) * tile        // MAX_Y = MAP_HEIGHT - 1
screenToCell: local = convertToNodeSpaceAR(uiLocation)
              x = floor((local.x - boardLeft) / tile)
              y = MAX_Y - floor((local.y - boardBottom) / tile)
```

棋盘大小随画布自适应（`tile` 与纹素 `unit` 都是整数倍关系，见 §5.9）：

```text
raw  = min((W - 56) / 30, (H - HUD_TOP - HUD_BOTTOM - 10) / 20)
unit = max(2, round(raw / 13 / 2) * 2)                  // 纹素边长，一格约 13 个纹素
tile = max(unit * 2, floor(raw / (unit * 2)) * (unit * 2))
```

56 是左右留白，`HUD_TOP` / `HUD_BOTTOM`（74 / 52）是顶部 HUD 与底部提示条的高度，
10 是安全间距。设计分辨率 1280×720，实测窗口 1440×1120 时 Canvas 为 1280×960，
得到 `unit = 4`、`tile = 40`，棋盘 1200×800，正好放在两条 HUD 之间。

## 五、关键实现过程

### 5.1 地图数据：与 Tiled 的 `superMaze.tmx` 等价

指导书要求用 Tiled 新建 30×20 的地图、选 `ak's_assets_0.png` 图块、围出迷宫。
本实验的定制约束是“不依赖外部图片/地图资源”，因此改为在 `MazeMap.ts` 里用二维数组
生成同样结构的数据：

```ts
export const MAP_WIDTH = 30;      // 列
export const MAP_HEIGHT = 20;     // 行
export const UNIT = 30;           // 每格 30px，与 Tiled 的 tilewidth 一致
export const TILE_FLOOR = 0;      // 地面（对应 GID 1）
export const TILE_WALL = 1;       // 墙体（对应 GID 2）

tiles: number[][];   // tiles[x][y]，与指导书 mapNode** map 的索引方式一致
```

为了证明“等价”，`MazeMap.toTmx()` 会把内存中的数组导出成真正的 Tiled 地图：

```xml
<map version="1.10" orientation="orthogonal" width="30" height="20" tilewidth="30" tileheight="30">
 <tileset firstgid="1" name="maze_tiles" tilewidth="30" tileheight="30" tilecount="2" columns="2">
  <image source="maze_tiles.png" width="60" height="30"/>
 </tileset>
 <layer id="1" name="mainLayer" width="30" height="20">
  <data encoding="csv">1,1,2,2,2, ... </data>
 </layer>
</map>
```

导出文件在 `tools/out/maze-20261029.tmx`（由 `node tools/astar-test.mjs --dump` 生成），
可以直接用 Tiled 打开、修改，再按同样的 CSV 解析回数组。`toAscii()` 还能输出
`#`（墙）/ `.`（地面）的文本图，便于在终端里快速检查：

```text
..############################
....#.#...........#.#.......##
###.#.#.###.#####.#.#.#.###.##
...
##############################
##############################
```

### 5.2 迷宫生成

1. **铺墙**：`tiles` 全部填 `TILE_WALL`；
2. **递归回溯**：以奇数坐标 `(1,1) (1,3) …` 为“单元”，用显式栈代替递归，
   每次随机选一个未访问的 2 格远邻居，打通中间的墙；
3. **打通环路**：随机把若干堵“两侧都是地面”的墙改成地面，让迷宫出现环路；
   纯树状迷宫下八方向几乎没有意义（任意两点的曼哈顿距离都等于路径代价），有了环路
   才能体现对角移动的优势；
4. **起点壁龛 / 中央大厅**：保证 `(0,0)` 起点周围有 2×2 的空地，避免开局被夹死；
5. **封闭密室**：见 5.3；
6. **连通性校验**：`reachableFrom(0,0)` 逐格检查，除密室外的地面必须全部可达。

所有随机都来自 `Lcg`（线性同余，`state = (imul(state, 1664525) + 1013904223) >>> 0`），
同一个种子永远得到同一张迷宫——这是后面做自动化测试与写报告数据的前提。

### 5.3 封闭密室（演示“不可达”）

先找到“死胡同尽头 `T` → 唯一邻居 `U` → `U` 的另一邻居 `V`”这种三段结构，
把 `V` 砌成墙，`T`、`U` 两格就变成了四面封闭的密室。为了不破坏主迷宫，
每次尝试都先复制一份地图做“连通性试算”：

```ts
const trial = tiles.map((col) => col.slice());
trial[vx][vy] = TILE_WALL;
const reach = this.reachableMap(trial, 0, 0);
// 除密室两格外，其余地面必须仍可从起点走到；否则放弃这次改造
```

默认种子 20261029 下生成 **2 个密室（共 4 格）**，地图上有 281 格地面，
其中 **277 格** 从起点可达，剩下 4 格正是密室内部。点击密室里的格子，
A\* 会把整张图扩展完仍找不到目标，于是返回失败并提示“目标被墙完全封死”。

### 5.4 A\* 算法

严格对应指导书的四个函数：

| 指导书（C++） | 本实验（TypeScript） | 说明 |
| --- | --- | --- |
| `calculateValues()` | `AStar.calculateValues()` | 斜走 g += 1.4×UNIT，直走 g += UNIT，再算 h、f |
| `ifChangeParent()` | `AStar.ifChangeParent()` | OPEN 表中发现更小 g 时改父节点并重排 |
| `checkNeighboringNodes()` | `AStar.checkNeighboringNodes()` | 8 方向（可切 4 方向）遍历，跳过越界/墙/CLOSED |
| `aStar()` | `AStar.search()` | 主循环：取 OPEN 表首节点 → 入 CLOSED → 扩展邻居 |

```ts
private calculateValues(nx: number, ny: number, diagonal: boolean, parent: MapNode, dest: Cell): void {
    const node = this.map[nx][ny];
    node.gValue = parent.gValue + (diagonal ? DIAGONAL_RATIO * this.unit : this.unit); // 1.4 / 1.0
    node.hValue = this.heuristic(nx, ny, dest);
    node.fValue = node.gValue + node.hValue;
}

private ifChangeParent(nx: number, ny: number, diagonal: boolean, parent: MapNode): boolean {
    const node = this.map[nx][ny];
    const step = diagonal ? DIAGONAL_RATIO * this.unit : this.unit;
    if (node.gValue > parent.gValue + step) {
        node.parent = parent;
        node.gValue = parent.gValue + step;
        node.fValue = node.gValue + node.hValue;
        return true;
    }
    return false;
}
```

三处针对实际问题的改进：

1. **OPEN 表用有序数组**：指导书的 `openList` 是链表，每次取“f 最小”要遍历；
   这里在插入时按 f 升序维护，取 `openList[0]` 即最优节点，
   f 相同时优先挑 h 更小的（离目标更近），能显著减少扩展节点数。
2. **禁止贴角斜穿**（`cornerCheck`）：

   ```ts
   if (diagonal && this.cornerCheck) {
       const sideA = this.map[node.x + dirs[i][0]][node.y];
       const sideB = this.map[node.x][node.y + dirs[i][1]];
       if (sideA.status === NotAccess || sideB.status === NotAccess) continue;
   }
   ```

   否则路径会从两堵墙的对角缝隙里“穿”过去，视觉上像穿墙。
3. **允许重开 CLOSED 表**：当估价函数不满足一致性时（例如八方向 + 曼哈顿），
   已经进入 CLOSED 的节点仍可能被更短的路径更新，此时把它重新插入 OPEN 表：

   ```ts
   } else if (neighbor.status === NodeStatus.InClosedList) {
       if (this.ifChangeParent(nx, ny, diagonal, node)) this.insertToOpenList(neighbor);
   }
   ```

   重开 CLOSED 表能把“先被关闭、但其实还有更短路径”的节点纠正回来，对保持最优性有帮助；
   但它无法弥补“终点被过早弹出”造成的次优——八方向 + 曼哈顿仍有 16/277 条次优（见 7.2），
   所以本实验默认使用可采纳的对角距离估价，曼哈顿只用于四方向与对照实验。

### 5.5 场景初始化

`MazeScene` 挂在 `Canvas` 上，`onLoad` 做四件事：读画布尺寸 → 建节点 → 布局 →
生成地图，`start` 里完成首帧绘制：

```ts
onLoad() {
    profiler.hideStats();
    this.readViewSize();       // 读 Canvas 的 UITransform，决定棋盘大小
    this.createNodes();        // 4 个 Graphics + 5 个 Label
    this.layout();             // 计算 tile、棋盘位置、摆放所有节点
    this.resetGame(this.seed); // 生成迷宫、A* 初始化、放宝箱
    this.bindInput();          // 键盘 / 触摸 / 鼠标
}
```

`layout()` 里除了算尺寸，还要把进行中的移动取消并把小人放回当前站位格，
避免窗口大小变化时小人“飞”到旧坐标上。

### 5.6 触摸交互与坐标换算

指导书在 `onTouchBegan` 里用 `x/UNIT`、`(visibleSize.height-y)/UNIT` 把屏幕坐标
换算成格子。Creator 有 `UITransform.convertToNodeSpaceAR`，直接换算到节点局部坐标：

```ts
private screenToCell(uiX: number, uiY: number): Cell | null {
    const ui = this.getComponent(UITransform);
    if (!ui) return null;
    const local = ui.convertToNodeSpaceAR(new Vec3(uiX, uiY, 0));
    return this.cellAt(local.x, local.y);
}
```

点击处理 `pickAt()` 分三种情况（对应指导书“允许移动 / 设置禁止图标”的分支）：

```ts
if (this.state === MoveState.Moving) { this.showTip('小人还在路上…', 0.8); return; }
if (this.maze.isWall(cell.x, cell.y)) {
    this.forbid = cell; this.forbidTimer = 0.8;           // 显示禁止图标
    this.showTip('这里是墙，禁止通行', 1.2, true); return;
}
this.walkTo(cell);                                        // A* 寻路 + 开始移动
```

鼠标（`MOUSE_UP`）、触摸（`TOUCH_END`）共用这段逻辑；键盘 `空格` 等价于点宝箱所在格，
`D` 切换四/八方向，`R` 换迷宫（种子 +1），`V` 切换是否绘制搜索过程。

### 5.7 路径绘制与自动移动

对应指导书的 `moveOnPath()`：A\* 返回的 `path` 已经是“起点 → 终点”的格子序列
（内部用父节点指针逆序回溯得到），本实验把它转成格子中心坐标，用 `stairLine()` 按纹素
“台阶式”前进画一条奶油色带子（斜走也不会出现锯齿），再在每格中心叠一个白色节点方块。
台阶块彼此重叠，所以这些层都用不透明色——半透明会在重叠处叠出深色斑；只有外层光晕
单独放进一个 `pc.layer()` 里做半透明叠加。

移动则用“速度 × 时间预算”的循环，一帧内可以走完多格，掉帧也不会穿越：

```ts
private stepMove(dt: number) {
    let budget = this.tile * STEP_SPEED * dt;      // 9 格/秒
    while (budget > 0 && this.waypoint < this.path.length) {
        const target = this.cellCenter(this.path[this.waypoint]);
        const dx = target.x - this.player.x, dy = target.y - this.player.y;
        const dist = Math.hypot(dx, dy);
        if (dist <= budget) { this.player.x = target.x; this.player.y = target.y;
                              budget -= dist; this.waypoint++; }
        else { this.player.x += dx / dist * budget; this.player.y += dy / dist * budget;
               budget = 0; }
    }
    if (this.waypoint >= this.path.length) this.onArrive();
}
```

`walkPhase` 随走过的距离增加（跨格时 +1.1，格内按 `budget / tile * 3.2`），用来驱动小人
在 `MAZE_HERO_WALK` 的两帧之间轮换、并按 `sin(walkPhase)` 上下踏步，形成“走路”的感觉；
停下时相位不再增长，帧与踏步就冻结在当前值。

### 5.8 定时更新与到达判定

指导书的 `update()` 用 `intersectsRect` 判断笑脸是否碰到宝箱。本实验不用碰撞盒，
而是判断“走到路径终点时，终点格是否就是宝箱格”，语义更精确：

```ts
private onArrive() {
    const last = this.path[this.path.length - 1];
    this.steps += Math.max(0, this.path.length - 1);
    this.origin = { x: last.x, y: last.y };      // 终点成为新的起点
    this.state = MoveState.Idle;
    this.path = []; this.waypoint = 0;
    this.player = this.cellCenter(this.origin);
    if (last.x === this.treasure.x && last.y === this.treasure.y) {
        this.collected++;
        this.burst(this.player.x, this.player.y, GOLD);   // 22 颗金色粒子
        this.showTip(`找到宝箱 +1（累计 ${this.collected} 个）`);
        this.spawnTreasure();                    // 刷新宝箱
        this.closed = []; this.frontier = [];    // 清掉上一次的搜索着色
    }
    this.updateHud();
}
```

新的宝箱只在“从新起点可达、且曼哈顿距离 ≥ 10 格”的格子里按 `seed ^ (collected+1)*7919`
选取，保证既不会紧贴脚下，也不会出现在封闭密室里。

### 5.9 绘制细节

画面统一走 `PixelArt.ts` 的像素画管线：所有形状先画进 `PixelCanvas`——坐标 `snap()` 到
`unit` 纹素网格、同色矩形合并成一次 `fill()`、`layer()` 隔开需要半透明叠加的层，
所以边缘是硬边像素，没有抗锯齿的圆角和渐变。

- **背景**：垂直渐变的深蓝 + 双层点阵纹理 + 棋盘外框与内阴影，全部用方块拼，不用圆；
- **地面**：米色砖 + `hash(x, y, seed)`（`Math.imul` 哈希，非随机）决定的点缀位置，同一张图
  每次重绘完全一致，不会闪烁；
- **墙体**：蓝灰砖块 + 深色缝隙 + 顶部高光，外圈整圈是墙；
- **搜索过程**：`OverlayGfx` 先画 CLOSED 表格子（浅青），再画 OPEN 表前沿（橙色），
  最后画路径；`visitedAlpha` 从 1 起每秒减 0.1（约 10 秒淡出），走到终点时立即清零，
  避免长期遮挡地图；
- **宝箱**：`CHEST_SPRITE` 字符画（金色箱体 + 深色箱盖 + 锁扣），`sin(time)` 上下浮动；
- **小人**：`MAZE_HERO_WALK` 两帧字符画（蓝色制服 + 浅色脸 + 红色安全帽），按 `walkPhase`
  轮换并 ±1 纹素踏步；
- **禁止标记**：被点的格心画一个 `drawCross()` 拼的 2 纹素粗像素叉，`forbidTimer` 到期自动消失；
- **悬停**：格子的四个角各画两笔 L 形像素角标（地面青色 / 墙体红色），提示“这一格会被点中”；
- **HUD**：`Graphics` 画顶部/底部横条与分隔线，5 个 `Label` 负责文字，
  使用 `enableOutline` 保证在任何背景上都清晰。

## 六、运行结果与测试

### 6.1 构建与运行

```powershell
powershell -ExecutionPolicy Bypass -File .\experiments\lab3-maze-treasure\build-web.ps1
# Cocos Creator 退出码 36（成功），生成 build/web-desktop/ 共 28 个文件、约 6.8 MB
cd .\experiments\lab3-maze-treasure\build\web-desktop
python -m http.server 8765
```

浏览器打开 <http://127.0.0.1:8765/>。也可以直接双击实验目录根部的 `启动实验三.bat`：
它先检查构建产物，缺失时询问并调用 `build-web.ps1` 现场构建，再转交给产物里的
`启动实验三.bat`——后者使用 **8766** 端口（刻意与实验二的 8765 分开，两个实验可以同时跑），
会先检查端口、必要时拉起 `python -m http.server`，等页面返回 200 后再打开默认浏览器。

用无头 Edge（`--headless=new --remote-debugging-port=9222`）打开
`http://127.0.0.1:8765/`，页面标题为 `Cocos Creator | lab3-maze-treasure`，
场景名 `main`，`Canvas` 组件为 `UITransform / Canvas / Widget / MazeScene`。

### 6.2 算法单元测试（`node tools/astar-test.mjs`）

不启动引擎，直接对 `MazeMap.ts` / `AStar.ts` 跑 **24 项断言**：

| 分组 | 检查项 | 结果 |
| --- | --- | --- |
| 迷宫生成 | 同种子可复现、不同种子不同、起点是地面、地面格 = 281、数组尺寸 30×20、`toAscii()` 尺寸、`toTmx()` 图层 | 7/7 通过 |
| 连通性 | 除密室外全部地面从起点可达、生成 2 个密室、密室 4 格不可达 | 3/3 通过 |
| A\* 八方向 | 277 个可达目标全部返回合法路径（不穿墙、不贴角斜穿） | 通过 |
| | 277 条路径代价与 Dijkstra 最优解**逐条**一致（不一致 0 条） | 通过 |
| | 搜索过程有扩展节点，平均每次扩展 89.9 个 | 通过 |
| | 对照实验：八方向 + 曼哈顿 h 时 16/277 条次优（详见第七节） | 通过 |
| 失败场景 | 点密室 (6,13) 失败且路径为空、失败时仍扩展 277 个节点、终点是墙 / 越界直接失败 | 4/4 通过 |
| A\* 四方向 | 32 个抽样目标全部合法、全部与 Dijkstra 一致、八方向 970 格 < 四方向 1013 格 | 3/3 通过 |
| 重复调用 | 同一实例重复搜索结果一致（47 格 / 扩展 177）、CLOSED 数 = 扩展次数、结束时 OPEN 剩 13 个前沿节点 | 3/3 通过 |

结论：搜索结果的**合法性与最优性都经过全图枚举验证**，不是“跑通了就行”。

### 6.3 端到端测试（`node tools/cdp-check.js`）

脚本刷新页面后用**真实鼠标事件**点击宝箱格 `(23,11)`、用**真实键盘事件**按
`D` / `空格` / `R`，再点一次墙 `(2,14)`，共 **19 条断言全部通过**（下表把同类断言合并展示）：

| 检查项 | 期望 | 实测 |
| --- | --- | --- |
| 页面标题 | `Cocos Creator \| lab3-maze-treasure` | 一致 |
| 运行时异常 | 无 | `window.__lab3Errors = []`，console.error 0 条 |
| 场景 | `main` | `main` |
| 组件 | `Canvas` 上挂 `MazeScene` | 通过 |
| 绘制节点 | 4 个 Graphics | `BgGfx / BoardGfx / OverlayGfx / ActorGfx` |
| 地图尺寸 | 30×20，地面 281 格 | 281 |
| 密室 | 2 个 | 2 |
| 首帧 HUD | 标题与“种子 20261029　八方向” | 一致 |
| 点击宝箱 | 进入移动状态并产生路径 | `state=1`，路径 38 格 |
| A\* 统计 | 扩展节点数 > 0 | 111 个，OPEN 峰值 17，代价 1122，15 ms |
| 到达判定 | `collected = 1` | 1，累计步数 37 = 路径格数 − 1 |
| 方向切换 | 按 `D` 后 `diagonal = false` | 一致 |
| 四方向寻路 | 按空格后重新寻路成功 | 19 格路径、扩展 19 个、代价 540 |
| 点墙 | 只标记禁止、不移动 | `forbid=(2,14)`，`state=0`，提示“这里是墙，禁止通行” |
| 换迷宫 | 按 `R` 种子 +1、计数清零 | 种子 20261030，宝箱 0、步数 0 |
| 新迷宫 | 仍是 30×20 且有密室 | 地面 280、密室 2 |

### 6.4 运行截图

| 截图 | 内容 |
| --- | --- |
| [`screenshot.png`](screenshot.png) / [`screenshot-search.png`](screenshot-search.png) | 点击宝箱后：CLOSED 表青色、OPEN 前沿橙色、奶油色像素路径带 + 白色节点方块、HUD 统计 |
| [`screenshot-collect.png`](screenshot-collect.png) | 走到宝箱后：宝箱 +1、金色像素粒子、提示“找到宝箱 +1（累计 1 个）” |
| [`screenshot-4dir.png`](screenshot-4dir.png) | 四方向模式：路径变成阶梯状，提示“四方向移动（只能直走）” |
| [`screenshot-blocked.png`](screenshot-blocked.png) | 点到墙上：该格出现红色像素叉，提示“这里是墙，禁止通行” |
| [`screenshot-new-maze.png`](screenshot-new-maze.png) | 按 `R` 后的新迷宫（种子 20261030） |

## 七、课后思考

### 7.1 四方向与八方向寻路的差异

同一张地图（种子 20261029）、同一批 32 个抽样目标，两种移动模型都是最优解，
但路径长度不同：

| 指标 | 四方向 | 八方向 |
| --- | --- | --- |
| 每步代价 | 直走 1.0 | 直走 1.0，斜走 1.4 |
| 匹配的估价函数 | 曼哈顿 `dx + dy`（admissible） | 对角距离 `max(dx,dy) + 0.4·min(dx,dy)`（admissible） |
| 32 个目标的路径总格数 | 1013 格 | **970 格（少 43 格，约 4.2%）** |
| 与 Dijkstra 最优解一致 | 32/32 | 32/32 |
| 分支因子 | 4 | 8 |
| 路径形态 | 阶梯状折线，视觉上“横平竖直” | 能沿斜线走，更自然、更短 |

游戏内实测（默认种子，收集第一个宝箱后）：四方向从 `(23,11)` 到新宝箱 `(11,5)` 得到
**19 格路径 / 18 步直走 / 代价 540**（= 18×30），正好等于曼哈顿距离 12+6；
而八方向对同一对格子的理论下界是 12 步斜走（代价 16.8 格宽 ≈ 504px），路径更短，
但需要斜向通行的空间（1 格宽的走廊里被 `cornerCheck` 挡住时仍需拆成两步）。
按 `D` 切换后路径立刻变成一格一格的阶梯，见 `screenshot-4dir.png`。

结论：八方向更符合“人走路”的直觉，路径更短；代价是每步要检查 8 个邻居、
在开阔区域扩展更多节点，而且**必须换成对角距离估价**，否则会出现 7.2 的问题。

### 7.2 启发式函数对搜索结果的影响

A\* 的最优性依赖 `h(n) ≤ 真实剩余代价`（admissible）。指导书原版是
“斜走 1.4、直走 1.0”配曼哈顿距离 `(dx+dy)`——而

```text
曼哈顿(dx+dy) − 对角距离(max+0.4·min) = 0.6·min(dx,dy) ≥ 0
```

也就是说曼哈顿**高估**了八方向下的真实剩余代价（最多高估 0.6·min），不满足可采纳性，
A\* 会过早弹出终点，得到次优路径。本实验做了对照实验（`tools/astar-test.mjs` 第 3 组）：

| 八方向 + 估价函数 | 与 Dijkstra 最优解不一致的目标 | 277 条路径总代价 |
| --- | --- | --- |
| 曼哈顿 `(dx+dy)·UNIT`（指导书原版） | **16 / 277（5.8%）** | 257898.0 px |
| 对角距离 `(max+0.4·min)·UNIT`（本实验默认） | **0 / 277** | 257538.0 px |

在 16 条次优路径上平均每条多花 22.5px（不到 1 格），总代价只差 360px（0.14%）——
**结果看起来几乎一样，但最优性已经被破坏**，这正是“估价函数必须与移动模型匹配”的实证。
另外，本实验实现的“重开 CLOSED 表”能纠正一部分被提前关掉的节点，
但无法挽回“终点提前被弹出”造成的次优，因此残留 16 条。

### 7.3 障碍物附近的搜索改进

1. **禁止贴角斜穿**：只判断“目标格不是墙”时，路径会从两堵墙的对角缝隙斜穿过去
   （几何上人不可能从两个墙角之间挤过）。加上“两个正交邻居都不是墙”的约束后，
   路径在墙角处会自然绕行一格，视觉与物理都合理。
2. **重开 CLOSED 表**：墙角附近的节点经常被多条路径竞争，若估价函数不一致，
   先入 CLOSED 的节点可能不是最优 g；允许它带着更小的 g 重回 OPEN，
   可以把结果拉回最优（6.2 中 277/277 与 Dijkstra 一致）。
3. **f 相同时优先 h 小的节点**：沿墙走时大量节点 f 相同，若随便取，
   会在墙两侧来回扩展；优先靠近目标的节点能明显减少扩展量。
4. **不可达区域预判**：封闭密室里的 4 格永远搜不到，A\* 要扩展 277 个节点才失败。
   用一次 BFS（`MazeMap.reachableFrom`）算出连通分量后，点击密室可以 O(1) 直接拒绝；
   同一个 BFS 也被用来保证“宝箱只刷在可达区域”。
5. **移动阶段的“贴墙”问题**：小人沿路径移动时若紧贴墙角，视觉上会压到墙砖；
   本实验把小人画在格子中心、身体半径取 0.3 格（左右各留 0.2 格边距），
   配合 `cornerCheck` 后不再出现“半个身子压在墙上”的情况。

## 八、遇到的问题与分析

| # | 问题现象 | 原因分析 | 解决办法 |
| --- | --- | --- | --- |
| 1 | 初版把地图画反了，点击的格子与画出来的格子对不上 | 迷宫第 0 行在数组顶部，而 UI 坐标系 y 轴向上 | 统一用 `py = boardBottom + (MAX_Y - y + 0.5)·tile`，绘制与拾取共用一套公式 |
| 2 | 指导书里的 `LabelOutline` 在 3.8.8 找不到 | Creator 3.8 已把描边合并进 `Label` | 改用 `label.enableOutline / outlineColor / outlineWidth` |
| 3 | OPEN 表用链表时“取 f 最小”每次都要遍历全部节点 | 链表查询 O(n)，且无法方便地打破 f 相同的僵局 | 改为插入时按 f 升序维护的数组（f 相同时按 h 升序），取首元素 O(1) |
| 4 | 斜走时路径从两堵墙的夹角穿过，看起来像穿墙 | 只检查目标格是否可走 | 增加 `cornerCheck`：对角线必须两个正交邻居都能走 |
| 5 | 八方向 + 曼哈顿估价时，个别目标明显绕远 | 曼哈顿高估对角代价（1.4 < 2），破坏可采纳性 | 八方向改用对角距离估价；保留曼哈顿作为对照并在报告里量化差异 |
| 6 | 迷宫封密室后有时会把主通路切断 | 砌墙破坏了连通性 | 改造前先复制地图做 BFS 试算，不连通就换下一个候选；生成后再整体校验 |
| 7 | 构建脚本报“构建失败”，但产物其实已经生成 | Creator 命令行成功时退出码是 **36**，不是 0 | 脚本接受 `$p.ExitCode ∈ {0, 36}`，并额外检查 `index.html` 是否存在 |
| 8 | 无头浏览器没有 GPU，WebGL 上下文可能创建失败（画面全黑） | 软件渲染需要显式允许 | 启动参数加 `--enable-unsafe-swiftshader`（必要时 `--use-gl=angle`） |
| 9 | CDP 脚本模拟点击无效，报 `convertToWorldSpaceAR` 为空 | 构建产物里 `cc.UITransform` 未必挂在全局 `cc` 上 | 改用 `comp.node.getWorldPosition()` 取节点世界坐标，再按设计分辨率换算成 clientX/clientY |
| 10 | 提示文字飘在棋盘中央，挡住路径 | 初始把 `Tip` 放在棋盘中心 | 移到顶部 HUD 中间（标题居左、种子居右，中间本来就留空），字号 20 |

## 九、实验总结

1. **算法层面**：完整实现了指导书的 `calculateValues` / `ifChangeParent` /
   `checkNeighboringNodes` / `aStar` 四个函数，并用 Dijkstra 做全图枚举对照，
   证明 277 个可达目标的路径全部最优；同时用对照实验说明“曼哈顿 + 1.4 斜走”
   会破坏可采纳性（16/277 次优），这是本实验最有价值的发现。
2. **工程层面**：把 OPEN 表换成有序数组、禁止贴角斜穿、允许重开 CLOSED 表，
   既保证最优性，也让搜索过程更符合直觉；地图生成、宝箱刷新、地面装饰全部走
   同一条种子，任何一次运行都能复现，为自动化测试打下基础。
3. **场景与交互层面**：`MazeScene` 完成了地图加载、程序化绘制、鼠标/触摸/键盘交互、
   路径绘制、沿路径自动移动与到达结算，对应指导书 `MazeScene::init` /
   `onTouchBegan` / `moveOnPath` / `update` 的全部职责。
4. **测试层面**：算法 24 项断言 + 端到端 19 项断言全部通过，端到端用的是真实
   鼠标与键盘事件、真实浏览器渲染，而不是“读一遍代码觉得没问题”。
5. **可改进方向**：支持 Tiled 地图导入（`toTmx` 的另一半）、多目标巡游（旅行商）、
   对角移动加入“贴墙惩罚”做平滑路径、以及把宝箱刷新改成“距离最远的可达格”。

## 十、实验要求对照

| 指导书要求 | 完成情况 |
| --- | --- |
| (1) 使用 Tiled 创建 30×20 迷宫地图并配置图层/资源 | 运行时生成等价二维数组，`toTmx()` 可导出 30×20、`mainLayer`、30px 图块的 `.tmx` |
| (2) 修改 A\* 相关函数实现路径搜索 | 四个函数一一对应实现，斜 1.4 / 直 1.0，OPEN、CLOSED、父节点完整 |
| (3) 建立 MazeScene，实现加载、精灵、触摸、路径绘制、自动移动 | `MazeScene.ts` 全部实现，另加键盘快捷键与自适应布局 |
| (4) 验证可达寻路成功与不可达提示，记录运行结果 | 277/277 可达目标成功；密室与墙体分别给出失败/禁止提示；数据见第六节 |
| (5) 撰写实验报告 | 本文件：目的、环境、需求、设计、实现、测试、问题、总结 |
| (6) 课后思考 | 第七节：四/八方向对比（970 vs 1013 格）、启发式影响（16/277 vs 0/277）、障碍物附近改进（cornerCheck、CLOSED 重开、BFS 预判） |
