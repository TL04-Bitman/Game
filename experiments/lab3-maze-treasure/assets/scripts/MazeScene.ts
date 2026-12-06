import {
    _decorator, Component, Node, Graphics, Label, UITransform, Color, Layers,
    Vec3, input, Input, EventKeyboard, KeyCode, EventTouch, EventMouse, profiler,
} from 'cc';
import { MazeMap, MAP_WIDTH, MAP_HEIGHT, UNIT, Lcg } from './MazeMap';
import type { Cell } from './MazeMap';
import { AStar } from './AStar';
import type { SearchStats } from './AStar';
import {
    PixelCanvas, hash, drawSprite, drawSpriteCentered, spriteSize,
    paintSky, paintStoneBlocks, paintWallBlock, paintFloorCell,
    CHEST_SPRITE, MAZE_HERO_WALK, GOLD, GOLD_LIGHT, GOLD_DEEP,
} from './PixelArt';

const { ccclass } = _decorator;

/** 默认种子：同一个数字生成的迷宫完全一样，方便写报告和复现 bug */
const DEFAULT_SEED = 20261029;
/** 小人移动速度（格/秒） */
const STEP_SPEED = 9;
/** 顶部 HUD 高度 / 底部提示条高度 */
const HUD_TOP = 74;
const HUD_BOTTOM = 52;
/** 结算特效粒子 */
const PARTICLE_COUNT = 22;

/** 夜色地宫的 8 档背景色（越靠下越亮，像远处火把的辉光） */
const CAVE_SKY: readonly number[] = [
    0x0A0E1C, 0x0D1324, 0x10182C, 0x141D35, 0x18233E, 0x1C2A48, 0x213152, 0x26395C,
];
/** 棋盘石框的砖块种子：每次重画都一样，砖缝不会乱跳 */
const FRAME_SEED = 0x51F3;

const MoveState = { Idle: 0, Moving: 1 } as const;
type MoveStateValue = typeof MoveState[keyof typeof MoveState];

interface Particle {
    x: number;
    y: number;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    size: number;
    /** 0xRRGGBB；粒子是纯色方块，不需要 Color 对象 */
    color: number;
}

/**
 * 实验三：迷宫寻宝。
 *
 * 场景里只有 Canvas + Camera，迷宫、小人、宝箱、寻路过程与 HUD 全部用
 * `cc.Graphics` 程序化绘制，不依赖任何图片资源；地图数据由 `MazeMap` 生成
 * （等价于指导书里用 Tiled 画的 `superMaze.tmx`），寻路由 `AStar` 完成。
 *
 * 画面风格与实验一 / 实验二统一：所有形状经由 `PixelArt` 的 `PixelCanvas`
 * 画成整块色块（没有 roundRect / ellipse / 渐变 / 抗锯齿），坐标吸附在
 * `unit` 纹素网格上。
 *
 * 操作：
 *   鼠标左键点击格子  → A* 从当前格子寻路到目标并走过去（点墙会显示禁止标记）
 *   空格              → 直接寻路到宝箱
 *   R                 → 换一张迷宫（种子 +1）
 *   V                 → 显示/隐藏搜索过程（CLOSED / OPEN 表）
 *   D                 → 四方向 / 八方向切换
 */
@ccclass('MazeScene')
export class MazeScene extends Component {
    // ---- 画布与棋盘布局 ----
    private W = 960;
    private H = 640;
    private tile = 26;
    /** 纹素边长（像素）：所有绘制都吸附到这个网格 */
    private unit = 2;
    private boardLeft = 0;
    private boardBottom = 0;
    private boardW = 0;
    private boardH = 0;

    // ---- 绘制节点 ----
    private bgGfx!: Graphics;
    private boardGfx!: Graphics;
    private overlayGfx!: Graphics;
    private actorGfx!: Graphics;

    // ---- 像素画布（同色矩形合批，一次 fill 画一批） ----
    private pcBg!: PixelCanvas;
    private pcBoard!: PixelCanvas;
    private pcOverlay!: PixelCanvas;
    private pcActor!: PixelCanvas;

    private titleLabel!: Label;
    private seedLabel!: Label;
    private infoLabel!: Label;
    private hintLabel!: Label;
    private tipLabel!: Label;

    // ---- 逻辑数据 ----
    private maze = new MazeMap(DEFAULT_SEED);
    private astar = new AStar(UNIT, true, true);
    private seed = DEFAULT_SEED;

    private origin: Cell = { x: 0, y: 0 };
    private treasure: Cell = { x: 1, y: 1 };
    private path: Cell[] = [];
    private closed: Cell[] = [];
    private frontier: Cell[] = [];
    private stats: SearchStats = { expanded: 0, maxOpen: 0, cost: 0, pathLength: 0, elapsedMs: 0 };

    private state: MoveStateValue = MoveState.Idle;
    private waypoint = 0;
    private player = { x: 0, y: 0 };
    private walkPhase = 0;

    private time = 0;
    private collected = 0;
    private steps = 0;
    private diagonal = true;
    private showVisited = true;
    private visitedAlpha = 0;

    private particles: Particle[] = [];
    private hover: Cell | null = null;
    private forbid: Cell | null = null;
    private forbidTimer = 0;
    private tipTimer = 0;

    // =====================================================================
    // 生命周期
    // =====================================================================
    onLoad() {
        profiler.hideStats();
        this.readViewSize();
        this.createNodes();
        this.layout();
        this.resetGame(this.seed);
        this.bindInput();
    }

    start() {
        this.drawStatic();
        this.drawBoard();
        this.drawOverlay();
        this.drawActors();
        this.updateHud();
    }

    update(dt: number) {
        dt = Math.min(dt, 0.05);
        this.time += dt;

        if (this.readViewSize()) {
            this.layout();
            this.drawStatic();
            this.drawBoard();
        }

        if (this.state === MoveState.Moving) this.stepMove(dt);
        if (this.forbidTimer > 0) this.forbidTimer = Math.max(0, this.forbidTimer - dt);
        if (this.tipTimer > 0) {
            this.tipTimer -= dt;
            if (this.tipTimer <= 0) this.tipLabel.string = '';
        }
        if (this.visitedAlpha > 0) this.visitedAlpha = Math.max(0, this.visitedAlpha - dt * 0.10);

        this.updateParticles(dt);
        this.drawOverlay();
        this.drawActors();
    }

    onDestroy() {
        input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.off(Input.EventType.MOUSE_UP, this.onMouseUp, this);
        input.off(Input.EventType.MOUSE_MOVE, this.onMouseMove, this);
    }

    // =====================================================================
    // 节点创建与布局
    // =====================================================================
    private createNodes() {
        // 创建顺序 = 绘制顺序（后创建的盖在上面）
        this.bgGfx = this.makeGraphics('BgGfx');
        this.boardGfx = this.makeGraphics('BoardGfx');
        this.overlayGfx = this.makeGraphics('OverlayGfx');
        this.actorGfx = this.makeGraphics('ActorGfx');

        this.titleLabel = this.makeLabel('Title', 22, new Color(255, 232, 170, 255), 0);
        this.seedLabel = this.makeLabel('Seed', 15, new Color(150, 200, 240, 220), 1);
        this.infoLabel = this.makeLabel('Info', 15, new Color(206, 224, 238, 235), 0);
        this.hintLabel = this.makeLabel('Hint', 15, new Color(200, 216, 232, 220), 0.5);
        this.tipLabel = this.makeLabel('Tip', 20, new Color(255, 226, 140, 255), 0.5);
        this.tipLabel.string = '';
    }

    private makeGraphics(name: string): Graphics {
        const node = new Node(name);
        node.layer = Layers.Enum.UI_2D;
        this.node.addChild(node);
        const ut = node.addComponent(UITransform);
        ut.setContentSize(this.W, this.H);
        ut.setAnchorPoint(0.5, 0.5);
        return node.addComponent(Graphics);
    }

    private makeLabel(name: string, size: number, color: Color, anchorX: number): Label {
        const node = new Node(name);
        node.layer = Layers.Enum.UI_2D;
        this.node.addChild(node);

        const ut = node.addComponent(UITransform);
        ut.setContentSize(720, Math.ceil(size * 1.6));
        ut.setAnchorPoint(anchorX, 0.5);

        const label = node.addComponent(Label);
        label.string = '';
        label.fontSize = size;
        label.lineHeight = Math.ceil(size * 1.25);
        label.color = color;
        label.useSystemFont = true;
        label.fontFamily = 'Microsoft YaHei, PingFang SC, sans-serif';
        label.horizontalAlign = anchorX === 0
            ? Label.HorizontalAlign.LEFT
            : (anchorX === 1 ? Label.HorizontalAlign.RIGHT : Label.HorizontalAlign.CENTER);
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.enableOutline = true;
        label.outlineColor = new Color(10, 14, 26, 220);
        label.outlineWidth = 2;
        return label;
    }

    /** 读取 Canvas 尺寸，返回是否发生变化 */
    private readViewSize(): boolean {
        const ui = this.getComponent(UITransform);
        const w = ui && ui.contentSize.width > 0 ? Math.max(640, ui.contentSize.width) : 960;
        const h = ui && ui.contentSize.height > 0 ? Math.max(480, ui.contentSize.height) : 640;
        if (Math.abs(w - this.W) < 0.5 && Math.abs(h - this.H) < 0.5) return false;
        this.W = w;
        this.H = h;
        return true;
    }

    /** 按画布尺寸计算棋盘大小、格子边长，并摆放所有节点 */
    private layout() {
        const availW = this.W - 56;
        const availH = this.H - HUD_TOP - HUD_BOTTOM - 10;
        const raw = Math.min(availW / MAP_WIDTH, availH / MAP_HEIGHT);
        // 纹素边长：一格约 13 个纹素，和实验二的 2×2 方块观感一致
        this.unit = Math.max(2, Math.round(raw / 13 / 2) * 2);
        // 格子边长取 纹素 × 偶数，格心与格线才都落在纹素网格上
        const step = this.unit * 2;
        this.tile = Math.max(step * 2, Math.floor(raw / step) * step);
        this.boardW = this.tile * MAP_WIDTH;
        this.boardH = this.tile * MAP_HEIGHT;
        this.boardLeft = -this.boardW / 2;

        // 棋盘在"顶部 HUD 之下、底部提示之上"的区域里垂直居中
        const bandTop = this.H / 2 - HUD_TOP;
        const bandBottom = -this.H / 2 + HUD_BOTTOM;
        this.boardBottom = (bandTop + bandBottom) / 2 - this.boardH / 2;

        // 整块棋盘吸附到纹素网格，避免半像素造成的糊边
        this.boardLeft = Math.round(this.boardLeft / this.unit) * this.unit;
        this.boardBottom = Math.round(this.boardBottom / this.unit) * this.unit;

        const left = -this.W / 2;
        const right = this.W / 2;
        const top = this.H / 2;
        const bottom = -this.H / 2;

        this.titleLabel.node.setPosition(left + 28, top - 25);
        this.seedLabel.node.setPosition(right - 28, top - 25);
        this.infoLabel.node.setPosition(left + 28, top - 52);
        this.hintLabel.node.setPosition(0, bottom + 24);
        // 提示文字放在顶部 HUD 中间，避免遮挡棋盘（标题居左、种子居右，中间留空）
        this.tipLabel.node.setPosition(0, top - 30);

        const gfxList = [this.bgGfx, this.boardGfx, this.overlayGfx, this.actorGfx];
        for (let i = 0; i < gfxList.length; i++) {
            const ut = gfxList[i].node.getComponent(UITransform);
            if (ut) ut.setContentSize(this.W, this.H);
        }

        // 像素画布跟着纹素边长重建（画布本身只是合批容器，重建开销可以忽略）
        this.pcBg = new PixelCanvas(this.bgGfx, this.unit);
        this.pcBoard = new PixelCanvas(this.boardGfx, this.unit);
        this.pcOverlay = new PixelCanvas(this.overlayGfx, this.unit);
        this.pcActor = new PixelCanvas(this.actorGfx, this.unit);

        // 尺寸变化时放弃进行中的移动，把人放回起点格
        this.state = MoveState.Idle;
        this.path = [];
        this.waypoint = 0;
        this.player = this.cellCenter(this.origin);
        this.updateHud();
    }

    /** 格子中心 → 节点局部坐标（y 轴向上，迷宫第 0 行在最上面） */
    private cellCenter(cell: Cell): { x: number; y: number } {
        return {
            x: this.boardLeft + (cell.x + 0.5) * this.tile,
            y: this.boardBottom + (MAP_HEIGHT - cell.y - 0.5) * this.tile,
        };
    }

    /** 节点局部坐标 → 格子坐标（点在棋盘外返回 null） */
    private cellAt(px: number, py: number): Cell | null {
        const fx = (px - this.boardLeft) / this.tile;
        const fy = (this.boardBottom + this.boardH - py) / this.tile;
        if (fx < 0 || fy < 0) return null;
        const x = Math.floor(fx);
        const y = Math.floor(fy);
        if (!this.maze.inBounds(x, y)) return null;
        // 额外排除棋盘右侧/上侧的浮点误差
        if (x >= MAP_WIDTH || y >= MAP_HEIGHT) return null;
        return { x, y };
    }

    // =====================================================================
    // 输入
    // =====================================================================
    private bindInput() {
        input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.on(Input.EventType.MOUSE_UP, this.onMouseUp, this);
        input.on(Input.EventType.MOUSE_MOVE, this.onMouseMove, this);
    }

    private onKeyDown(event: EventKeyboard) {
        switch (event.keyCode) {
            case KeyCode.SPACE:
            case KeyCode.ENTER:
                this.walkTo(this.treasure);
                break;
            case KeyCode.KEY_R:
                this.resetGame(this.seed + 1);
                this.drawBoard();
                this.showTip(`新迷宫 #${this.seed}`, 1.4);
                break;
            case KeyCode.KEY_V:
                this.showVisited = !this.showVisited;
                this.showTip(this.showVisited ? '显示 A* 搜索过程' : '隐藏 A* 搜索过程', 1.2);
                break;
            case KeyCode.KEY_D:
                this.diagonal = !this.diagonal;
                this.astar = new AStar(UNIT, this.diagonal, true);
                this.astar.initMap(this.maze);
                this.closed = [];
                this.frontier = [];
                this.stats = { expanded: 0, maxOpen: 0, cost: 0, pathLength: 0, elapsedMs: 0 };
                this.visitedAlpha = 0;
                this.updateHud();
                this.showTip(this.diagonal ? '八方向移动（可斜走）' : '四方向移动（只能直走）', 1.4);
                break;
            default:
                break;
        }
    }

    private onTouchEnd(event: EventTouch) {
        const p = event.getUILocation();
        this.pickAt(p.x, p.y);
    }

    private onMouseUp(event: EventMouse) {
        if (event.getButton() !== EventMouse.BUTTON_LEFT) return;
        const p = event.getUILocation();
        this.pickAt(p.x, p.y);
    }

    private onMouseMove(event: EventMouse) {
        const p = event.getUILocation();
        this.hover = this.screenToCell(p.x, p.y);
    }

    /** 屏幕（UI）坐标 → 棋盘格子 */
    private screenToCell(uiX: number, uiY: number): Cell | null {
        const ui = this.getComponent(UITransform);
        if (!ui) return null;
        const local = ui.convertToNodeSpaceAR(new Vec3(uiX, uiY, 0));
        return this.cellAt(local.x, local.y);
    }

    /** 点击棋盘的统一处理：墙 → 禁止标记；空地 → A* 寻路 */
    private pickAt(uiX: number, uiY: number) {
        const cell = this.screenToCell(uiX, uiY);
        if (!cell) return;
        if (this.state === MoveState.Moving) {
            this.showTip('小人还在路上…', 0.8);
            return;
        }
        if (this.maze.isWall(cell.x, cell.y)) {
            this.forbid = cell;
            this.forbidTimer = 0.8;
            this.showTip('这里是墙，禁止通行', 1.2, true);
            return;
        }
        this.walkTo(cell);
    }

    /**
     * 用 A* 求一条从当前站位到目标的路径并开始移动。
     * 失败（目标被墙封死）时只显示提示，不做移动。
     */
    private walkTo(target: Cell) {
        if (this.maze.isWall(target.x, target.y)) return;
        if (target.x === this.origin.x && target.y === this.origin.y) return;
        if (this.state === MoveState.Moving) return;

        const result = this.astar.search(this.maze, this.origin, target);
        this.closed = result.closed;
        this.frontier = result.open;
        this.stats = result.stats;
        this.visitedAlpha = 1;

        if (!result.success) {
            this.path = [];
            this.showTip('A* 寻路失败：目标被墙完全封死', 2.4, true);
            this.updateHud();
            return;
        }
        this.path = result.path;
        this.waypoint = 1;
        this.state = MoveState.Moving;
        this.updateHud();
    }

    // =====================================================================
    // 游戏逻辑
    // =====================================================================
    /** 用指定种子重新开局 */
    private resetGame(seed: number) {
        this.seed = seed >>> 0;
        this.maze.generate(this.seed);
        this.astar = new AStar(UNIT, this.diagonal, true);
        this.astar.initMap(this.maze);

        this.origin = { x: 0, y: 0 };
        this.player = this.cellCenter(this.origin);
        this.path = [];
        this.closed = [];
        this.frontier = [];
        this.stats = { expanded: 0, maxOpen: 0, cost: 0, pathLength: 0, elapsedMs: 0 };
        this.collected = 0;
        this.steps = 0;
        this.state = MoveState.Idle;
        this.waypoint = 0;
        this.particles = [];
        this.forbid = null;
        this.forbidTimer = 0;
        this.visitedAlpha = 0;

        this.spawnTreasure();
        this.updateHud();
    }

    /**
     * 在"从当前站位可达、且离得足够远"的格子里挑一格放宝箱。
     * 用种子 + 已收集数量派生随机数，保证同一个种子的宝箱位置固定。
     */
    private spawnTreasure() {
        const reach = this.maze.reachableFrom(this.origin.x, this.origin.y);
        const candidates: Cell[] = [];
        for (let x = 0; x < MAP_WIDTH; x++) {
            for (let y = 0; y < MAP_HEIGHT; y++) {
                if (!reach[x][y]) continue;
                if (x === this.origin.x && y === this.origin.y) continue;
                if (Math.abs(x - this.origin.x) + Math.abs(y - this.origin.y) < 10) continue;
                candidates.push({ x, y });
            }
        }
        if (candidates.length === 0) {
            this.treasure = { x: this.origin.x, y: this.origin.y };
            return;
        }
        const rnd = new Lcg(this.seed ^ ((this.collected + 1) * 7919));
        this.treasure = candidates[rnd.nextInt(candidates.length)];
    }

    /** 沿 A* 路径匀速移动；一帧内可能走完多格，用预算循环处理 */
    private stepMove(dt: number) {
        let budget = this.tile * STEP_SPEED * dt;
        while (budget > 0 && this.waypoint < this.path.length) {
            const target = this.cellCenter(this.path[this.waypoint]);
            const dx = target.x - this.player.x;
            const dy = target.y - this.player.y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist <= budget) {
                this.player.x = target.x;
                this.player.y = target.y;
                budget -= dist;
                this.waypoint++;
                this.walkPhase += 1.1;
            } else {
                this.player.x += (dx / dist) * budget;
                this.player.y += (dy / dist) * budget;
                this.walkPhase += (budget / Math.max(1, this.tile)) * 3.2;
                budget = 0;
            }
        }
        if (this.waypoint >= this.path.length) this.onArrive();
    }

    /** 到达路径终点：更新站位、步数，踩到宝箱就结算 */
    private onArrive() {
        const last = this.path.length > 0 ? this.path[this.path.length - 1] : this.origin;
        this.steps += Math.max(0, this.path.length - 1);
        this.origin = { x: last.x, y: last.y };
        this.state = MoveState.Idle;
        this.path = [];
        this.waypoint = 0;
        this.player = this.cellCenter(this.origin);

        if (last.x === this.treasure.x && last.y === this.treasure.y) {
            this.collected++;
            this.burst(this.player.x, this.player.y, GOLD_LIGHT);
            this.showTip(`找到宝箱 +1（累计 ${this.collected} 个）`, 1.6);
            this.spawnTreasure();
            this.closed = [];
            this.frontier = [];
        }
        this.updateHud();
    }

    private showTip(text: string, seconds = 1.6, bad = false) {
        this.tipLabel.string = text;
        this.tipLabel.color = bad ? new Color(255, 148, 138, 255) : new Color(255, 226, 140, 255);
        this.tipTimer = seconds;
    }

    private updateHud() {
        const s = this.stats;
        this.titleLabel.string = '实验三 · 迷宫寻宝（A* 寻路）';
        this.seedLabel.string = `种子 ${this.seed}　${this.diagonal ? '八方向' : '四方向'}`;
        this.infoLabel.string = `宝箱 ${this.collected}　步数 ${this.steps}　｜　A* 扩展 ${s.expanded} 节点 · 路径 ${s.pathLength} 格 · ${s.elapsedMs.toFixed(2)} ms`;
        this.hintLabel.string = '左键点击格子寻路　空格：直接去宝箱　R：换迷宫　V：搜索过程　D：四/八方向';
    }

    // =====================================================================
    // 粒子特效
    // =====================================================================
    private burst(x: number, y: number, color: number) {
        for (let i = 0; i < PARTICLE_COUNT; i++) {
            const angle = (Math.PI * 2 * i) / PARTICLE_COUNT + this.time;
            const speed = this.tile * (1.6 + (i % 5) * 0.35);
            this.particles.push({
                x,
                y,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed + this.tile * 0.8,
                life: 0.75,
                maxLife: 0.75,
                size: Math.max(2, this.tile * 0.16),
                color,
            });
        }
    }

    private updateParticles(dt: number) {
        if (this.particles.length === 0) return;
        const gravity = -this.tile * 3.2;
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            p.life -= dt;
            if (p.life <= 0) {
                this.particles.splice(i, 1);
                continue;
            }
            p.vy += gravity * dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
        }
    }

    // =====================================================================
    // 绘制：背景与迷宫
    // =====================================================================
    private drawStatic() {
        const pc = this.pcBg;
        this.bgGfx.clear();
        const left = -this.W / 2;
        const bottom = -this.H / 2;
        const top = this.H / 2;
        const u = pc.unit;

        // 地宫背景：8 档夜色 + 交界处的棋盘抖动，全是大色块
        paintSky(pc, left, bottom, this.W, this.H, CAVE_SKY);
        pc.layer();

        // 顶部 / 底部 HUD 底条：暗底 + 一条亮边 + 一条投影，做出石台的厚度
        pc.rect(left, top - HUD_TOP, this.W, HUD_TOP, 0x05080F, 205);
        pc.rect(left, top - HUD_TOP, this.W, u, 0x2A3A58, 225);
        pc.rect(left, top - HUD_TOP - u, this.W, u, 0x000000, 110);
        pc.rect(left, bottom, this.W, HUD_BOTTOM, 0x05080F, 200);
        pc.rect(left, bottom + HUD_BOTTOM - u, this.W, u, 0x2A3A58, 225);
        pc.rect(left, bottom + HUD_BOTTOM, this.W, u, 0x000000, 100);
        pc.flush();
    }

    private drawBoard() {
        const pc = this.pcBoard;
        this.boardGfx.clear();
        const t = this.tile;
        if (t <= 0) return;

        const u = pc.unit;
        const l = this.boardLeft;
        const b = this.boardBottom;
        const w = this.boardW;
        const h = this.boardH;
        const band = u * 2;

        // 投影：两级方块台阶，向下错开，代替 roundRect 的柔和阴影
        pc.rect(l - band - u, b - band * 2, w + band * 2 + u, band, 0x000000, 55);
        pc.rect(l - band + u, b - band - u, w + band * 2, u, 0x000000, 70);

        // 石框：一圈石砖 + 四面明暗，看起来像地宫入口的石台边
        const fl = l - band;
        const fb = b - band;
        const fw = w + band * 2;
        const fh = h + band * 2;
        pc.rect(fl, fb, fw, fh, 0x3C3C3C);
        paintStoneBlocks(pc, fl, fb + fh - band, fw, band, FRAME_SEED, 1.05, 1);
        paintStoneBlocks(pc, fl, fb, fw, band, FRAME_SEED + 1, 0.72, 1);
        paintStoneBlocks(pc, fl, fb + band, band, fh - band * 2, FRAME_SEED + 2, 0.88, 4);
        paintStoneBlocks(pc, fl + fw - band, fb + band, band, fh - band * 2, FRAME_SEED + 3, 0.78, 4);
        pc.rect(fl, fb + fh - u, fw, u, 0xD6D6D6);
        pc.rect(fl, fb, fw, u, 0x1C1C1C);
        pc.rect(fl, fb, u, fh, 0xCACACA);
        pc.rect(fl + fw - u, fb, u, fh, 0x222222);

        // 四角金铆钉：暗金描边 + 亮金芯
        const stud = u * 3;
        const corners: Array<[number, number]> = [
            [fl, fb], [fl + fw - stud, fb], [fl, fb + fh - stud], [fl + fw - stud, fb + fh - stud],
        ];
        for (let i = 0; i < corners.length; i++) {
            const cx = corners[i][0];
            const cy = corners[i][1];
            pc.rect(cx, cy, stud, stud, GOLD_DEEP);
            pc.rect(cx + u, cy + u, stud - u, stud - u, GOLD);
        }

        // 内凹缝：把石框和棋盘隔开，避免墙块和边框粘成一片
        pc.rect(l - u, b - u, w + 2 * u, u, 0x121212);
        pc.rect(l - u, b + h, w + 2 * u, u, 0x121212);
        pc.rect(l - u, b - u, u, h + 2 * u, 0x121212);
        pc.rect(l + w, b - u, u, h + 2 * u, 0x121212);
        pc.layer();

        // 格子：墙 = 石砖立方体，地面 = 沙色方砖（密室用暗红石）
        for (let x = 0; x < MAP_WIDTH; x++) {
            for (let y = 0; y < MAP_HEIGHT; y++) {
                const px = l + x * t;
                const py = b + (MAP_HEIGHT - 1 - y) * t;
                const cellSeed = hash(x, y, this.seed) & 0x7FFFFFFF;
                if (this.maze.isWall(x, y)) {
                    paintWallBlock(pc, px, py, t, t, cellSeed);
                } else {
                    paintFloorCell(pc, px, py, t, t, cellSeed,
                        this.maze.inSealedRoom(x, y), (x + y) % 2 === 0);
                }
            }
        }
        pc.flush();
    }

    // =====================================================================
    // 绘制：搜索过程、路径、悬停、禁止标记
    // =====================================================================
    private drawOverlay() {
        const pc = this.pcOverlay;
        this.overlayGfx.clear();
        const t = this.tile;
        if (t <= 0) return;
        const u = pc.unit;

        // A* 的 CLOSED 表（青色方块）与 OPEN 表（橙色方块）：全是方块，没有圆
        if (this.showVisited && this.visitedAlpha > 0) {
            const a = this.visitedAlpha;
            const size = Math.max(u * 2, Math.round((t * 0.34) / u) * u);
            const inner = Math.max(u, size - u * 2);
            const closedAlpha = Math.floor(150 * a);
            for (let i = 0; i < this.closed.length; i++) {
                const c = this.closed[i];
                if (this.maze.isWall(c.x, c.y)) continue;
                const p = this.cellCenter(c);
                const px = p.x - size / 2;
                const py = p.y - size / 2;
                pc.rect(px, py, size, size, 0x1E7B96, Math.floor(closedAlpha * 0.6));
                pc.rect(px + u, py + u, inner, inner, 0x4FD8FF, closedAlpha);
            }

            const frontSize = Math.max(u * 2, Math.round((t * 0.26) / u) * u);
            const frontAlpha = Math.floor(210 * Math.min(1, a * 1.8));
            for (let i = 0; i < this.frontier.length; i++) {
                const c = this.frontier[i];
                if (this.maze.isWall(c.x, c.y)) continue;
                const p = this.cellCenter(c);
                const px = p.x - frontSize / 2;
                const py = p.y - frontSize / 2;
                pc.rect(px, py, frontSize, frontSize, 0xFFA22E, frontAlpha);
                pc.rect(px + u, py + u, frontSize - u * 2, frontSize - u * 2, 0xFFE0A0, frontAlpha);
            }
            pc.layer();
        }

        // A* 求出的路径：一条方块台阶带（奶油色）+ 每格中心一个白色节点方块
        if (this.path.length > 1) {
            for (let i = 1; i < this.path.length; i++) {
                const a = this.cellCenter(this.path[i - 1]);
                const b2 = this.cellCenter(this.path[i]);
                // 台阶块彼此重叠，因此用不透明色，免得重叠处叠出深色斑
                pc.stairLine(a.x, a.y, b2.x, b2.y, u * 2, u * 3, 0xFFF3C4, 255);
            }
            pc.layer();

            for (let i = 0; i < this.path.length; i++) {
                const p = this.cellCenter(this.path[i]);
                pc.rect(p.x - u, p.y - u, u * 2, u * 2, 0xFFFFFF, 255);
            }
        }

        // 鼠标悬停的格子：四个角的 L 形方块，比 1px 描边更像像素光标
        if (this.hover) {
            const c = this.hover;
            const px = this.boardLeft + c.x * t;
            const py = this.boardBottom + (MAP_HEIGHT - 1 - c.y) * t;
            const wall = this.maze.isWall(c.x, c.y);
            const len = Math.max(u * 2, Math.round((t * 0.22) / u) * u);
            this.drawBracket(pc, px, py, t, len, u, wall ? 0xFF8A7A : 0x9AF0FF, 220);
        }

        // 点到墙时的"禁止通行"标记：一个方块拼的粗叉
        if (this.forbid && this.forbidTimer > 0) {
            const c = this.cellCenter(this.forbid);
            const n = Math.max(5, Math.round((t * 0.62) / u));
            this.drawCross(pc, c.x, c.y, n, 0xFF5C50);
        }
        pc.flush();
    }

    /**
     * 像素叉：按纹素逐行拼两条对角线，每步落一块 2×2 纹素，彼此重叠 1 格，
     * 所以笔画是连续的粗斜线。对角线上若用 stairLine，会因吸附出断续的方格。
     */
    private drawCross(pc: PixelCanvas, cx: number, cy: number, texels: number,
        value: number, alpha = 255) {
        const u = pc.unit;
        const n = Math.max(3, Math.round(texels));
        const left = Math.round(cx - (n * u) / 2);
        const bottom = Math.round(cy - (n * u) / 2);
        for (let j = 0; j + 1 < n; j++) {
            pc.rect(left + j * u, bottom + j * u, u * 2, u * 2, value, alpha);
            const k = n - 2 - j;
            if (k !== j) pc.rect(left + k * u, bottom + j * u, u * 2, u * 2, value, alpha);
        }
    }

    /** 像素光标：四个角各画一个 L 形方块，代替 Graphics 的描边矩形 */
    private drawBracket(pc: PixelCanvas, px: number, py: number, size: number,
        len: number, th: number, value: number, alpha: number) {
        const l = Math.round(px);
        const b = Math.round(py);
        const s = Math.round(size);
        const k = Math.round(len);
        const w = Math.max(1, Math.round(th));
        const v = Math.max(1, k - w);
        // 每个角是一条横 + 一条竖；竖条接在横条内侧，两段不重叠，半透明也不会叠加出深色
        pc.rect(l, b, k, w, value, alpha);
        pc.rect(l, b + w, w, v, value, alpha);
        pc.rect(l + s - k, b, k, w, value, alpha);
        pc.rect(l + s - w, b + w, w, v, value, alpha);
        pc.rect(l, b + s - w, k, w, value, alpha);
        pc.rect(l, b + s - w - v, w, v, value, alpha);
        pc.rect(l + s - k, b + s - w, k, w, value, alpha);
        pc.rect(l + s - w, b + s - w - v, w, v, value, alpha);
    }

    // =====================================================================
    // 绘制：宝箱、小人、粒子
    // =====================================================================
    private drawActors() {
        const pc = this.pcActor;
        this.actorGfx.clear();
        if (this.tile <= 0) return;

        this.drawTreasure(pc);
        this.drawPlayer(pc);

        // 结算粒子：个头随寿命收缩的小方块，亮度同步衰减
        for (let i = 0; i < this.particles.length; i++) {
            const p = this.particles[i];
            const k = Math.max(0, p.life / p.maxLife);
            const s = Math.max(pc.unit, Math.round((p.size * (0.5 + 0.5 * k)) / pc.unit) * pc.unit);
            pc.rect(p.x - s / 2, p.y - s / 2, s, s, p.color, Math.floor(255 * Math.min(1, k * 1.5)));
        }
        pc.flush();
    }

    private drawTreasure(pc: PixelCanvas) {
        const t = this.tile;
        const u = pc.unit;
        const c = this.cellCenter(this.treasure);
        const bob = Math.round((Math.sin(this.time * 2.4) * t * 0.05) / u) * u;
        const cx = Math.round(c.x);
        const cy = Math.round(c.y) + bob;

        // 光晕：两圈切角方块，代替原来的圆形径向渐变
        pc.octagon(cx - t * 0.6, cy - t * 0.5, t * 1.2, t, u * 3, GOLD, 18);
        pc.octagon(cx - t * 0.42, cy - t * 0.34, t * 0.84, t * 0.68, u * 2, GOLD_LIGHT, 22);
        // 地面投影：方块化横条，代替 ellipse
        pc.stairShadow(cx, cy - t * 0.3, Math.max(u * 3, Math.round((t * 0.34) / u) * u), u,
            0x000000, 0x000000, 85);

        // 宝箱本体：12 × 10 纹素的像素精灵，取整后约占 0.9 格宽
        const texel = Math.max(2, Math.round((t * 0.9) / CHEST_SPRITE.rows[0].length));
        drawSpriteCentered(pc, cx, cy, texel, CHEST_SPRITE);

        // 箱盖反光：一闪一闪的小方块
        const blink = Math.max(0, Math.sin(this.time * 3.4));
        const glint = Math.max(u, Math.round((t * 0.06) / u) * u);
        const gx = cx + Math.round((t * 0.1) / u) * u;
        const gy = cy + Math.round((t * 0.12) / u) * u;
        pc.rect(gx, gy, glint, glint, GOLD_LIGHT, Math.floor(235 * blink));
    }

    private drawPlayer(pc: PixelCanvas) {
        const t = this.tile;
        const moving = this.state === MoveState.Moving;
        // 走路时两帧交替（并腿 / 分腿），停下就用第一帧
        const sprite = MAZE_HERO_WALK[moving && Math.floor(this.walkPhase) % 2 === 1 ? 1 : 0];
        // 精灵自己一套纹素：取整后让小人约占 0.82 格高，刚好不压到相邻格
        const texel = Math.max(2, Math.round((t * 0.82) / sprite.rows.length));
        const size = spriteSize(sprite, texel);
        const x = Math.round(this.player.x);
        const y = Math.round(this.player.y);
        // 每走一步抬一下脚，抬高一个纹素
        const hop = moving && Math.sin(this.walkPhase * 3) > 0 ? texel : 0;
        const bottom = pc.q(y - size.h / 2);

        // 影子：一格高的方块化横条，贴在脚下
        pc.stairShadow(x, bottom, Math.max(pc.unit * 3, Math.round((size.w * 0.34) / texel) * texel),
            pc.unit, 0x000000, 0x000000, 90);

        // 小人：左上角吸附到纹素网格，避免走起来抖半个像素
        drawSprite(pc, Math.round(x - size.w / 2), bottom + size.h + hop, texel, sprite);
    }
}
