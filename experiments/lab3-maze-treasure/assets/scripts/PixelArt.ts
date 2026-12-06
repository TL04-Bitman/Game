import { Color, Graphics } from 'cc';

/**
 * 像素素材库（实验二 / 实验三共用同一份实现，内容完全一致）。
 *
 * 配色与画法直接对标实验一 `shared/PixelArt.h`：
 *  - 颜色表取自实验一里烘焙材质的常量（kDirt / kGrass / kSand / kStone / kSky / kWater）；
 *  - 所有形状都是整块色块，没有 roundRect、没有 ellipse、没有渐变、没有抗锯齿斜线；
 *  - 山脊、云、投影、路径、禁止标记一律用"方块列 / 方块台阶"拼出来；
 *  - 同一帧里相同颜色的矩形合并成一次 fill，像素多但 draw call 很少。
 *
 * 坐标约定：`rect(x, y, w, h)` 的 (x, y) 是矩形**左下角**（Cocos 的 y 轴向上）。
 */

// =====================================================================
// 一、调色板：与实验一 PixelArt.h 一一对应
// =====================================================================

/** 天空 10 档（实验一 Sky() 用的 kSky，由上到下变亮） */
export const SKY: readonly number[] = [
    0x162452, 0x1E3468, 0x28467E, 0x345A94, 0x426EA8,
    0x5484BA, 0x689CCA, 0x80B4DA, 0x9ACAE8, 0xB4DCF4,
];
/** 泥土 4 档（kDirt） */
export const DIRT: readonly number[] = [0x8B6444, 0x7A563A, 0x96714C, 0x6B4A32];
/** 草皮 3 档（kGrass） */
export const GRASS: readonly number[] = [0x7AAE44, 0x86B84C, 0x6FA03C];
/** 草皮细部 4 档（实验一顶层材质的 kShades） */
export const GRASS_TOP: readonly number[] = [0x86B84C, 0x7AAE44, 0x93C45A, 0x6FA03C];
/** 沙子 4 档 */
export const SAND: readonly number[] = [0xE3D5A4, 0xD9C996, 0xEBDFB2, 0xCFBF8C];
/** 木板 / 土路 4 档 */
export const WOOD: readonly number[] = [0x9C8158, 0x8E7350, 0xA98C63, 0x836A49];
/** 石头 4 档（kStone） */
export const STONE: readonly number[] = [0x8E8E8E, 0x7E7E7E, 0x9A9A9A, 0x747474];
/** 水 3 档（kWater） */
export const WATER: readonly number[] = [0x3F76E4, 0x3767D2, 0x4C84EC];

/** 通用点缀色 */
export const INK = 0x1B2030;
export const INK_SOFT = 0x2E3550;
export const GRASS_DARK = 0x5E8A32;
export const GOLD = 0xD9A441;
export const GOLD_LIGHT = 0xFFF3B0;
export const GOLD_DEEP = 0xB07A25;
export const EMBER = 0xB04A3A;

/** 0xRRGGBB 组装 */
export function rgb(r: number, g: number, b: number): number {
    return ((r & 0xFF) << 16) | ((g & 0xFF) << 8) | (b & 0xFF);
}

/** 整体调暗 / 调亮，和实验一 pixel::Dim 一样按通道乘系数 */
export function dim(value: number, factor: number): number {
    const r = Math.max(0, Math.min(255, Math.round(((value >> 16) & 0xFF) * factor)));
    const g = Math.max(0, Math.min(255, Math.round(((value >> 8) & 0xFF) * factor)));
    const b = Math.max(0, Math.min(255, Math.round((value & 0xFF) * factor)));
    return (r << 16) | (g << 8) | b;
}

const colorCache = new Map<number, Color>();

/** 缓存 Color 对象：每帧要赋值几百次，避免反复 new */
export function col(value: number, alpha = 255): Color {
    const a = Math.max(0, Math.min(255, Math.round(alpha)));
    const key = (value & 0xFFFFFF) * 256 + a;
    let c = colorCache.get(key);
    if (!c) {
        c = new Color((value >> 16) & 0xFF, (value >> 8) & 0xFF, value & 0xFF, a);
        colorCache.set(key, c);
    }
    return c;
}

/**
 * 整数哈希（与实验一 pixel::Hash 同一套常量）。
 * 用来生成稳定的随机纹理：同一格每一帧的噪点位置都一样，画面不会"沸腾"。
 */
export function hash(x: number, y: number, seed: number): number {
    let h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2246822519);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return (h ^ (h >>> 16)) >>> 0;
}

/** [0, 1) 的稳定伪随机 */
export function rand01(x: number, y: number, seed: number): number {
    return (hash(x, y, seed) & 0xFFFFFF) / 16777216;
}

/** 背景方块尺寸：约 画布宽 / 180，取 4~12 之间的偶数（实验一 pixel::BgUnit） */
export function bgUnit(width: number): number {
    const unit = Math.floor(width / 180 / 2) * 2;
    return Math.max(4, Math.min(12, unit));
}

/** 把坐标吸附到指定网格上 */
export function snap(value: number, size: number): number {
    if (size <= 0) return Math.round(value);
    return Math.round(value / size) * size;
}


// =====================================================================
// 二、像素画布：同色合批 + 基础笔刷
// =====================================================================

interface Bucket {
    color: Color;
    rects: number[];
}

export class PixelCanvas {
    readonly g: Graphics;
    /** 基础纹素边长（像素）。实验二 / 三都用 2，和实验一的 2×1 纹素观感一致 */
    readonly unit: number;

    private groups = new Map<number, Bucket>();
    private order: number[] = [];

    constructor(g: Graphics, unit = 2) {
        this.g = g;
        this.unit = Math.max(1, Math.round(unit));
    }

    /** 吸附到本画布的纹素网格 */
    q(value: number): number {
        return Math.round(value / this.unit) * this.unit;
    }

    /** 一个整像素矩形；坐标与宽高都取整，保证边缘干净不糊 */
    rect(x: number, y: number, w: number, h: number, value: number, alpha = 255): void {
        const rw = Math.round(w);
        const rh = Math.round(h);
        if (rw <= 0 || rh <= 0) return;
        const a = Math.max(0, Math.min(255, Math.round(alpha)));
        const key = (value & 0xFFFFFF) * 256 + a;
        let bucket = this.groups.get(key);
        if (!bucket) {
            bucket = { color: col(value, a), rects: [] };
            this.groups.set(key, bucket);
            this.order.push(key);
        }
        bucket.rects.push(Math.round(x), Math.round(y), rw, rh);
    }

    /** 画一个纹素 */
    texel(x: number, y: number, value: number, alpha = 255): void {
        this.rect(x, y, this.unit, this.unit, value, alpha);
    }

    /**
     * 铺噪点：逐行合并同色游程（实验一 FillNoise 的写法）。
     * 相比一个纹素一个矩形，矩形数量能少一半以上。
     */
    noise(x: number, y: number, w: number, h: number, seed: number,
        shades: readonly number[], alpha = 255): void {
        const u = this.unit;
        const cols = Math.max(1, Math.round(w / u));
        const rows = Math.max(1, Math.round(h / u));
        for (let j = 0; j < rows; j++) {
            let start = 0;
            let shade = shades[hash(start, j, seed) % shades.length];
            for (let i = 1; i <= cols; i++) {
                const next = i < cols ? shades[hash(i, j, seed) % shades.length] : -1;
                if (next !== shade) {
                    this.rect(x + start * u, y + j * u, (i - start) * u, u, shade, alpha);
                    start = i;
                    shade = next;
                }
            }
        }
    }

    /**
     * 粗颗粒噪点：每隔 step 个纹素取一次样，画出 step×step 的色块。
     * 大面积材质（土层、沙层）用它，矩形数量只有逐纹素版的 1/9。
     */
    noiseCoarse(x: number, y: number, w: number, h: number, seed: number,
        shades: readonly number[], stepUnits = 3, alpha = 255): void {
        const u = this.unit * Math.max(1, Math.round(stepUnits));
        const cols = Math.max(1, Math.round(w / u));
        const rows = Math.max(1, Math.round(h / u));
        for (let j = 0; j < rows; j++) {
            let start = 0;
            let shade = shades[hash(start, j, seed) % shades.length];
            for (let i = 1; i <= cols; i++) {
                const next = i < cols ? shades[hash(i, j, seed) % shades.length] : -1;
                if (next !== shade) {
                    this.rect(x + start * u, y + j * u, (i - start) * u, u, shade, alpha);
                    start = i;
                    shade = next;
                }
            }
        }
    }

    /**
     * 切角矩形（八边形，但四个角都是一级级方块台阶，没有斜线）。
     */
    octagon(x: number, y: number, w: number, h: number, cut: number, value: number, alpha = 255): void {
        const c = Math.max(0, Math.min(Math.round(cut), Math.floor(Math.min(w, h) / 2)));
        if (c <= 0) {
            this.rect(x, y, w, h, value, alpha);
            return;
        }
        const s = Math.max(1, Math.round(c / 2));
        const bands: Array<[number, number]> = [
            [s, c],
            [c - s, s],
            [h - 2 * c, 0],
            [c - s, s],
            [s, c],
        ];
        let by = y;
        for (const band of bands) {
            const bh = band[0];
            const inset = band[1];
            if (bh > 0) this.rect(x + inset, by, w - 2 * inset, bh, value, alpha);
            by += bh;
        }
    }

    /** 像素面板：一层描边 + 一层填充，四角切掉（MC 风格 GUI） */
    panel(x: number, y: number, w: number, h: number, fill: number, edge: number,
        alpha = 235, cut = 4, border = 2): void {
        const b = Math.max(1, Math.round(border));
        this.octagon(x, y, w, h, cut, edge, alpha);
        this.octagon(x + b, y + b, w - 2 * b, h - 2 * b, Math.max(0, cut - b), fill, alpha);
    }

    /** 方块化投影：横条逐级收窄，代替 ellipse 阴影 */
    stairShadow(cx: number, baseY: number, halfW: number, halfH: number,
        outer: number, inner: number, alpha = 255): void {
        const u = this.unit;
        const rows = Math.max(1, Math.round((halfH * 2) / u));
        for (let i = 0; i < rows; i++) {
            const dy = Math.abs(((i + 0.5) / rows) * 2 - 1);
            const k = Math.sqrt(Math.max(0, 1 - dy * dy));
            const w = Math.round((halfW * k) / u) * u;
            if (w <= 0) continue;
            const y = baseY - halfH + i * u;
            this.rect(cx - w, y, w * 2, u, outer, alpha);
            const innerW = w - u;
            if (innerW > 0) this.rect(cx - innerW, y, innerW * 2, u, inner, alpha);
        }
    }

    /**
     * 台阶线：用一串方块代替斜线（A* 路径、禁止标记都靠它）。
     */
    stairLine(x1: number, y1: number, x2: number, y2: number,
        step: number, size: number, value: number, alpha = 255): void {
        const u = Math.max(1, Math.round(size));
        const dist = Math.hypot(x2 - x1, y2 - y1);
        const count = Math.max(1, Math.floor(dist / Math.max(1, step)));
        for (let i = 0; i <= count; i++) {
            const t = count === 0 ? 0 : i / count;
            const px = snap(x1 + (x2 - x1) * t - u / 2, u);
            const py = snap(y1 + (y2 - y1) * t - u / 2, u);
            this.rect(px, py, u, u, value, alpha);
        }
    }

    /** 提交这一层：相同颜色的矩形只发一次 fill */
    flush(): void {
        const g = this.g;
        for (const key of this.order) {
            const bucket = this.groups.get(key);
            if (!bucket || bucket.rects.length === 0) continue;
            g.fillColor = bucket.color;
            const r = bucket.rects;
            for (let i = 0; i < r.length; i += 4) {
                g.rect(r[i], r[i + 1], r[i + 2], r[i + 3]);
            }
            g.fill();
        }
        this.groups.clear();
        this.order.length = 0;
    }

    /** 分层边界：先落盘再画上层，保证批次先后顺序和视觉遮挡关系一致 */
    layer(): void {
        this.flush();
    }
}

// =====================================================================
// 三、精灵：用字符表拼像素画（一个字符 = 一个纹素）
// =====================================================================

export interface PixelSprite {
    /** 每一行等宽的字符串，'.' 表示透明 */
    rows: readonly string[];
    /** 字符 → 0xRRGGBB */
    palette: Record<string, number>;
}

/** 把精灵画到 (left, top) —— top 是精灵最上面一条纹素的上沿 */
export function drawSprite(pc: PixelCanvas, left: number, top: number, texel: number,
    sprite: PixelSprite, flip = false, alpha = 255): void {
    const rows = sprite.rows;
    const cols = rows[0].length;
    for (let j = 0; j < rows.length; j++) {
        const row = rows[j];
        let i = 0;
        while (i < cols) {
            const ch = row.charAt(i);
            if (ch === '.' || ch === ' ') {
                i++;
                continue;
            }
            let end = i + 1;
            while (end < cols && row.charAt(end) === ch) end++;
            const value = sprite.palette[ch];
            if (value !== undefined) {
                const ci = flip ? cols - end : i;
                pc.rect(left + ci * texel, top - (j + 1) * texel, (end - i) * texel, texel, value, alpha);
            }
            i = end;
        }
    }
}

/** 以 (cx, cy) 为中心画精灵（cy 是精灵中心） */
export function drawSpriteCentered(pc: PixelCanvas, cx: number, cy: number, texel: number,
    sprite: PixelSprite, flip = false, alpha = 255): void {
    const w = sprite.rows[0].length * texel;
    const h = sprite.rows.length * texel;
    drawSprite(pc, Math.round(cx - w / 2), Math.round(cy + h / 2), texel, sprite, flip, alpha);
}

/** 精灵尺寸（像素） */
export function spriteSize(sprite: PixelSprite, texel: number): { w: number; h: number } {
    return { w: sprite.rows[0].length * texel, h: sprite.rows.length * texel };
}

// ---- 主角：兜帽短披风的小跑者（12 纹素宽 × 26 纹素高） ----
// 上半身固定，腿部分 4 帧循环，配合身体起伏就是一段像素跑步动画。
const HERO_HEAD: readonly string[] = [
    '....rrrr....',
    '...rRRRRr...',
    '..rRRRRRRr..',
    '..rRkkkkRr..',
    '..rRkKKkRr..',
    '..rRkekeRr..',
    '..rRkkkkRr..',
    '...rkkkkr...',
    '....ssss....',
    '...sSSSSs...',
    '...bbbbbb...',
    '..Bbbbbbbd..',
    '..Bbbggbbd..',
    '..Bbbbbbbd..',
    '..Bbbbbbbd..',
    '...bbbbbb...',
    '...pppppp...',
    '...pp..pp...',
];

const HERO_LEGS_TOGETHER: readonly string[] = [
    '...pp..pp...',
    '...pp..pp...',
    '...PP..PP...',
    '...pp..pp...',
    '...pp..pp...',
    '...oo..oo...',
    '..ooo..ooo..',
    '............',
];

const HERO_LEGS_APART: readonly string[] = [
    '..pp....pp..',
    '..pp....pp..',
    '..PP....PP..',
    '.pp......pp.',
    '.pp......pp.',
    '.oo......oo.',
    'ooo......ooo',
    '............',
];

const HERO_LEGS_JUMP: readonly string[] = [
    '...pp..pp...',
    '..pp....pp..',
    '..oo....pp..',
    '.ooo.....oo.',
    '............',
    '............',
    '............',
    '............',
];

const HERO_PALETTE: Record<string, number> = {
    r: 0xA33A32, // 兜帽暗面
    R: 0xC4503F, // 兜帽亮面
    k: 0xC79B72, // 皮肤
    K: 0xE3B98D, // 皮肤高光
    e: 0x2A1F1A, // 眼睛
    s: 0xD9433B, // 围巾
    S: 0xEF6A57, // 围巾亮面
    b: 0x2E7D8F, // 上衣
    B: 0x3E9FB0, // 上衣亮面
    d: 0x1F5A68, // 上衣暗面
    g: 0xD9A441, // 腰带
    p: 0x3B4B8C, // 裤子
    P: 0x4E61A8, // 裤子亮面
    o: 0x4A3323, // 靴子
};

// ---- 星币：3 帧旋转（正面 → 侧面 → 竖边），靠换图而不是插值 ----
const COIN_PALETTE: Record<string, number> = { o: GOLD_DEEP, y: 0xFFD24A, w: GOLD_LIGHT };

export const COIN_FRAMES: readonly PixelSprite[] = [
    {
        palette: COIN_PALETTE,
        rows: [
            '............',
            '....oooo....',
            '..ooyyyyoo..',
            '.oyywwyyyyo.',
            '.oywyyyyyyo.',
            '.oyyyyyyyyo.',
            '.oyyyyyyyyo.',
            '.oyyyyyyyyo.',
            '..oyyyyyyo..',
            '....oooo....',
            '............',
            '............',
        ],
    },
    {
        palette: COIN_PALETTE,
        rows: [
            '............',
            '.....oo.....',
            '....oyyo....',
            '...oywyyo...',
            '...oyyyyo...',
            '...oyyyyo...',
            '...oyyyyo...',
            '...oyyyyo...',
            '....oyyo....',
            '.....oo.....',
            '............',
            '............',
        ],
    },
    {
        palette: COIN_PALETTE,
        rows: [
            '............',
            '.....oo.....',
            '.....oo.....',
            '....oyyo....',
            '....oyyo....',
            '....oyyo....',
            '....oyyo....',
            '....oyyo....',
            '.....oo.....',
            '.....oo.....',
            '............',
            '............',
        ],
    },
];

// ---- 宝箱：实验三的奖励（箱盖 / 箱体 / 金搭扣） ----
export const CHEST_SPRITE: PixelSprite = {
    palette: { d: 0x4A3320, w: 0x9C6B38, W: 0xC08A4A, g: GOLD, G: GOLD_LIGHT },
    rows: [
        '..dddddddd..',
        '.dwwwwwwwwd.',
        '.dwWWWWWWwd.',
        '.dwwwwwwwwd.',
        '.dgggGGgggd.',
        '.dgggGGgggd.',
        '.dwwwwwwwwd.',
        '.dwwwwwwwwd.',
        '.dddddddddd.',
        '............',
    ],
};

// ---- 迷宫冒险者：实验三的主角（8 纹素宽 × 11 纹素高） ----
// 上半身固定，只有两条腿换色块，两帧一循环就是走路动画。
const MAZE_HERO_PALETTE: Record<string, number> = {
    r: 0xC44C42, // 帽子
    R: 0x8E3A34, // 帽子暗面
    f: 0xFFE2B4, // 皮肤
    k: 0x2A3040, // 眼睛
    b: 0x3E9FB0, // 上衣亮面
    B: 0x2E7D8F, // 上衣暗面
    g: GOLD,     // 腰带
    p: 0x3B4B8C, // 裤子
    o: 0x4A3323, // 靴子
};

const MAZE_HERO_BODY: readonly string[] = [
    '..rrrr..',
    '.rrrrrr.',
    '.RrrrrR.',
    '..ffff..',
    '..fkfk..',
    '..ffff..',
    '.bbbbbb.',
    'BbbbbbbB',
    '.BBBBBB.',
    '..gggg..',
];

function mazeHeroSprite(legs: readonly string[]): PixelSprite {
    return { rows: MAZE_HERO_BODY.concat(legs), palette: MAZE_HERO_PALETTE };
}

/** 站立（待在原地时用） */
export const MAZE_HERO_IDLE: PixelSprite = mazeHeroSprite(['..p..p..', '..o..o..']);
/** 走路两帧：并腿 / 分腿交替 */
export const MAZE_HERO_WALK: readonly PixelSprite[] = [
    mazeHeroSprite(['..p..p..', '..o..o..']),
    mazeHeroSprite(['.pp..pp.', '.oo..oo.']),
];
/** 冒险者精灵的纹素尺寸（宽 × 高） */
export const MAZE_HERO_SPRITE_COLS = 8;
export const MAZE_HERO_SPRITE_ROWS = 11;

// ---- 木箱：实验二的障碍 1（暗边 + 亮面 + 交叉木条） ----
export const CRATE_SPRITE: PixelSprite = {
    palette: { d: 0x6B4A2A, w: 0x9C8158, W: 0xBCA17A },
    rows: [
        'dddddddddddd',
        'dWWWWWWWWWWd',
        'dwdwwwwwwdwd',
        'dwwdwwwwdwwd',
        'dwwwdwwdwwwd',
        'dwwwwddwwwwd',
        'dwwwwddwwwwd',
        'dwwwdwwdwwwd',
        'dwwdwwwwdwwd',
        'dwdwwwwwwdwd',
        'dwwwwwwwwwwd',
        'dddddddddddd',
    ],
};

// ---- 石刺：实验二的障碍 0 ----
export const SPIKE_SPRITE: PixelSprite = {
    palette: { L: 0xC8CEDC, s: STONE[2], d: 0x545A6E },
    rows: [
        '.....LL.....',
        '....LssL....',
        '....LssL....',
        '...LssssL...',
        '...LssssL...',
        '..LssssssL..',
        '..LssssssL..',
        '.LssssssssL.',
        'LLLLLLLLLLLL',
        'dddddddddddd',
    ],
};

function heroSprite(legs: readonly string[]): PixelSprite {
    return { rows: HERO_HEAD.concat(legs), palette: HERO_PALETTE };
}

/** 4 帧跑步循环（0 / 2 帧并腿，1 / 3 帧分腿，左右交替） */
export const HERO_RUN: readonly PixelSprite[] = [
    heroSprite(HERO_LEGS_TOGETHER),
    heroSprite(HERO_LEGS_APART),
    heroSprite(HERO_LEGS_TOGETHER),
    heroSprite(HERO_LEGS_APART),
];
/** 起跳 / 下落时收腿 */
export const HERO_JUMP: PixelSprite = heroSprite(HERO_LEGS_JUMP);

/** 主角精灵的纹素尺寸（宽 × 高），调用方据此算包围盒 */
export const HERO_SPRITE_COLS = 12;
export const HERO_SPRITE_ROWS = 26;


// =====================================================================
// 四、天空 / 太阳 / 云 / 远山（实验二、实验三共用背景）
// =====================================================================

/**
 * 天空：10 档横向色带 + 色带交界处一格棋盘抖动。
 * 实验一 Sky() 的色带是纯色块，这里用抖动代替渐变，远看更接近 MC 的天空。
 */
export function paintSky(pc: PixelCanvas, left: number, bottom: number, w: number, h: number,
    palette: readonly number[] = SKY, dither = true): void {
    const u = pc.unit;
    const levels = palette.length;
    const bandH = Math.max(u, Math.ceil(h / levels / u) * u);
    let top = bottom + h;
    for (let i = 0; i < levels && top > bottom; i++) {
        const bh = Math.min(bandH, top - bottom);
        const y0 = top - bh;
        pc.rect(left, y0, w, bh, palette[i]);
        if (dither && i + 1 < levels && bh >= u) {
            // 交界处每 4 格点一格下一档颜色，形成 50% 的棋盘过渡
            const step = 4 * u;
            for (let x = left; x < left + w; x += step) {
                const width = Math.min(2 * u, left + w - x);
                if (width > 0) pc.rect(x, y0, width, u, palette[i + 1]);
            }
        }
        top = y0;
    }
    if (top > bottom) pc.rect(left, bottom, w, top - bottom, palette[levels - 1]);
}

/** 方形太阳：两层切角方块 + 外两圈半透明光晕（实验一 Sun() 的方块版） */
export function paintSquareSun(pc: PixelCanvas, cx: number, cy: number, unit: number): void {
    const u = Math.max(2, Math.round(unit));
    const left = Math.round(cx - 5 * u);
    const bottom = Math.round(cy - 5 * u);
    // 光晕用两层低透明度的大方块，代替 radial gradient，边缘依旧是台阶
    pc.octagon(left - 2 * u, bottom - 2 * u, 14 * u, 14 * u, 2 * u, 0xFFF6C4, 45);
    pc.octagon(left - u, bottom - u, 12 * u, 12 * u, u, 0xFFF0A8, 85);
    pc.octagon(left, bottom, 10 * u, 10 * u, u, 0xF8F0B2);
    pc.octagon(left + u, bottom + u, 8 * u, 8 * u, u, 0xFFFCD6);
}

/** 云的行形状：[dx, 行号, 宽度]（行号 0 在最上面） */
const CLOUD_SHAPES: ReadonlyArray<ReadonlyArray<readonly [number, number, number]>> = [
    [[-2, 0, 5], [-5, 1, 10], [-6, 2, 12]],
    [[-1, 0, 4], [-4, 1, 9], [-5, 2, 11]],
    [[-4, 0, 3], [2, 0, 3], [-6, 1, 12], [-4, 2, 9]],
];

/** 方块云：三条横向色块 + 阶梯状轮廓，不做椭圆 */
export function paintCloud(pc: PixelCanvas, cx: number, bottomY: number, unit: number,
    variant: number, alpha = 200): void {
    const u = Math.max(2, Math.round(unit));
    const shape = CLOUD_SHAPES[((variant % CLOUD_SHAPES.length) + CLOUD_SHAPES.length) % CLOUD_SHAPES.length];
    const top = bottomY + 3 * u;
    for (const piece of shape) {
        const dx = piece[0];
        const row = piece[1];
        const width = piece[2];
        const x = snap(cx + dx * u, u);
        const y = top - (row + 1) * u;
        const value = row === 0 ? 0xFFFFFF : 0xF7FBFF;
        pc.rect(x, y, width * u, u, value, alpha);
        if (row === 2) {
            // 云的底面压一档冷色，体积感来自这一条
            pc.rect(x, y, width * u, Math.max(1, Math.round(u / 2)), 0xD4E4F4, alpha);
        }
    }
}

/**
 * 远山：按方块列求山脊高度（量化到 unit），逐列自底向上填充。
 * 相邻列高度差正好是一格，边缘自然是一级级台阶；山体再按 40% / 75% 切三档色阶。
 * 与实验一 pixel::MountainRange 完全同一套算法，只是换成了 y 轴向上的坐标系。
 */
export function paintMountainRange(pc: PixelCanvas, left: number, right: number,
    baseY: number, bottomY: number, unit: number, amplitude: number, offset: number, seed: number,
    body: number, light: number, shade: number, dark: number): void {
    const u = Math.max(2, Math.round(unit));
    const amp = Math.max(u, amplitude);
    const phase1 = rand01(1, 1, seed);
    const phase2 = rand01(2, 3, seed);
    const tri = (v: number): number => {
        const f = v - Math.floor(v);
        return 1 - Math.abs(2 * f - 1);
    };
    const startX = Math.floor(left / u) * u;
    for (let x = startX; x < right; x += u) {
        const t = (x + offset) / 1200;
        const ridge = 0.45 * tri(t * 3.1 + phase1)
            + 0.35 * tri(t * 6.7 + phase2)
            + 0.20 * tri(t * 11.3 + phase1 * 0.5);
        const blocks = Math.max(1, Math.round(((0.30 + ridge * 0.70) * amp) / u));
        const topY = baseY + blocks * u;
        const height = topY - bottomY;
        const h1 = topY - Math.max(u, Math.round((height * 0.40) / u) * u);
        const h2 = topY - Math.max(2 * u, Math.round((height * 0.75) / u) * u);
        const x1 = Math.min(x + u, right);
        const cw = x1 - x;

        pc.rect(x, h1, cw, topY - h1, body);
        pc.rect(x, h2, cw, h1 - h2, shade);
        pc.rect(x, bottomY, cw, h2 - bottomY, dark);
        // 两档色阶交界处按列奇偶交错一格，交界线就不会是笔直的一条硬边
        if (((x / u) & 1) === 0) {
            pc.rect(x, h1 - u, cw, u, shade);
            pc.rect(x, h2 - u, cw, u, dark);
        }
        // 山脊顶端压一档高光，再随机点几块暗色颗粒当岩石
        pc.rect(x, topY - u, cw, u, light);
        if ((hash(x / u, 7, seed) & 3) === 0) {
            pc.rect(x, topY - 3 * u, cw, u, dark);
        }
        const rows = Math.max(1, Math.round(height / u));
        const gx = x / u;
        // 岩石颗粒：只在一半的列上点 1~2 块，密度降下来更像山体而不是麻点
        if ((hash(gx, 11, seed) & 1) === 0) {
            const grain = 3 + (hash(gx, 17, seed) % Math.max(1, rows - 3));
            const gy = topY - (grain + 1) * u;
            if (gy > bottomY + u) {
                pc.rect(x, gy, cw, u, (hash(gx, 19, seed) & 1) === 0 ? dark : shade);
            }
            if ((hash(gx, 23, seed) & 3) === 0 && grain > 4) {
                pc.rect(x, topY - (grain - 1) * u, cw, u, dark);
            }
        }
    }
}


// =====================================================================
// 五、地形材质：实验二的横版地面列 / 实验三的顶视墙地砖
// =====================================================================

/** 实验二的地面类型，与 HeroRun 的 terrainMap 第一位一一对应 */
export const TILE_GRASS = 0;
export const TILE_ROCK = 1;
export const TILE_SAND = 2;
export const TILE_PIT = 3;

/**
 * 石砖面：每行两块石头 + 1px 砖缝，砖块按哈希取 4 档灰度。
 * 实验一的 StoneTex 立面就是这个思路，这里补了一条顶面高光。
 */
export function paintStoneBlocks(pc: PixelCanvas, x: number, bottom: number, w: number, h: number,
    seed: number, brightness = 1, maxRows = 64): void {
    const u = pc.unit;
    if (w <= 0 || h <= 0) return;
    const cw = Math.max(2 * u, Math.round(w / 2 / u) * u);
    const ch = Math.max(2 * u, Math.round((cw * 0.62) / u) * u);
    pc.rect(x, bottom, w, h, dim(0x585858, brightness));
    let row = 0;
    for (let cy = bottom; cy < bottom + h && row < maxRows; cy += ch, row++) {
        const offset = (row & 1) === 0 ? 0 : Math.round(cw / 2 / u) * u;
        for (let cx = x - cw + offset; cx < x + w; cx += cw) {
            const sx = Math.max(x, cx + 1);
            const ex = Math.min(x + w, cx + cw);
            const sy = Math.max(bottom, cy + 1);
            const ey = Math.min(bottom + h, cy + ch);
            if (ex - sx < 2 || ey - sy < 2) continue;
            const s = hash(Math.round(cx / u), Math.round(cy / u), seed);
            pc.rect(sx, sy, ex - sx, ey - sy, dim(STONE[s % STONE.length], brightness));
            pc.rect(sx, ey - 1, ex - sx, 1, dim(0xB6B6B6, brightness));
            if ((s & 3) === 0) {
                const cw2 = Math.min(3, ex - sx - 4);
                if (cw2 > 0) pc.rect(sx + 2, sy + 2, cw2, 2, dim(0x6A6A6A, brightness));
            }
        }
    }
}

/**
 * 实验二的横版地面列：从 bottomY 铺到 topY（topY 就是玩家站的那条线）。
 * 草/沙/岩三种材质各有一套色表，最上面一层都是实验一的同款"顶面"色阶。
 */
export function paintSideColumn(pc: PixelCanvas, x: number, bottomY: number, w: number,
    topY: number, kind: number, seed: number): void {
    const u = pc.unit;
    const h = topY - bottomY;
    if (h <= 0) return;
    const cols = Math.max(1, Math.round(w / u));
    const rowsTotal = Math.max(1, Math.round(h / u));

    if (kind === TILE_GRASS) {
        pc.rect(x, bottomY, w, h, DIRT[0]);
        // 整面粗颗粒：3 格一采样，既有噪点质感又不会堆出上万个矩形
        pc.noiseCoarse(x, bottomY, w, h, seed, DIRT, 3);
        // 三条横向层理，越往下越暗，看起来像压实的土层
        for (let i = 1; i <= 3; i++) {
            const y = topY - Math.round((h * i) / 4 / u) * u;
            if (y > bottomY + u) pc.rect(x, y, w, u, DIRT[3]);
        }
        // 碎石：全高撒 10 块 1~2 格宽的小石头
        for (let k = 0; k < 10; k++) {
            const px = x + (hash(k, 11, seed) % cols) * u;
            const range = Math.max(1, rowsTotal - 2);
            const py = bottomY + u + (hash(k, 12, seed) % range) * u;
            const sw = Math.min((1 + (hash(k, 13, seed) & 1)) * u, x + w - px);
            pc.rect(px, py, sw, u, (k & 1) === 0 ? DIRT[1] : DIRT[2]);
        }
        // 草皮：下沿按格锯齿，深度 3~5 纹素
        for (let i = 0; i < cols; i++) {
            const depth = 3 + (hash(i, 5, seed) % 3);
            const value = GRASS_TOP[hash(i, 6, seed) % GRASS_TOP.length];
            pc.rect(x + i * u, topY - depth * u, u, depth * u, value);
            pc.rect(x + i * u, topY - depth * u, u, u, GRASS_DARK);
        }
        pc.rect(x, topY - u, w, u, 0x93C45A);
        return;
    }

    if (kind === TILE_ROCK) {
        // 整根立柱都是石砖，避免"上半截砖、下半截纯灰"的断层
        paintStoneBlocks(pc, x, bottomY, w, h, seed, 1, 64);
        pc.rect(x, topY - 2 * u, w, u, STONE[2]);
        pc.rect(x, topY - u, w, u, 0xC8C8C8);
        return;
    }

    if (kind === TILE_SAND) {
        pc.rect(x, bottomY, w, h, SAND[3]);
        pc.noiseCoarse(x, bottomY, w, h, seed, SAND, 3);
        // 风蚀层理：三条浅色横线
        for (let i = 1; i <= 3; i++) {
            const y = topY - Math.round((h * i) / 4 / u) * u;
            if (y > bottomY + u) pc.rect(x, y, w, u, SAND[2]);
        }
        pc.rect(x, topY - 2 * u, w, u, SAND[2]);
        pc.rect(x, topY - u, w, u, 0xEBDFB2);
        return;
    }

    paintPitColumn(pc, x, bottomY, w, topY, seed);
}

/** 深坑：几乎是黑的竖井 + 几层横向层理 + 底部余烬 */
export function paintPitColumn(pc: PixelCanvas, x: number, bottomY: number, w: number,
    topY: number, seed: number): void {
    const u = pc.unit;
    const h = topY - bottomY;
    if (h <= 0) return;
    pc.rect(x, bottomY, w, h, 0x141320);
    // 洞壁层理：越往下越暗
    for (let i = 0; i < 4; i++) {
        const y = topY - (6 + i * 7) * u;
        if (y - 2 * u <= bottomY) break;
        pc.rect(x, y, w, 2 * u, i === 0 ? 0x2A2233 : 0x1D1828);
        for (let bx = x; bx < x + w; bx += 4 * u) {
            const width = Math.min(2 * u, x + w - bx);
            pc.rect(bx, y - u, width, u, 0x2A2233);
        }
    }
    // 底部余烬：两点暖色，暗示下面还有东西
    const emberY = bottomY + Math.max(4, Math.round(h * 0.18));
    pc.rect(x + 2 * u, emberY, 3 * u, u, 0x6B2A24);
    pc.rect(x + 7 * u, emberY + 2 * u, 2 * u, u, EMBER);
    // 洞口边沿压暗，制造"往下看"的深度
    pc.rect(x, topY - 2 * u, w, 2 * u, 0x0C0B14);
    pc.rect(x, topY - 3 * u, 2 * u, u, 0x241E33);
    pc.rect(x + w - 2 * u, topY - 3 * u, 2 * u, u, 0x241E33);
}

/**
 * 带锯齿的旋转锯片：两级台阶的钢轮盘 + 8 个连在轮缘上的齿。
 * 齿贴着轮缘画（有重叠），转动时不会散成孤立的小点；高光和轴心不跟着转。
 */
export function paintSaw(pc: PixelCanvas, cx: number, cy: number, radius: number,
    texel: number, phase: number): void {
    const u = Math.max(1, Math.round(texel));
    const r = Math.max(4 * u, radius);
    const outer = Math.max(2 * u, Math.round((r * 0.78) / u) * u);
    for (let i = 0; i < 8; i++) {
        const a = phase + (i * Math.PI) / 4;
        const tx = snap(cx + Math.cos(a) * (outer + u * 0.5), u);
        const ty = snap(cy + Math.sin(a) * (outer + u * 0.5), u);
        pc.rect(tx - u, ty - u, 2 * u, 2 * u, 0x7E879E);
        pc.rect(tx - u, ty, u, u, 0xA6B0C6);
    }
    pc.octagon(cx - outer, cy - outer, outer * 2, outer * 2, Math.max(u, Math.round(outer / 2)), 0x7E879E);
    const inner = Math.max(2 * u, Math.round((outer * 0.74) / u) * u);
    pc.octagon(cx - inner, cy - inner, inner * 2, inner * 2, Math.max(u, Math.round(inner / 2)), 0xA6B0C6);
    // 左上受光 / 右下背光，只在轮盘上，和齿的转动无关
    pc.rect(cx - inner, cy + inner - u, u, u, 0xC8CEDC);
    pc.rect(cx - inner + u, cy + inner - 2 * u, u, u, 0xC8CEDC);
    pc.rect(cx + inner - u, cy - inner, u, u, 0x5E6478);
    const hub = Math.max(u, Math.round((outer * 0.3) / u) * u);
    pc.rect(cx - hub, cy - hub, hub * 2, hub * 2, 0x3C4258);
    pc.rect(cx - hub, cy + hub - u, hub * 2, u, 0x2A2F42);
    pc.rect(cx - hub, cy - hub, u, u, GOLD);
    pc.rect(cx + hub - u, cy + hub - u, u, u, GOLD_DEEP);
}

/**
 * 实验三的墙体：顶视的石头立方体。
 * 外圈一圈暗色当墙脚阴影，中间是石砖面，左 / 上亮边、右 / 下暗边。
 */
export function paintWallBlock(pc: PixelCanvas, x: number, bottomY: number, w: number, h: number,
    seed: number): void {
    if (w <= 2 || h <= 2) return;
    const inset = Math.max(1, Math.round(Math.min(w, h) * 0.08));
    pc.rect(x, bottomY, w, h, 0x3A3A3A);
    paintStoneBlocks(pc, x + inset, bottomY + inset * 2, w - 2 * inset, h - 3 * inset, seed, 1, 2);
    pc.rect(x + inset, bottomY + h - inset - 1, w - 2 * inset, 1, 0xC0C0C0);
    pc.rect(x + inset, bottomY + inset * 2, 1, h - 3 * inset, 0xB0B0B0);
    pc.rect(x + w - inset - 1, bottomY + inset * 2, 1, h - 3 * inset, 0x4A4A4A);
    pc.rect(x + inset, bottomY + inset, w - 2 * inset, 1, 0x2E2E2E);
}

/** 实验三的地板：沙子（或密室暗红石）方块 + 沙粒 + 1px 格子缝 */
export function paintFloorCell(pc: PixelCanvas, x: number, bottomY: number, w: number, h: number,
    seed: number, sealed: boolean, checker: boolean): void {
    const u = pc.unit;
    if (w <= 0 || h <= 0) return;
    const base = sealed
        ? (checker ? 0x6B3A46 : 0x5F3340)
        : (checker ? SAND[1] : SAND[3]);
    pc.rect(x, bottomY, w, h, base);
    const cols = Math.max(1, Math.round(w / u));
    const rows = Math.max(1, Math.round(h / u));
    const grain = sealed ? [0x7E4652, 0x5A2E3A, 0x8C4A56] : [SAND[0], SAND[2], SAND[3]];
    for (let k = 0; k < 5; k++) {
        const px = x + (hash(k, 1, seed) % cols) * u;
        const py = bottomY + (hash(k, 2, seed) % rows) * u;
        pc.rect(px, py, u, u, grain[hash(k, 3, seed) % grain.length]);
    }
    // 格子缝：1px 暗线，把地板切成一块块
    pc.rect(x, bottomY, w, 1, sealed ? 0x40202A : 0xB9A472);
    pc.rect(x, bottomY, 1, h, sealed ? 0x40202A : 0xB9A472);
    if (sealed) {
        // 密室：用方块拼一个叉，提醒"这一格走不进去"
        const size = Math.max(2, Math.round((Math.min(w, h) * 0.08) / u) * u);
        pc.stairLine(x + w * 0.3, bottomY + h * 0.3, x + w * 0.7, bottomY + h * 0.7, size, size + 2, 0x3A1A24, 210);
        pc.stairLine(x + w * 0.3, bottomY + h * 0.7, x + w * 0.7, bottomY + h * 0.3, size, size + 2, 0x3A1A24, 210);
        pc.stairLine(x + w * 0.3, bottomY + h * 0.3, x + w * 0.7, bottomY + h * 0.7, size, size, 0xE06878, 230);
        pc.stairLine(x + w * 0.3, bottomY + h * 0.7, x + w * 0.7, bottomY + h * 0.3, size, size, 0xE06878, 230);
    }
}


