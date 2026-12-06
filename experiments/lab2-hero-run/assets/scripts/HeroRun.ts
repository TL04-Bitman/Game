import {
    _decorator, Component, Node, Graphics, Color, UITransform, Label,
    Layers, input, Input, EventKeyboard, KeyCode, EventTouch, EventMouse, view, sys, profiler,
} from 'cc';
import {
    PixelCanvas, paintSky, paintSquareSun, paintCloud, paintMountainRange, paintSideColumn,
    paintPitColumn, paintSaw, drawSprite, drawSpriteCentered, bgUnit, snap, hash, rgb, rand01,
    COIN_FRAMES, CRATE_SPRITE, SPIKE_SPRITE, HERO_RUN, HERO_JUMP, HERO_SPRITE_COLS,
    TILE_GRASS, TILE_PIT, GOLD, GOLD_LIGHT,
} from './PixelArt';
const { ccclass } = _decorator;

/** 游戏状态机 */
enum GameState {
    Ready = 0,
    Running = 1,
    Paused = 2,
    Dead = 3,
}

interface Obstacle {
    x: number;          // 世界坐标（像素）
    kind: number;       // 0 尖刺 / 1 木箱 / 2 锯片
    w: number;
    h: number;
    phase: number;
    hit: boolean;
}

interface Coin {
    x: number;
    lift: number;       // 相对地面的高度
    phase: number;
    taken: boolean;
}

interface Particle {
    x: number;          // 屏幕坐标（以画布中心为原点）
    y: number;
    vx: number;
    vy: number;
    life: number;
    maxLife: number;
    size: number;
    color: Color;
    gravity: number;
}

interface Cloud {
    x: number;
    y: number;
    scale: number;
    speed: number;
    alpha: number;
}

const TILE_W = 44;
const GROUND_STEP = 38;
const GRAVITY = 2350;
const JUMP_SPEED = 780;
const PLAYER_HALF_W = 13;
const PLAYER_HALF_H = 27;

/**
 * 《英雄快跑》—— 横版跑酷。
 * 场景、角色、障碍、星币和 HUD 全部由 cc.Graphics 程序化绘制，不依赖任何图片资源。
 */
@ccclass('HeroRun')
export class HeroRun extends Component {
    // ---- 视口 ----
    private W = 960;
    private H = 640;
    private groundBase = -190;

    // ---- 场景节点 ----
    private worldGfx!: Graphics;
    private hudGfx!: Graphics;
    private scoreLabel!: Label;
    private bestLabel!: Label;
    private titleLabel!: Label;
    private stateLabel!: Label;
    private subLabel!: Label;
    private hintLabel!: Label;
    private brandLabel!: Label;

    // ---- 游戏状态 ----
    private state = GameState.Ready;
    private seed = 20261020;
    private rngState = 1;
    private runCount = 0;
    private time = 0;
    private runTime = 0;
    private deathTime = 0;
    private scroll = 0;
    private speed = 330;
    private distance = 0;
    private coins = 0;
    private score = 0;
    private best = 0;

    // ---- 玩家 ----
    private playerX = -260;
    private playerY = 0;
    private vy = 0;
    private grounded = true;
    private coyote = 0;
    private jumpBuffer = 0;
    private moveDir = 0;
    private playerOffset = 0;

    // ---- 世界内容 ----
    private terrainMap: number[][] = [];
    private obstacles: Obstacle[] = [];
    private coinList: Coin[] = [];
    private particles: Particle[] = [];
    private clouds: Cloud[] = [];
    private spawnCursor = 600;
    private dustTimer = 0;

    // ---- 表现 ----
    private shake = 0;
    private flash = 0;
    private hudPulse = 0;

    // =====================================================================
    // 生命周期
    // =====================================================================
    onLoad() {
        // 关闭调试构建默认显示的 FPS/绘制统计面板，让运行时画面干净。
        profiler.hideStats();
        const ui = this.getComponent(UITransform);
        if (ui) {
            this.W = Math.max(720, ui.contentSize.width);
            this.H = Math.max(480, ui.contentSize.height);
        }
        this.playerX = -this.W * 0.27;
        this.groundBase = -this.H * 0.30;
        this.playerY = this.groundBase + PLAYER_HALF_H;
        this.best = this.loadBest();

        this.createNodes();
        this.createClouds();
        this.resetWorld();
        this.bindInput();
    }

    start() {
        this.layoutHud();
        this.draw();
    }

    update(dt: number) {
        dt = Math.min(dt, 0.04);
        this.time += dt;

        if (this.state === GameState.Running) {
            this.stepGame(dt);
        } else if (this.state === GameState.Dead) {
            this.deathTime += dt;
        }

        this.updateClouds(dt);
        this.updateParticles(dt);
        this.shake = Math.max(0, this.shake - dt * 55);
        this.flash = Math.max(0, this.flash - dt * 4.5);
        this.hudPulse += dt;

        this.draw();
        this.updateHud();
    }

    onDestroy() {
        input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.off(Input.EventType.KEY_UP, this.onKeyUp, this);
        input.off(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.off(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
        input.off(Input.EventType.MOUSE_DOWN, this.onMouseDown, this);
        input.off(Input.EventType.MOUSE_UP, this.onMouseUp, this);
    }

    // =====================================================================
    // 节点与输入
    // =====================================================================
    private createNodes() {
        this.worldGfx = this.makeGraphics('WorldGfx');
        this.hudGfx = this.makeGraphics('HudGfx');

        this.scoreLabel = this.makeLabel('Score', 22, new Color(255, 246, 220, 255), 0);
        this.bestLabel = this.makeLabel('Best', 18, new Color(255, 216, 140, 255), 1);
        this.titleLabel = this.makeLabel('Title', 62, new Color(255, 232, 170, 255), 0.5);
        this.stateLabel = this.makeLabel('State', 24, new Color(255, 255, 255, 255), 0.5);
        this.subLabel = this.makeLabel('Sub', 18, new Color(205, 224, 235, 255), 0.5);
        this.hintLabel = this.makeLabel('Hint', 16, new Color(220, 232, 240, 220), 0.5);
        this.brandLabel = this.makeLabel('Brand', 13, new Color(255, 255, 255, 110), 1);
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
        ut.setContentSize(660, Math.ceil(size * 1.6));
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
        label.outlineColor = new Color(12, 16, 30, 210);
        label.outlineWidth = 2;
        return label;
    }

    private layoutHud() {
        const left = -this.W / 2;
        const right = this.W / 2;
        const top = this.H / 2;
        const bottom = -this.H / 2;

        this.scoreLabel.node.setPosition(left + 30, top - 38);
        this.bestLabel.node.setPosition(right - 30, top - 38);
        this.titleLabel.node.setPosition(0, 78);
        this.stateLabel.node.setPosition(0, 8);
        this.subLabel.node.setPosition(0, -32);
        this.hintLabel.node.setPosition(0, bottom + 26);
        this.brandLabel.node.setPosition(right - 22, bottom + 20);
    }

    private bindInput() {
        input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
        input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
        input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
        input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
        input.on(Input.EventType.MOUSE_DOWN, this.onMouseDown, this);
        input.on(Input.EventType.MOUSE_UP, this.onMouseUp, this);
    }

    private onKeyDown(event: EventKeyboard) {
        switch (event.keyCode) {
            case KeyCode.SPACE:
            case KeyCode.ARROW_UP:
            case KeyCode.KEY_W:
                this.tryJumpOrStart();
                break;
            case KeyCode.ARROW_LEFT:
            case KeyCode.KEY_A:
                this.moveDir = -1;
                break;
            case KeyCode.ARROW_RIGHT:
            case KeyCode.KEY_D:
                this.moveDir = 1;
                break;
            case KeyCode.KEY_R:
                this.restartAndRun();
                break;
            case KeyCode.KEY_P:
            case KeyCode.ESCAPE:
                this.togglePause();
                break;
            default:
                break;
        }
    }

    private onKeyUp(event: EventKeyboard) {
        if (event.keyCode === KeyCode.ARROW_LEFT || event.keyCode === KeyCode.KEY_A) {
            if (this.moveDir < 0) this.moveDir = 0;
        } else if (event.keyCode === KeyCode.ARROW_RIGHT || event.keyCode === KeyCode.KEY_D) {
            if (this.moveDir > 0) this.moveDir = 0;
        }
    }

    private onTouchStart(event: EventTouch) {
        const p = event.getUILocation();
        const size = view.getVisibleSize();
        this.handlePointer(p.x / Math.max(1, size.width), p.y / Math.max(1, size.height));
    }

    private onTouchEnd() {
        this.moveDir = 0;
    }

    private onMouseDown(event: EventMouse) {
        if (event.getButton() !== EventMouse.BUTTON_LEFT) return;
        const p = event.getUILocation();
        const size = view.getVisibleSize();
        this.handlePointer(p.x / Math.max(1, size.width), p.y / Math.max(1, size.height));
    }

    private onMouseUp(event: EventMouse) {
        if (event.getButton() === EventMouse.BUTTON_LEFT) this.moveDir = 0;
    }

    private handlePointer(nx: number, ny: number) {
        if (this.state === GameState.Ready) {
            this.beginRun();
            return;
        }
        if (this.state === GameState.Dead) {
            this.restartAndRun();
            return;
        }
        if (this.state === GameState.Paused) {
            this.state = GameState.Running;
            return;
        }
        // 屏幕下部左右两侧提供移动控制，其余区域为跳跃
        if (ny < 0.34) {
            this.moveDir = nx < 0.5 ? -1 : 1;
            return;
        }
        this.queueJump();
    }

    // =====================================================================
    // 状态机与主循环
    // =====================================================================
    private resetWorld() {
        this.seed = (20261020 + this.runCount * 7919) >>> 0;
        this.rngState = (this.seed ^ 0x9e3779b9) >>> 0;
        this.scroll = 0;
        this.speed = 330;
        this.distance = 0;
        this.coins = 0;
        this.score = 0;
        this.runTime = 0;
        this.deathTime = 0;
        this.spawnCursor = 620;
        this.dustTimer = 0;
        this.moveDir = 0;
        this.playerOffset = 0;
        this.vy = 0;
        this.grounded = true;
        this.coyote = 0;
        this.jumpBuffer = 0;
        this.terrainMap = [];
        this.obstacles = [];
        this.coinList = [];
        this.particles = [];
        this.ensureTerrain(260);
        this.playerY = this.groundBase + PLAYER_HALF_H;
        this.spawnAhead();
        this.state = GameState.Ready;
    }

    private beginRun() {
        if (this.state !== GameState.Ready) return;
        this.state = GameState.Running;
        this.runTime = 0;
        this.jumpBuffer = 0;
        this.saveBest();
    }

    private restartAndRun() {
        // 手动按 R 放弃当前一局时也不要丢掉已经获得的最高分。
        this.saveBest();
        this.runCount++;
        this.resetWorld();
        this.state = GameState.Running;
        this.runTime = 0;
    }

    private togglePause() {
        if (this.state === GameState.Running) {
            this.state = GameState.Paused;
        } else if (this.state === GameState.Paused) {
            this.state = GameState.Running;
        }
    }

    private tryJumpOrStart() {
        if (this.state === GameState.Ready) this.beginRun();
        else if (this.state === GameState.Dead) this.restartAndRun();
        else if (this.state === GameState.Paused) this.state = GameState.Running;
        else this.queueJump();
    }

    private queueJump() {
        if (this.state !== GameState.Running) return;
        this.jumpBuffer = 0.14;
    }

    private stepGame(dt: number) {
        this.runTime += dt;
        this.speed = 330 + Math.min(330, this.distance * 0.16);
        this.scroll += this.speed * dt;
        this.distance = this.scroll / 10;

        const offsetTarget = this.moveDir * 76;
        this.playerOffset += (offsetTarget - this.playerOffset) * Math.min(1, dt * 9);

        const worldX = this.scroll + this.playerX + this.playerOffset;
        this.ensureTerrain(Math.ceil((worldX + this.W) / TILE_W) + 30);
        this.spawnAhead();

        this.jumpBuffer = Math.max(0, this.jumpBuffer - dt);
        this.coyote = this.grounded ? 0.11 : Math.max(0, this.coyote - dt);

        if (this.jumpBuffer > 0 && (this.grounded || this.coyote > 0)) {
            this.vy = JUMP_SPEED;
            this.grounded = false;
            this.jumpBuffer = 0;
            this.coyote = 0;
            this.spawnDust(10, 0.8);
        }

        if (this.grounded) {
            const top = this.groundTopAt(worldX);
            if (top < -1e8) {
                this.grounded = false;
                this.vy = 0;
            } else {
                // 38px 的台阶直接跨上去，保持跑酷的流畅感
                this.playerY = top + PLAYER_HALF_H;
                this.vy = 0;
            }
        }

        if (!this.grounded) {
            this.vy -= GRAVITY * dt;
            this.vy = Math.max(this.vy, -1250);
            this.playerY += this.vy * dt;

            const top = this.groundTopAt(worldX);
            if (top > -1e8 && this.vy <= 0 && this.playerY - PLAYER_HALF_H <= top) {
                this.playerY = top + PLAYER_HALF_H;
                this.vy = 0;
                this.grounded = true;
                this.spawnDust(8, 1);
            }
        }

        if (this.grounded) {
            this.dustTimer -= dt;
            if (this.dustTimer <= 0) {
                this.dustTimer = 0.07;
                this.spawnDust(1, 0.45);
            }
        }

        // 先结算本帧分数，确保 die() 保存的最高分包含当前这一帧。
        this.score = Math.floor(this.distance) + this.coins * 50;
        this.checkCollisions(worldX);
        this.collectCoins(worldX);

        if (this.playerY < -this.H / 2 - 120) {
            this.die();
        }

        // 玩家位于世界坐标 scroll + playerX 处，清理阈值必须落在玩家身后，
        // 否则障碍/星币会在碰到玩家之前就被删除。
        const keepFrom = worldX - 280;
        this.obstacles = this.obstacles.filter(o => o.x > keepFrom);
        this.coinList = this.coinList.filter(c => c.x > keepFrom && !c.taken);
    }

    private checkCollisions(worldX: number) {
        const left = worldX - PLAYER_HALF_W + 4;
        const right = worldX + PLAYER_HALF_W - 4;
        const bottom = this.playerY - PLAYER_HALF_H + 4;
        const top = this.playerY + PLAYER_HALF_H - 5;

        for (const o of this.obstacles) {
            if (o.hit) continue;
            const ground = this.groundTopAt(o.x);
            if (ground < -1e8) continue;
            if (right > o.x - o.w / 2 && left < o.x + o.w / 2
                && top > ground && bottom < ground + o.h) {
                o.hit = true;
                this.die();
                return;
            }
        }
    }

    private collectCoins(worldX: number) {
        for (const c of this.coinList) {
            if (c.taken) continue;
            const ground = this.groundTopAt(c.x);
            if (ground < -1e8) continue;
            const cy = ground + c.lift + Math.sin(this.time * 3 + c.phase) * 7;
            if (Math.abs(c.x - worldX) < 30 && Math.abs(cy - this.playerY) < 44) {
                c.taken = true;
                this.coins++;
                this.spawnSparkle(c.x - this.scroll, cy);
            }
        }
    }

    private die() {
        if (this.state === GameState.Dead) return;
        this.state = GameState.Dead;
        this.deathTime = 0;
        this.shake = 15;
        this.flash = 0.75;
        this.saveBest();
        for (let i = 0; i < 28; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 120 + Math.random() * 280;
            this.particles.push({
                x: this.playerX + this.playerOffset,
                y: this.playerY,
                vx: Math.cos(a) * sp,
                vy: Math.sin(a) * sp + 120,
                life: 0.7 + Math.random() * 0.5,
                maxLife: 1.2,
                size: 2 + Math.random() * 5,
                color: new Color(255, 120 + Math.floor(Math.random() * 100), 70, 255),
                gravity: 900,
            });
        }
    }

    // =====================================================================
    // 地形：程序内二维数组 [地面类型, 台阶高度]
    // 0 草地 / 1 岩石 / 2 沙土 / 3 深坑
    // =====================================================================
    private ensureTerrain(target: number) {
        while (this.terrainMap.length < target) {
            const i = this.terrainMap.length;
            if (i < 18) {
                this.terrainMap.push([0, 0]);
                continue;
            }
            const r = this.rnd();
            const nearPit = this.terrainMap.length > 2
                && (this.terrainMap[i - 1][0] === 3 || this.terrainMap[i - 2][0] === 3);
            if (r < 0.075 && i > 42 && !nearPit) {
                const w = 2 + Math.floor(this.rnd() * 2);
                for (let k = 0; k < w; k++) this.terrainMap.push([3, 0]);
            } else if (r < 0.33) {
                const w = 2 + Math.floor(this.rnd() * 3);
                for (let k = 0; k < w; k++) this.terrainMap.push([1, 1]);
            } else {
                const w = 4 + Math.floor(this.rnd() * 5);
                const type = this.rnd() < 0.28 ? 2 : 0;
                for (let k = 0; k < w; k++) this.terrainMap.push([type, 0]);
            }
        }
    }

    private rnd() {
        this.rngState = (this.rngState * 1664525 + 1013904223) >>> 0;
        return this.rngState / 4294967296;
    }

    private tileAt(col: number): number[] {
        if (col < 0) return [0, 0];
        this.ensureTerrain(col + 2);
        return this.terrainMap[col] || [0, 0];
    }

    private groundTopAt(worldX: number): number {
        const col = Math.floor(worldX / TILE_W);
        const tile = this.tileAt(col);
        if (tile[0] === 3) return -1e9;
        return this.groundBase + tile[1] * GROUND_STEP;
    }

    private spawnAhead() {
        const limit = this.scroll + this.W / 2 + 520;
        while (this.spawnCursor < limit) {
            const col = Math.floor(this.spawnCursor / TILE_W);
            this.ensureTerrain(col + 30);
            const tile = this.tileAt(col);
            if (tile[0] === 3 || tile[1] > 0) {
                this.spawnCursor += TILE_W;
                continue;
            }
            const progress = Math.min(1, this.distance / 900);
            this.spawnCursor += 310 - 125 * progress + this.rnd() * 110;

            const pick = this.rnd();
            const kind = pick < 0.4 ? 0 : (pick < 0.72 ? 1 : 2);
            // 尺寸对齐像素精灵：尖刺 12×10 纹素、木箱 12×12 纹素、锯片直径 12 纹素，
            // 纹素边长取 4，于是三者都是 48px 的整倍数，视觉和碰撞盒刚好重合。
            const w = 48;
            const h = kind === 0 ? 40 : 48;
            this.obstacles.push({
                x: this.spawnCursor, kind, w, h,
                phase: this.rnd() * Math.PI * 2, hit: false,
            });

            if (this.rnd() < 0.78) {
                const ox = this.spawnCursor;
                for (let k = -1; k <= 1; k++) {
                    this.coinList.push({
                        x: ox + k * 46,
                        lift: 112 + (k === 0 ? 26 : 0),
                        phase: this.rnd() * Math.PI * 2,
                        taken: false,
                    });
                }
            }
        }
    }

    private loadBest(): number {
        try {
            const v = sys.localStorage.getItem('lab2-hero-run-best');
            return v ? Math.max(0, parseInt(v, 10) || 0) : 0;
        } catch (e) {
            return 0;
        }
    }

    private saveBest() {
        try {
            const value = Math.max(this.best, this.score);
            if (value > this.best) {
                this.best = value;
                sys.localStorage.setItem('lab2-hero-run-best', String(value));
            }
        } catch (e) {
            this.best = Math.max(this.best, this.score);
        }
    }

    // =====================================================================
    // 粒子与云
    // =====================================================================
    private createClouds() {
        this.clouds = [];
        for (let i = 0; i < 8; i++) {
            this.clouds.push({
                x: -this.W / 2 + Math.random() * this.W,
                y: this.H * (0.08 + Math.random() * 0.34),
                scale: 0.65 + Math.random() * 0.85,
                speed: 5 + Math.random() * 12,
                alpha: 45 + Math.random() * 55,
            });
        }
    }

    private updateClouds(dt: number) {
        for (const c of this.clouds) {
            c.x -= (c.speed + (this.state === GameState.Running ? this.speed * 0.025 : 0)) * dt;
            if (c.x < -this.W / 2 - 180) {
                c.x = this.W / 2 + 160;
                c.y = this.H * (0.06 + Math.random() * 0.36);
            }
        }
    }

    private updateParticles(dt: number) {
        for (const p of this.particles) {
            p.life -= dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy -= p.gravity * dt;
        }
        this.particles = this.particles.filter(p => p.life > 0);
    }

    private spawnDust(count: number, power: number) {
        for (let i = 0; i < count; i++) {
            this.particles.push({
                x: this.playerX + this.playerOffset + (Math.random() - 0.5) * 24,
                y: this.playerY - PLAYER_HALF_H + 2,
                vx: -50 - this.speed * 0.22 + (Math.random() - 0.5) * 90,
                vy: 40 + Math.random() * 110 * power,
                life: 0.3 + Math.random() * 0.4,
                maxLife: 0.7,
                size: 2 + Math.random() * 4,
                color: new Color(206, 184, 142, 180),
                gravity: 260,
            });
        }
    }

    private spawnSparkle(x: number, y: number) {
        for (let i = 0; i < 12; i++) {
            const a = Math.random() * Math.PI * 2;
            const sp = 40 + Math.random() * 150;
            this.particles.push({
                x, y,
                vx: Math.cos(a) * sp,
                vy: Math.sin(a) * sp,
                life: 0.35 + Math.random() * 0.45,
                maxLife: 0.8,
                size: 2 + Math.random() * 3,
                color: new Color(255, 214, 92, 255),
                gravity: 240,
            });
        }
    }

    // =====================================================================
    // 绘制：全部走 PixelArt 的像素画布，规格与实验一（等距地图）一致
    //   - 统一 2px 纹素，所有坐标吸附到 2 的倍数
    //   - 不用 roundRect / arc / 渐变，圆和斜面一律用方块搭
    //   - 同色矩形攒成一次 fill()，尽量少发 draw call
    // =====================================================================
    private drawParticles(pc: PixelCanvas) {
        const u = pc.unit;
        for (const p of this.particles) {
            const a = Math.max(0, Math.min(1, p.life / p.maxLife));
            const size = Math.max(u, Math.round((p.size * 0.6) / u) * u);
            pc.rect(snap(p.x, u), snap(p.y, u), size, size,
                rgb(p.color.r, p.color.g, p.color.b),
                Math.floor(255 * a * (p.color.a / 255)));
        }
    }

    private draw() {
        if (!this.worldGfx || !this.hudGfx) return;

        // 抖动也量化到纹素，避免出现半像素模糊
        this.worldGfx.node.setPosition(
            Math.round(((Math.random() - 0.5) * this.shake) / 2) * 2,
            Math.round(((Math.random() - 0.5) * this.shake) / 2) * 2,
        );

        const g = this.worldGfx;
        g.clear();
        const pc = new PixelCanvas(g, 2);
        this.drawSky(pc);
        pc.layer();
        this.drawSun(pc);
        this.drawClouds(pc);
        pc.layer();
        this.drawMountains(pc);
        pc.layer();
        this.drawGround(pc);
        pc.layer();
        this.drawCoins(pc);
        this.drawObstacles(pc);
        this.drawPlayer(pc);
        this.drawParticles(pc);
        pc.layer();
        this.drawSpeedLines(pc);

        const h = this.hudGfx;
        h.clear();
        this.drawHud(h);
        if (this.flash > 0) {
            h.fillColor = new Color(255, 74, 40, Math.floor(130 * this.flash));
            h.rect(-this.W / 2, -this.H / 2, this.W, this.H);
            h.fill();
        }
    }

    /** 天空：11 阶色带 + 交界处的棋盘抖动，和实验一的天空同一套色阶 */
    private drawSky(pc: PixelCanvas) {
        paintSky(pc, -this.W / 2, -this.H / 2, this.W, this.H);
    }

    /** 方形太阳：三层同心方块，不画圆 */
    private drawSun(pc: PixelCanvas) {
        const unit = bgUnit(this.W);
        paintSquareSun(pc, snap(this.W * 0.24, unit), snap(this.H * 0.26, unit), unit);
    }

    /** 云：横排方块拼成的团，压到纹素网格上 */
    private drawClouds(pc: PixelCanvas) {
        for (let i = 0; i < this.clouds.length; i++) {
            const c = this.clouds[i];
            const unit = Math.max(4, Math.min(12, Math.round((c.scale * 7) / 2) * 2));
            const alpha = Math.max(200, Math.min(255, Math.round(c.alpha + 155)));
            paintCloud(pc, snap(c.x, unit), snap(c.y, unit), unit, i, alpha);
        }
    }

    /** 三层视差山脊：每层一条方块折线 + 受光面 + 山脚压暗 */
    private drawMountains(pc: PixelCanvas) {
        const unit = Math.max(4, Math.round((bgUnit(this.W) * 1.5) / 2) * 2);
        const bottom = -this.H / 2;
        const layers = [
            {
                f: 0.06, base: this.groundBase + 96, amp: this.H * 0.26,
                body: 0x86A6C4, light: 0xA4C0DA, shade: 0x7898B8, dark: 0x6C8CAE,
            },
            {
                f: 0.13, base: this.groundBase + 62, amp: this.H * 0.20,
                body: 0x6084A6, light: 0x789CBC, shade: 0x547692, dark: 0x486888,
            },
            {
                f: 0.24, base: this.groundBase + 30, amp: this.H * 0.14,
                body: 0x4A7A6E, light: 0x62988A, shade: 0x3C6459, dark: 0x315048,
            },
        ];
        for (let i = 0; i < layers.length; i++) {
            const l = layers[i];
            paintMountainRange(pc, -this.W / 2 - unit, this.W / 2 + unit, l.base, bottom,
                unit, l.amp, -this.scroll * l.f, this.seed + i * 131,
                l.body, l.light, l.shade, l.dark);
        }
    }



    /**
     * 地面：按列铺"像素剖面"。
     * 草/沙/岩用 paintSideColumn，深坑用 paintPitColumn 先铺底，
     * 再叠 1px 接缝和台阶暗面，做出砖块拼接的感觉。
     */
    private drawGround(pc: PixelCanvas) {
        const u = pc.unit;
        const left = Math.floor((this.scroll - this.W / 2 - 90) / TILE_W);
        const right = Math.ceil((this.scroll + this.W / 2 + 90) / TILE_W);
        const bottom = -this.H / 2;

        for (let col = left; col <= right; col++) {
            const tile = this.tileAt(col);
            if (tile[0] !== TILE_PIT) continue;
            const sx = Math.round(snap(col * TILE_W - this.scroll, u));
            paintPitColumn(pc, sx, bottom, TILE_W + 2,
                Math.round(snap(this.groundBase, u)), hash(col, 3, this.seed));
        }

        for (let col = left; col <= right; col++) {
            const tile = this.tileAt(col);
            if (tile[0] === TILE_PIT) continue;
            const sx = Math.round(snap(col * TILE_W - this.scroll, u));
            const top = Math.round(snap(this.groundBase + tile[1] * GROUND_STEP, u));
            paintSideColumn(pc, sx, bottom, TILE_W + 2, top, tile[0], hash(col, 7, this.seed));

            // 列与列之间留 1px 缝，远看就是一块块拼起来的砖
            pc.rect(sx + TILE_W, bottom, 1, top - bottom, 0x000000, 40);

            // 台阶侧面：左边比我高就不管，比我矮就压一道暗面
            const before = this.tileAt(col - 1);
            if (before[0] !== TILE_PIT && before[1] < tile[1]) {
                const from = Math.round(snap(this.groundBase + before[1] * GROUND_STEP, u));
                pc.rect(sx, from, 2 * u, top - from, 0x000000, 70);
                pc.rect(sx, from, u, top - from, 0x000000, 50);
            }
            const after = this.tileAt(col + 1);
            if (after[0] !== TILE_PIT && after[1] < tile[1]) {
                const from = Math.round(snap(this.groundBase + after[1] * GROUND_STEP, u));
                pc.rect(sx + TILE_W - 2 * u, from, 2 * u, top - from, 0x000000, 45);
            }

            if (tile[0] === TILE_GRASS) this.drawGrassDecor(pc, col, sx, top);
        }
    }

    /** 草皮上的小花和草簇：全部 2px 方块，不存在圆点 */
    private drawGrassDecor(pc: PixelCanvas, col: number, sx: number, top: number) {
        const u = pc.unit;
        const h = hash(col, 21, this.seed);
        if ((h & 7) === 0) {
            const fx = sx + 8 + (h % 7) * 4;
            pc.rect(fx, top, u, 3 * u, 0x3F7A30);
            pc.rect(fx - u, top + 3 * u, u, u, 0xFAE068);
            pc.rect(fx + u, top + 3 * u, u, u, 0xFAE068);
            pc.rect(fx, top + 4 * u, u, u, 0xFFF3B0);
        } else if ((h & 3) === 1) {
            const gx = sx + 6 + (h % 9) * 4;
            pc.rect(gx, top, u, 2 * u, 0x5E8A32);
            pc.rect(gx + 2 * u, top, u, 3 * u, 0x6FA03C);
            pc.rect(gx + 4 * u, top, u, 2 * u, 0x7AAE44);
        }
    }

    /** 星币：4 帧"旋转"的像素金币 + 一闪一闪的两格反光 */
    private drawCoins(pc: PixelCanvas) {
        const u = pc.unit;
        const frame = COIN_FRAMES[Math.floor(this.time * 7) % COIN_FRAMES.length];
        for (const c of this.coinList) {
            if (c.taken) continue;
            const ground = this.groundTopAt(c.x);
            if (ground < -1e8) continue;
            const sx = c.x - this.scroll;
            if (sx < -this.W / 2 - 60 || sx > this.W / 2 + 60) continue;
            const sy = ground + c.lift + Math.sin(this.time * 3 + c.phase) * 7;
            drawSpriteCentered(pc, sx, sy, u, frame);

            const blink = Math.sin(this.time * 5 + c.phase) > 0.55;
            if (blink) {
                pc.rect(sx - 8 * u, sy + 5 * u, u, u, 0xFFFFFF);
                pc.rect(sx - 7 * u, sy + 4 * u, u, u, 0xFFF3B0);
            }
        }
    }

    /** 障碍：尖刺 / 木箱用像素精灵，锯片用随相位转动的方块轮盘 */
    private drawObstacles(pc: PixelCanvas) {
        const u = pc.unit;
        for (const o of this.obstacles) {
            const ground = this.groundTopAt(o.x);
            if (ground < -1e8) continue;
            const sx = o.x - this.scroll;
            if (sx < -this.W / 2 - 90 || sx > this.W / 2 + 90) continue;

            pc.stairShadow(snap(sx, u), snap(ground, u) + u, o.w * 0.6, 6, 0x000000, 0x000000, 60);

            if (o.kind === 0) {
                drawSpriteCentered(pc, snap(sx, u), snap(ground + o.h / 2, u), u * 2, SPIKE_SPRITE);
            } else if (o.kind === 1) {
                drawSpriteCentered(pc, snap(sx, u), snap(ground + o.h / 2, u), u * 2, CRATE_SPRITE);
            } else {
                // 锯片的齿比轮盘多出一圈，半径收 2 格，整体正好落在 48px 的碰撞盒里
                paintSaw(pc, snap(sx, u), snap(ground + o.h / 2, u),
                    o.h / 2 - 2 * u, u, this.time * 5.5 + o.phase);
            }
        }
    }

    /** 主角：4 帧跑步循环 + 1 帧腾空，全部来自 PixelArt 的字符画 */
    private drawPlayer(pc: PixelCanvas) {
        if (this.state === GameState.Dead && this.deathTime > 0.12) return;

        const u = pc.unit;
        const x = snap(this.playerX + this.playerOffset, u);
        const grounded = this.grounded && this.state !== GameState.Dead;
        const frame = grounded ? Math.floor(this.runTime * 11) % HERO_RUN.length : 0;
        const bob = grounded ? [0, u, 0, -u][frame] : 0;
        const y = snap(this.playerY + bob, u);

        const ground = this.groundTopAt(this.scroll + x);
        if (ground > -1e8) {
            pc.stairShadow(x, snap(ground, u) + u, 13, 6, 0x0A0E18, 0x0A0E18, 70);
        }

        // 围巾：身后三节方块，跑起来时拉得更长
        const wave = Math.round(Math.sin(this.time * 9) * 2) * u;
        const len = this.state === GameState.Running ? 9 : 5;
        for (let i = 1; i <= 3; i++) {
            const seg = Math.round((len * i) / 3) * u;
            const dy = (i === 2 ? 6 : 5) * u;
            const wobble = Math.round((wave * i) / 3 / u) * u;
            pc.rect(x - 4 * u - seg, y + dy + wobble, 3 * u, u, i === 3 ? 0xEF6A57 : 0xD9433B);
        }

        // 精灵最后一行是空的，所以脚底要往下让 1 格纹素才踩在地面上
        const sprite = grounded ? HERO_RUN[frame] : HERO_JUMP;
        drawSprite(pc, x - (HERO_SPRITE_COLS / 2) * u, y - PLAYER_HALF_H + 25 * u, u, sprite);
    }

    /** 高速时掠过的速度线：一条条 2px 高的方块，不做渐变拖影 */
    private drawSpeedLines(pc: PixelCanvas) {
        if (this.state !== GameState.Running || this.speed < 380) return;
        const u = pc.unit;
        const strength = Math.min(1, (this.speed - 380) / 240);
        const alpha = Math.floor(26 + 46 * strength);
        const centerY = this.groundBase + this.H * 0.12;
        for (let i = 0; i < 14; i++) {
            const y = snap(centerY + (this.hash01(i * 7 + 3) - 0.5) * this.H * 0.5, u);
            const len = snap(28 + this.hash01(i * 5 + 1) * 96, 4 * u);
            const span = this.W + 240;
            const x = snap(-this.W / 2 - 120 + ((this.time * (300 + i * 26) + i * 137) % span), u);
            if (x + len < this.playerX - 24) pc.rect(x, y, len, u, 0xFFF6DE, alpha);
        }
    }

    // =====================================================================
    // HUD：像素面板 + 系统字体（字体本身不做像素化，只把框和分隔线做成方块）
    // =====================================================================
    private drawHud(h: Graphics) {
        const pc = new PixelCanvas(h, 2);
        const left = -this.W / 2;
        const right = this.W / 2;
        const top = this.H / 2;
        const bottom = -this.H / 2;
        const pulse = Math.round(195 + 45 * (0.5 + 0.5 * Math.sin(this.hudPulse * 3)));

        // 顶部计分条 / 底部操作条：一深一浅两圈方框
        pc.panel(left + 16, top - 64, this.W - 32, 46, 0x141C33, GOLD, pulse, 6, 2);
        pc.panel(left + 16, bottom + 6, this.W - 32, 36, 0x141C33, 0x4A5A80, 190, 6, 2);

        if (this.state !== GameState.Running) {
            pc.rect(left, bottom, this.W, this.H, 0x0A0E1A, 130);

            const pw = Math.min(600, this.W - 80);
            const ph = 300;
            const px = Math.round(-pw / 2);
            const py = Math.round(-ph / 2 - 2);
            pc.panel(px, py, pw, ph, 0x141C33, GOLD, 245, 8, 2);
            pc.panel(px + 10, py + 10, pw - 20, ph - 20, 0x1C2742, 0x3E4E72, 245, 6, 2);

            // 标题上方的金色标题线 + 四角小方块，像素窗框的味道
            pc.rect(-96, 122, 192, 4, GOLD, 215);
            pc.rect(-56, 114, 112, 2, GOLD, 130);
            pc.rect(-72, -60, 144, 2, GOLD, 150);
            pc.rect(px + 4, py + 4, 8, 8, GOLD, 230);
            pc.rect(px + pw - 12, py + 4, 8, 8, GOLD, 230);
            pc.rect(px + 4, py + ph - 12, 8, 8, GOLD, 230);
            pc.rect(px + pw - 12, py + ph - 12, 8, 8, GOLD, 230);

            if (this.state === GameState.Dead) {
                // 死亡时给面板蒙一层暗红，靠一层半透明方块而不是渐变
                pc.rect(px + 10, py + 10, pw - 20, ph - 20, 0x8C2A1E, 70);
            } else if (this.state === GameState.Ready) {
                // 待机时在面板下方画一个闪烁的像素箭头，提示起跑
                const step = Math.floor(this.hudPulse * 4) % 3;
                const ay = py - 28 - step * 4;
                pc.rect(-16, ay, 32, 6, GOLD, 220);
                pc.rect(-10, ay - 6, 20, 6, GOLD, 220);
                pc.rect(-4, ay - 12, 8, 6, GOLD_LIGHT, 230);
            }
        }
        pc.flush();
    }

    private updateHud() {
        this.scoreLabel.string = `SCORE  ${this.pad(this.score, 7)}`;
        this.bestLabel.string = `BEST  ${this.pad(Math.max(this.best, this.score), 7)}`;
        this.hintLabel.string = 'J / 空格 起跳    P 暂停    R 重开';
        this.brandLabel.string = '实验二 · 像素风程序化绘制';

        const showPanel = this.state !== GameState.Running;
        this.titleLabel.node.active = showPanel;
        this.stateLabel.node.active = showPanel;
        this.subLabel.node.active = showPanel;
        if (!showPanel) return;

        const meters = Math.floor(this.distance / 10);
        if (this.state === GameState.Ready) {
            this.titleLabel.string = '英雄快跑';
            this.stateLabel.string = '按 J / 空格 起跑';
            this.subLabel.string = `星币 ${this.coins}   距离 ${meters} m   最佳 ${this.best}`;
        } else if (this.state === GameState.Paused) {
            this.titleLabel.string = '已暂停';
            this.stateLabel.string = 'P 继续   R 重开';
            this.subLabel.string = `得分 ${this.score}   星币 ${this.coins}   距离 ${meters} m`;
        } else {
            this.titleLabel.string = '撞上了';
            this.stateLabel.string = 'R / 空格 再来一局';
            this.subLabel.string = `得分 ${this.score}   星币 ${this.coins}   距离 ${meters} m`;
        }
    }

    // =====================================================================
    // 小工具
    // =====================================================================
    /** 数字补齐到固定位数，HUD 里的分数不会左右跳动 */
    private pad(value: number, size: number): string {
        let text = `${Math.max(0, Math.floor(value))}`;
        while (text.length < size) text = `0${text}`;
        return text;
    }

    /** 稳定的 0~1 伪随机：背景速度线每帧位置一致，不会闪 */
    private hash01(n: number): number {
        return rand01(n, 17, this.seed);
    }
}

