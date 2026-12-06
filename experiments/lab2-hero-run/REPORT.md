# 实验二实验报告：二维游戏场景绘制 —— 英雄快跑

| 项目 | 内容 |
| --- | --- |
| 实验名称 | 二维游戏场景绘制 |
| 实验类型 | 综合型，4 学时 |
| 开发环境 | Windows 10/11、Cocos Creator 3.8.8、TypeScript、Edge（无头模式自动测试） |
| 运行平台 | Web Desktop（浏览器），设计分辨率 1280×720 |
| 资源约束 | 不使用任何外部图片、音频、`.tmx` 地图或字体文件 |
| 交付文件 | `assets/scripts/HeroRun.ts`、`assets/main.scene`、`build/web-desktop/` |

## 一、实验目的

1. 掌握二维游戏场景的组成与绘制流程；
2. 掌握用二维数组描述地图、用颜色与几何图元构造场景的方法；
3. 掌握角色动画、重力与跳跃、碰撞检测等基础游戏逻辑；
4. 掌握滚动地图与视差背景的实现，理解“玩家固定、世界后退”的摄像机模型；
5. 掌握 Cocos Creator 的节点/组件、`Graphics` 绘图 API、`Label` 文字与输入事件；
6. 完成一个界面美观、交互完整、可重复游玩的横版跑酷小游戏。

## 二、实验环境与技术选型

实验指导书以 cocos2d-x C++ 为参考。本机安装的是 **Cocos Creator 3.8.8**，
它是 cocos2d-x 之后的官方 2D/3D 引擎，采用组件化场景与 TypeScript 脚本。
因此本项目用 Creator 的 2D 渲染管线完成同样的实验目标：

- `cc.Graphics` 对应原实验中的 `DrawNode` / 绘图 API；
- `cc.Label` 对应 `TextOut` / 位图文字；
- `input` 的键盘、触摸、鼠标事件对应 `EventListenerKeyboard` / `EventListenerTouch`；
- 自定义重力与 AABB 检测对应 `PhysicsBody` 的简化实现。

所有图形均在 `update()` 中逐帧清空并重绘，没有任何贴图依赖，便于直接审查
“程序化生成”的实现。

交付形态有两种：**Web 版**（`build/web-desktop`，便于无头浏览器自动化测试）与
**Windows 原生窗口版**（`build/windows/proj/Release/lab2-hero-run.exe`，课程演示与
提交使用）。原生版由 Creator 的 native 后端（C++ 引擎 + V8）编译，运行环境如下：

| 组件 | 版本 / 位置 |
| --- | --- |
| Cocos Creator | 3.8.8（`%USERPROFILE%\Cocos\Creator\3.8.8`） |
| Visual Studio | 2022 Community 17.14.18，MSVC 14.44.35207 |
| Windows SDK | 10.0.26100.0 |
| CMake | Creator 自带 3.24.3，生成 `Visual Studio 17 2022` x64 解决方案 |
| MSBuild | `E:\vs\MSBuild\Current\Bin\MSBuild.exe` |

两种形态共用同一份 `HeroRun.ts`：原生端同样用 V8 执行脚本编译产物，并把
`cc.Graphics` 的绘制指令交给同一套渲染器，所以画面、手感、分数逻辑完全一致，
**原生版不需要浏览器，也不需要本地 HTTP 服务器**。

## 三、实验内容

实现《英雄快跑》横版跑酷：

1. 主角在画面左侧持续奔跑，地面、障碍、星币向左滚动；
2. 地形由程序内二维数组定义，包含草地、岩石、沙土与深坑；
3. 障碍由数组数据与确定性随机数生成，包括尖刺、木箱、锯片；
4. 空格/↑/W 跳跃，←→/AD 左右移动，P 暂停，R 重开；
5. 玩家撞到障碍或掉入深坑后死亡，显示本次得分与最高分；
6. 收集星币获得额外分数，最高分写入 `localStorage`；
7. 黄昏渐变天空、星星、太阳、云、两层远山构成视差背景；
8. 随距离增加速度和障碍密度，形成难度递增。

## 四、总体设计

### 4.1 场景结构

```text
main (Scene)
└─ Canvas（Canvas / UITransform / Widget / HeroRun）
   ├─ Camera
   ├─ WorldGfx   ← Graphics：天空、山、地面、障碍、星币、玩家、粒子（经 PixelCanvas 绘制）
   ├─ HudGfx     ← Graphics：顶部信息条、底部提示条、结算面板、受伤闪屏
   ├─ Score / Best / Title / State / Sub / Hint / Brand ← Label
   └─ （WorldGfx、HudGfx 与 Label 均由 HeroRun 在运行时创建）

脚本层：`HeroRun.ts`（玩法与绘制）+ `PixelArt.ts`（像素画底座：`PixelCanvas`、调色板、
字符画精灵、砖块/山体/天空等原语），后者与实验三共用同一份文件。
```

场景文件只保存 `Canvas + Camera` 与挂载的 `HeroRun`；其余节点在 `onLoad()` 中创建，
因此不存在预制体或图片引用。`main.scene` 由 `tools/make-scene.ps1` 生成并写入
`HeroRun` 组件。

### 4.2 状态机

```text
            空格/点击
  Ready ───────────────▶ Running
    ▲                      │  │
    │                      │  └── P/Esc ──▶ Paused ──P/Esc/点击──┐
    │                      │                                   │
    │                      └── 碰撞/坠落 ──▶ Dead ──R/点击/空格──┘
    │                                          │
    └──────────────── R / 点击 ────────────────┘
```

- **Ready**：显示标题、玩法说明与操作提示，画面缓慢呼吸；
- **Running**：推进世界、生成内容、更新分数，隐藏中央面板；
- **Paused**：冻结世界，显示“已暂停”；
- **Dead**：播放震屏、红色闪屏与爆散粒子，显示结算面板，可重开。

状态机使输入处理集中在一个 `tryJumpOrStart()` 与 `handlePointer()` 中，避免在
Running 状态误触开始逻辑。

## 五、关键实现

### 5.1 世界滚动与摄像机

玩家屏幕横坐标固定在 `playerX = -W * 0.27`，世界坐标由 `scroll` 决定：

```text
worldX = scroll + playerX + playerOffset
sx     = worldX - scroll
```

每帧 `scroll += speed * dt`，所有地面、障碍、星币在绘制时减去 `scroll`，视觉上
就是世界向左后退、摄像机跟随玩家向右前进。左右移动只改变 `playerOffset`
（±76px），不改变摄像机基准位置，避免镜头抖动。

### 5.2 地形二维数组

```ts
terrainMap[col] = [type, step]
// type: 0 草地 / 1 岩石 / 2 沙土 / 3 深坑
// step: 台阶高度（0 或 1），每级 38px
```

`ensureTerrain(target)` 在玩家前方按列懒生成：前 18 列为安全草地；之后按随机数
选择深坑、岩石台阶或普通地面；深坑不会紧邻另一个深坑。`groundTopAt(worldX)`
把世界坐标换算为列号并返回地面高度，深坑返回 `-1e9` 作为“无地面”标记。

渲染时把列号换算为 `sx = col * 44 - scroll`，先画深坑背景，再画实体地砖的土体、
顶部草皮、碎石和台阶侧壁，从而得到有层次的横向卷轴地形。

### 5.3 角色与 4 帧奔跑动画

角色不加载 `player1~4.png`，而是用 `PixelArt.ts` 的字符画精灵绘制：

- 精灵为 12×26 的字符画（`HERO_RUN` 4 帧 + `HERO_JUMP` 1 帧），每个字符映射到
  调色板里的一种颜色，`drawSprite()` 按纹素逐格落方块；
- 腿和手臂的摆动、躯干护甲与金色腰带、头盔、护目镜都由字符画的帧差异体现，
  不需要再算旋转角度；
- 围巾是身后三节方块，长度与摆动由 `sin(time * 9)` 决定，跑起来会拉长。

奔跑帧由 `Math.floor(runTime * 11) % HERO_RUN.length` 得到，并叠加 ±1 纹素的上下踏步
（`bob`）让脚步更“弹”；空中改用 `HERO_JUMP` 的张开姿态。脚下的尘土粒子在落地与
奔跑时定时生成，强化速度感。

### 5.4 重力、跳跃与碰撞

自定义物理参数：

```text
重力 GRAVITY = 2350 px/s²
起跳速度 JUMP_SPEED = 780 px/s
土狼时间 coyote = 0.11 s
跳跃缓冲 jumpBuffer = 0.14 s
玩家碰撞盒 26 × 54 px
```

每帧顺序为：推进世界 → 处理跳跃缓冲 → 地面吸附或空中积分 → 分数结算 →
碰撞检测 → 星币收集。玩家 AABB 与每个障碍矩形做重叠测试；碰到障碍或
`playerY` 低于画面底部一定距离（掉坑）都会调用 `die()`。

### 5.5 障碍、星币与回收

`spawnAhead()` 以 `spawnCursor` 为世界坐标游标，在玩家右侧 520px 外持续生成：

```text
间距 = 310 - 125 × min(1, distance / 900) + random(0, 110)
```

障碍随机为尖刺（38×34）、木箱（36×36）、锯片（38×40）；约 78% 的障碍附带
3 枚星币。列表回收阈值为 `worldX - 280`，必须落在玩家身后，否则会在玩家接触前
误删目标。这个阈值是本次调试中发现并修复的关键问题（见第八节）。

### 5.6 程序化背景与 HUD

- 天空：26 条横向色带在深蓝、紫、橙之间插值（每条纹素对齐，不做平滑渐变）；
- 星星：固定哈希位置，透明度按正弦闪烁；
- 太阳：`paintSquareSun()` 用四层台阶状方块叠出光晕（低透明度两层 + 亮核两层）；
- 云：8 朵方块云（`paintCloud()` 的阶梯轮廓），独立速度 + 奔跑速度分量；
- 远山：两层正弦轮廓，分别用 0.06 与 0.13 的视差系数；
- 地面：44px 地砖，带草皮、碎石、层线与台阶阴影；
- HUD：顶部信息条、底部提示条、居中结算面板全部由 `Graphics` 路径绘制，
  文字由 7 个 `Label` 渲染，使用系统字体和 `Label` 描边属性。

### 5.7 难度与计分

```text
speed  = 330 + min(330, distance × 0.16)   // 330 → 660 px/s
score  = floor(distance) + coins × 50
best   = max(best, score)，写入 localStorage
```

速度提升的同时生成间距收紧，形成“速度 + 密度”双重难度曲线。每局随机种子由
`20261020 + runCount × 7919` 派生，保证同一局内可复现、不同局之间有变化。

## 六、测试与结果

### 6.1 构建与运行

使用 `build-web.ps1` 调用 Cocos Creator 3.8.8 命令行构建，成功生成：

```text
build/web-desktop/index.html
build/web-desktop/assets/main/index.js
build/web-desktop/src/settings.json
```

构建产物由本地 `python -m http.server 8765` 提供 HTTP 服务，用无头 Edge
（`--remote-debugging-port=9222`）打开，并通过 CDP 脚本验证真实运行时状态，
而不是只看构建日志。

Windows 原生版用 `build-windows.ps1` 构建，分两步：

1. `CocosCreator.exe --project ... --build "platform=windows;debug=false;..."`：
   导出 `build/windows/data`（V8 可执行的脚本与资源），并生成 CMake 工程
   `build/windows/proj/lab2-hero-run.sln`（Generator：Visual Studio 17 2022 / x64）；
2. `MSBuild.exe lab2-hero-run.sln /p:Configuration=Release /p:Platform=x64 /m`：
   编译 `cocos_engine` 与项目，产物落在 `build/windows/proj/Release/`。

首次编译引擎约 7 分半（约 590 个编译单元，`cocos_engine.lib` 115 MB），增量编译只重编
改动过的文件，几秒完成。脚本用 `vswhere` 自动定位 MSBuild，支持 `-SkipCreator`
只重编 C++、`-Configuration Debug` 产出带 V8 调试端口的调试版。

### 6.2 自动化测试结果

| 检查项 | 期望 | 实测 |
| --- | --- | --- |
| 页面标题 | Cocos Creator 页面 | `Cocos Creator \| lab2-hero-run` |
| 运行时异常 | 无 | `window.__lab2Errors = []` |
| 场景 | `main` | `main` |
| Canvas 组件 | Canvas + HeroRun | `UITransform / Canvas / Widget / HeroRun` |
| HUD 文本 | 7 个 Label 均有内容 | 分数、最高分、标题、状态、说明、提示、品牌全部正确 |
| 真实空格按键 | Ready(0) → Running(1) | `state=1` |
| 跳跃与计分 | 分数/距离增长 | 97 分 / 97m，HUD 同步为 `分数 00097 距离 97m 星币 0` |
| 撞障碍 | Dead(3) | `state=3`，得分 126，最高 126 |
| 死亡结算 | 本次得分 = 最高分 | 126 / 126，一致 |
| 重开 | Running(1)，分数归零 | `state=1, score=0, best=126` |
| 星币收集 | 计数增加 | 8 秒自动跳跃测试最高收集 7 枚 |

运行截图：

- `screenshot.png` / `screenshot-run.png`：奔跑、深坑、尖刺、锯片、星币与 HUD；
- `screenshot-title.png`：开始界面；
- `screenshot-gameover.png`：碰撞后的结算面板。

### 6.3 复现测试

1. 在 `build/web-desktop` 目录启动静态服务器；
2. 用带 `--remote-debugging-port=9222` 的 Edge 打开页面；
3. 运行 `node tools/cdp-check.js`；
4. 终端应打印 `state after real Space key: 1 (键盘输入正常)`、
   `death check: {"state":3,...}`、`runtime errors: []`，并刷新三张截图。

### 6.4 Windows 原生窗口版验证

`tools/capture-windows.ps1` 用同一套流程验证原生版：启动 exe → 等窗口 → 注入一次
空格（`PostMessage WM_KEYDOWN/WM_KEYUP`，绕开前台焦点限制）→ 等待指定时间 → 截图。

| 检查项 | 期望 | 实测 |
| --- | --- | --- |
| 构建产物 | exe + 同目录 `Resources\` | `lab2-hero-run.exe` 9,082,880 B，`Resources\` 4.5 MB |
| 窗口尺寸 | 1280×720 | 客户区 1280×720，标题 `英雄快跑 —— 实验二` |
| 启动流程 | 启动画面 → 开始界面 | 约 4 s 后进入 Ready，HUD 显示 `分数 00000` 与上一局最高分 |
| 空格开始 | Ready → Running | 2.6 s 后分数 91、距离 91m（`screenshot-windows.png`） |
| 障碍与地形 | 尖刺/锯片/深坑/星币正常 | 截图可见三类障碍、深坑剖面与三组星币 |
| 碰撞死亡 | Dead + 结算面板 | 126m 处死亡，本次 176 / 当时的最高 176（126 + 1 星币 ×50） |
| 最高分持久化 | 重启后仍在 | 新进程启动即显示上一局最高分（`screenshot-windows-title.png` 右上角 `最高 00558`） |
| 窗口缩放 | 画面跟随重排 | 改到 1024×600 后 HUD/地面/星币重新布局，无拉伸模糊 |
| 防火墙提示 | 不出现 | Release 版 `USE_V8_DEBUGGER=0`，进程不监听调试端口 |

## 七、实验要求对照

| 实验要求 | 本实现 |
| --- | --- |
| 绘制二维游戏地图场景 | 横向卷轴地形 + 天空/远山/地面/障碍/角色/HUD |
| 二维数组定义地砖 | `terrainMap[col] = [type, step]` |
| 调色板/颜色查找 | `PixelArt` 的调色板常量（`SKY` / `DIRT` / `GRASS` / `SAND` / `STONE`…）、地形颜色分支与 `dim()` |
| 基本图形绘制 | `PixelCanvas` 的方块矩形（同色合并后一次 `fill`）：砖块、台阶、精灵、八角光晕 |
| 文字处理 | 7 个 `Label`，字号/颜色/对齐/描边 |
| 角色与 4 帧动画 | 完全程序化的像素英雄（`HERO_RUN` 4 帧字符画），配 ±1 纹素踏步 |
| 物理与跳跃 | 自定义重力、起跳速度、土狼时间、跳跃缓冲 |
| 碰撞检测 | 玩家 AABB 与障碍矩形、深坑坠落 |
| 键盘/触摸交互 | 空格/↑/W、←→/AD、P、R、鼠标与触摸 |
| 滚动与摄像机 | `scroll` 递增，玩家固定在左侧 27% |
| 视差背景 | 两层远山 + 独立云层 + 固定星空 |
| 计分与状态机 | Ready/Running/Paused/Dead，距离 + 星币计分 |
| 重新开始 | R / 空格 / 点击，保留最高分 |
| 难度递增 | 速度 330→660，间距 310→185 |
| 界面美观 | 黄昏配色、描边文字、像素粒子、震屏、闪屏、像素方块面板 |

**关于 Tiled 地图**：指导书提到用砖块编辑器制作地图，但本次定制要求明确
“所有资源程序化生成，不依赖 tmx 地图文件”。因此用“二维数组 + 确定性随机 +
运行时绘制”替代 Tiled 产物，两者在地形数据和渲染结果上等价，并且更符合
“全程序化”的约束。

## 八、问题与解决

### 8.1 `LabelOutline` 在 Creator 3.8.8 中不存在

最初的实现引用了 `LabelOutline` 组件，但 3.8.8 已将其合并进 `Label`，构建会失败。
改为：

```ts
label.enableOutline = true;
label.outlineColor = new Color(12, 16, 30, 210);
label.outlineWidth = 2;
```

### 8.2 障碍/星币在碰到玩家前被回收（关键逻辑缺陷）

最初的回收条件是 `o.x > scroll - 260`，而玩家世界坐标是
`scroll - W * 0.27 ≈ scroll - 345`。也就是说，目标在距离玩家还有约 85px 时
就被删除，导致障碍永远撞不到、星币永远吃不到。自动测试中角色连续奔跑 560m
仍未死亡，暴露了该问题。

修复为按玩家世界坐标回收：

```ts
const keepFrom = worldX - 280;
this.obstacles = this.obstacles.filter(o => o.x > keepFrom);
this.coinList = this.coinList.filter(c => c.x > keepFrom && !c.taken);
```

修复后同一自动测试在约 126m 正常撞上尖刺并进入 Dead 状态。

### 8.3 结算分数与最高分相差 1

`die()` 在 `score` 更新之前被调用，保存的最高分比结算显示少 1。把分数结算移到
碰撞检测之前，保证死亡帧的分数已经写入 `score`：

```ts
this.score = Math.floor(this.distance) + this.coins * 50;
this.checkCollisions(worldX);
```

修复后测试结果为 126/126。

### 8.4 自动化测试读到旧构建

浏览器对 `assets/main/index.js` 使用了缓存，`Page.reload({ignoreCache:true})`
仍可能执行旧模块，导致修复后的逻辑没有生效。测试脚本改为：

- `Network.setCacheDisabled(true)`；
- `Page.navigate` 带时间戳查询参数；
- 重新加载后通过 `stepGame.toString()`/行为结果确认加载的是新构建。

### 8.5 Creator 命令行与键盘焦点

- VS Code 终端会注入 `ELECTRON_RUN_AS_NODE=1`，导致 Creator 报
  `bad option: --project`；构建脚本已清除该变量并用 `Start-Process` 等待 GUI 进程。
- 无头浏览器发送 CDP 键盘事件前必须先 `document.getElementById('GameCanvas').focus()`，
  否则 `keydown` 不会命中 Cocos 注册在 Canvas 上的监听器。

### 8.6 Creator 原生导出成功也返回非 0 退出码

`CocosCreator.exe --build "platform=windows;..."` 在**成功导出**时退出码是 `36`
（Electron 侧遗留），按“非 0 即失败”判断会误报。改为以本次是否产生新的
`temp/builder/log/windows*.log` 判定成败，退出码只打印提示：

```powershell
$builderLogs = Get-ChildItem (Join-Path $project 'temp\builder\log') -Filter 'windows*.log'
$exported = ($builderLogs | Measure-Object LastWriteTime -Maximum).Maximum -ge $startedAt
```

顺带发现：资源没有变化时 Creator 不会重写 `data\src\settings.json`，所以不能用
该文件的时间戳判断导出是否完成。

### 8.7 后台构建进程被连带杀掉

用工具会话直接 `Start-Process` 拉起 Creator 时，会话结束后整棵进程树被回收，
构建停在“引擎打包完成、还没生成 CMake 工程”的状态（`build/windows` 只剩 `data\`）。
改用 WMI（`Win32_Process.Create`）创建脱离作业对象的进程后，构建再久也不受影响。
这也解释了为什么早期几次“构建完成”的检查只看目录存在就会误判。

### 8.8 Release 才适合演示：Debug 会弹防火墙

Debug 配置带 `CC_DEBUG=1`、`USE_V8_DEBUGGER=1`，启动即监听 6086 调试端口，Windows
首次运行会弹“是否允许应用通过防火墙”，且窗口被系统对话框挡住。引擎 CMake 里
`USE_V8_DEBUGGER` 只在 `$<CONFIG:Debug>` 或强制开启时生效，因此 **Release 构建直接
`USE_V8_DEBUGGER=0`**：不监听任何端口、没有防火墙弹窗，还少一层 `CC_DEBUG` 日志开销。
所以 `build-windows.ps1` 默认 `-Configuration Release`。

### 8.9 150% 缩放下窗口发虚（DPI 感知）

显示器为 2560×1440 @150%。进程未声明 DPI 感知时，Windows 把窗口按 1.5 倍放大：
GL 后备缓冲仍是 800×600（引擎模板默认窗口尺寸），实际显示成 1200×900，画面整体被
系统插值，右侧还会露出白边。两处修改解决：

- `native/engine/win64/main.cpp`：在 SDL 创建窗口之前
  `SDL_SetHint(SDL_HINT_WINDOWS_DPI_AWARENESS, "permonitorv2")`；
- `native/engine/common/Classes/Game.cpp`：把 `_windowInfo.width/height` 设为
  `1280/720`（与设计分辨率一致），标题改为 `英雄快跑 —— 实验二`。

修改后客户区正好 1280×720，画面与后备缓冲 1:1，文字边缘锐利。

### 8.10 自动截图抓不到 OpenGL 画面

`PrintWindow(PW_RENDERFULLCONTENT)` 对 SDL/OpenGL 交换链窗口只能拿到首帧或全黑，
一度让人误以为游戏卡在启动画面。截图脚本改为优先 `CopyFromScreen`（先把窗口置前），
全黑时才退回 `PrintWindow`；同时把等待时长改成“从进程启动到截图”的总时长，
否则窗口一出现就截图，正好拍到 Cocos 启动画面。另外 `WScript.Shell.SendKeys` 对 SDL
窗口不可靠（前台焦点抢不到就整个丢事件），最终改成向窗口 `PostMessage`
`WM_KEYDOWN/WM_KEYUP`（带扫描码），无需抢焦点即可稳定注入空格。

## 九、结论与改进方向

本实验完成了一个可运行、可重复游玩的横版跑酷游戏，覆盖了二维场景绘制、
二维数组地图、角色动画、物理跳跃、碰撞、滚动摄像机、视差背景、计分与状态机等
全部核心要求。所有画面均由代码生成，工程不依赖任何外部美术或地图资源。

在 Web 版之外，实验二还交付了 **Windows 原生窗口版**：用 Creator 的 native 后端把同一份
`HeroRun.ts` 编译成 `lab2-hero-run.exe`，双击即玩，不需要浏览器、也不起本地服务器；
Web 构建保留下来用于无头浏览器自动化回归。两者共用脚本与渲染指令，画面与计分完全一致。

后续可改进：

1. 用 Web Audio 合成程序化音效与背景音乐，保持“零外部资源”；
2. 增加二段跳、冲刺、可破坏障碍与更多敌人类型；
3. 用对象池复用障碍/星币，进一步降低 GC 压力；
4. 增加移动端虚拟按键与横屏适配；
5. 对原生版做长时间帧率/内存采样，并尝试开启引擎的多线程任务系统。

