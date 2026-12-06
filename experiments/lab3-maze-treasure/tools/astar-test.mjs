#!/usr/bin/env node
/**
 * MazeMap / AStar 自检脚本（不依赖 Cocos Creator，直接用 Node 运行）。
 *
 * 用法:
 *   node tools/astar-test.mjs           # 跑断言
 *   node tools/astar-test.mjs --dump    # 额外把地图导出到 tools/out/
 *
 * 原理：Node 22+ 可以直接执行 TypeScript（类型擦除），所以把 assets/scripts 下的
 * 两个 .ts 复制成临时目录里的 .mts，并把相对 import 补上扩展名后动态 import。
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const scriptsDir = path.join(here, '..', 'assets', 'scripts');
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lab3-astar-'));

function stage(name) {
    const src = fs.readFileSync(path.join(scriptsDir, `${name}.ts`), 'utf8');
    // Node 的 ESM 解析要求写明扩展名：'./MazeMap' -> './MazeMap.mts'
    const code = src.replace(/from '\.\/([A-Za-z0-9_]+)'/g, "from './$1.mts'");
    const dst = path.join(tmpDir, `${name}.mts`);
    fs.writeFileSync(dst, code);
    return dst;
}

const mazeMod = await import(pathToFileURL(stage('MazeMap')).href);
const { MazeMap, MAP_WIDTH, MAP_HEIGHT, TILE_FLOOR, UNIT } = mazeMod;
const { AStar } = await import(pathToFileURL(stage('AStar')).href);

let checks = 0;
let failures = 0;
function ok(cond, label) {
    checks++;
    if (cond) {
        console.log(`  [PASS] ${label}`);
    } else {
        failures++;
        console.log(`  [FAIL] ${label}`);
    }
}

const DIRS8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
const DIRS4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];

/** 参照算法：Dijkstra 求最短代价，用来验证 A* 的结果是最优解 */
function dijkstraCost(maze, origin, dest, diagonal, cornerCheck) {
    const dirs = diagonal ? DIRS8 : DIRS4;
    const key = (x, y) => x * 1000 + y;
    const best = new Map([[key(origin.x, origin.y), 0]]);
    const done = new Set();
    const frontier = [{ x: origin.x, y: origin.y, d: 0 }];
    while (frontier.length > 0) {
        frontier.sort((a, b) => a.d - b.d);
        const cur = frontier.shift();
        const ck = key(cur.x, cur.y);
        if (done.has(ck)) continue;
        done.add(ck);
        if (cur.x === dest.x && cur.y === dest.y) return cur.d;
        for (let i = 0; i < dirs.length; i++) {
            const dx = dirs[i][0];
            const dy = dirs[i][1];
            const nx = cur.x + dx;
            const ny = cur.y + dy;
            if (!maze.inBounds(nx, ny) || maze.isWall(nx, ny)) continue;
            const diag = dx !== 0 && dy !== 0;
            if (diag && cornerCheck && (maze.isWall(cur.x + dx, cur.y) || maze.isWall(cur.x, cur.y + dy))) continue;
            const nd = cur.d + (diag ? 1.4 : 1);
            const nk = key(nx, ny);
            if (best.has(nk) && best.get(nk) <= nd) continue;
            best.set(nk, nd);
            frontier.push({ x: nx, y: ny, d: nd });
        }
    }
    return Infinity;
}

/** 校验路径合法性，返回错误描述或 null */
function validatePath(maze, result, origin, dest, diagonal, cornerCheck) {
    const p = result.path;
    if (!result.success || p.length === 0) return '搜索失败但目标本应可达';
    if (p[0].x !== origin.x || p[0].y !== origin.y) return '路径首格不是起点';
    const last = p[p.length - 1];
    if (last.x !== dest.x || last.y !== dest.y) return '路径末格不是终点';
    let manual = 0;
    for (let i = 1; i < p.length; i++) {
        const a = p[i - 1];
        const b = p[i];
        if (maze.isWall(b.x, b.y)) return `路径穿过墙体 (${b.x},${b.y})`;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1 || (dx === 0 && dy === 0)) return `第 ${i} 步不是相邻格`;
        if (dx !== 0 && dy !== 0) {
            if (!diagonal) return `第 ${i} 步在四方向模式下斜走`;
            if (cornerCheck && (maze.isWall(a.x + dx, a.y) || maze.isWall(a.x, a.y + dy))) {
                return `第 ${i} 步贴着墙角斜穿`;
            }
            manual += 1.4 * UNIT;
        } else {
            manual += UNIT;
        }
    }
    if (Math.abs(manual - result.stats.cost) > 1e-6) {
        return `路径代价与统计值不一致（${manual} vs ${result.stats.cost}）`;
    }
    return null;
}


// =====================================================================
// 正式测试
// =====================================================================
const SEED = 20261029;
console.log(`迷宫尺寸 ${MAP_WIDTH} × ${MAP_HEIGHT}，每格 ${UNIT} px，seed = ${SEED}\n`);

console.log('1) 迷宫生成');
const maze = new MazeMap(SEED);
const again = new MazeMap(SEED);
ok(maze.toAscii().join('\n') === again.toAscii().join('\n'), '同一 seed 生成的迷宫完全一致（可复现）');
const other = new MazeMap(SEED + 1);
ok(other.toAscii().join('\n') !== maze.toAscii().join('\n'), '不同 seed 生成不同的迷宫');
ok(!maze.isWall(0, 0), '起点 (0,0) 是地面');
let floorCount = 0;
for (let x = 0; x < MAP_WIDTH; x++) {
    for (let y = 0; y < MAP_HEIGHT; y++) if (maze.tiles[x][y] === TILE_FLOOR) floorCount++;
}
ok(floorCount > 200, `地面格数量 = ${floorCount}`);
ok(maze.tiles.length === MAP_WIDTH && maze.tiles[0].length === MAP_HEIGHT, '二维数组尺寸与 MAP_WIDTH / MAP_HEIGHT 一致');
const ascii = maze.toAscii();
ok(ascii.length === MAP_HEIGHT && ascii[0].length === MAP_WIDTH, 'toAscii() 输出尺寸正确');
const tmx = maze.toTmx();
ok(tmx.includes('width="30" height="20"') && tmx.includes('name="mainLayer"'), 'toTmx() 生成 30×20 的 mainLayer 图层');

console.log('\n2) 连通性与封闭密室');
const reach = maze.reachableFrom(0, 0);
const isolated = [];
for (let x = 0; x < MAP_WIDTH; x++) {
    for (let y = 0; y < MAP_HEIGHT; y++) {
        if (maze.tiles[x][y] !== TILE_FLOOR) continue;
        if (!reach[x][y] && !maze.inSealedRoom(x, y)) isolated.push(`(${x},${y})`);
    }
}
ok(isolated.length === 0, `除密室外所有地面都从起点可达${isolated.length ? '：' + isolated.join(' ') : ''}`);
ok(maze.sealedRooms.length >= 1, `生成了 ${maze.sealedRooms.length} 个封闭密室`);
let sealedCells = 0;
let sealedUnreachable = true;
for (let x = 0; x < MAP_WIDTH; x++) {
    for (let y = 0; y < MAP_HEIGHT; y++) {
        if (!maze.inSealedRoom(x, y)) continue;
        if (maze.tiles[x][y] !== TILE_FLOOR) continue;
        sealedCells++;
        if (reach[x][y]) sealedUnreachable = false;
    }
}
ok(sealedCells > 0 && sealedUnreachable, `密室内部 ${sealedCells} 格可站人但不可达`);

console.log('\n3) A* 八方向：全图逐格验证（含最优性对照 Dijkstra）');
const astar8 = new AStar(UNIT, true, true);
let successCount = 0;
const pathErrors = [];
let costErrors = 0;
let expandedSum = 0;
let octileCostSum = 0;
for (let x = 0; x < MAP_WIDTH; x++) {
    for (let y = 0; y < MAP_HEIGHT; y++) {
        if (maze.tiles[x][y] !== TILE_FLOOR || maze.inSealedRoom(x, y)) continue;
        const origin = { x: 0, y: 0 };
        const dest = { x, y };
        const result = astar8.search(maze, origin, dest);
        const err = validatePath(maze, result, origin, dest, true, true);
        if (err) pathErrors.push(`(${x},${y}) ${err}`);
        const expect = dijkstraCost(maze, origin, dest, true, true) * UNIT;
        if (Math.abs(expect - result.stats.cost) > 1e-6) costErrors++;
        expandedSum += result.stats.expanded;
        octileCostSum += result.stats.cost;
        successCount++;
    }
}
ok(pathErrors.length === 0, `全部 ${successCount} 个可达目标都返回合法路径（起点/终点/不穿墙/不贴角斜穿）${pathErrors.length ? '：' + pathErrors.slice(0, 3).join(' | ') : ''}`);
ok(costErrors === 0, `全部 ${successCount} 条路径的代价与 Dijkstra 最优解一致（不一致 ${costErrors} 条）`);
ok(expandedSum > 0, `搜索过程有扩展节点，平均每次扩展 ${(expandedSum / successCount).toFixed(1)} 个`);

// 对照实验：把 h 换成指导书原版的曼哈顿距离，观察最优性变化
const astar8Manhattan = new AStar(UNIT, true, true, 'manhattan');
let manhattanWorse = 0;
let manhattanCostSum = 0;
for (let x = 0; x < MAP_WIDTH; x++) {
    for (let y = 0; y < MAP_HEIGHT; y++) {
        if (maze.tiles[x][y] !== TILE_FLOOR || maze.inSealedRoom(x, y)) continue;
        const origin = { x: 0, y: 0 };
        const dest = { x, y };
        const r = astar8Manhattan.search(maze, origin, dest);
        manhattanCostSum += r.stats.cost;
        const expect = dijkstraCost(maze, origin, dest, true, true) * UNIT;
        if (Math.abs(expect - r.stats.cost) > 1e-6) manhattanWorse++;
    }
}
ok(octileCostSum <= manhattanCostSum,
    `对照：八方向用曼哈顿 h 时有 ${manhattanWorse} / ${successCount} 条路径偏离最优解（总代价 ${manhattanCostSum.toFixed(1)}，换对角距离后 ${octileCostSum.toFixed(1)}）`);

console.log('\n4) 失败场景');
let sealedSample = null;
for (let x = 0; x < MAP_WIDTH && !sealedSample; x++) {
    for (let y = 0; y < MAP_HEIGHT; y++) {
        if (maze.inSealedRoom(x, y) && maze.tiles[x][y] === TILE_FLOOR) {
            sealedSample = { x, y };
            break;
        }
    }
}
if (sealedSample) {
    const fail = astar8.search(maze, { x: 0, y: 0 }, sealedSample);
    ok(!fail.success && fail.path.length === 0, `密室 (${sealedSample.x},${sealedSample.y}) 寻路失败并返回空路径`);
    ok(fail.stats.expanded > 0, `失败时仍扩展了 ${fail.stats.expanded} 个节点`);
} else {
    ok(false, '没有找到可测试的密室格子');
}
let wallCell = null;
for (let x = 0; x < MAP_WIDTH && !wallCell; x++) {
    for (let y = 0; y < MAP_HEIGHT; y++) {
        if (maze.isWall(x, y)) {
            wallCell = { x, y };
            break;
        }
    }
}
ok(!astar8.search(maze, { x: 0, y: 0 }, wallCell).success, `终点是墙体 (${wallCell.x},${wallCell.y}) 时直接返回失败`);
ok(!astar8.search(maze, { x: 0, y: 0 }, { x: -1, y: 0 }).success, '终点越界时返回失败');

console.log('\n5) A* 四方向（课后思考：四方向 vs 八方向）');
const astar4 = new AStar(UNIT, false, false);
const err4 = [];
let cost4Errors = 0;
let steps8 = 0;
let steps4 = 0;
let count4 = 0;
for (let x = 0; x < MAP_WIDTH; x += 3) {
    for (let y = 0; y < MAP_HEIGHT; y += 3) {
        if (maze.tiles[x][y] !== TILE_FLOOR || maze.inSealedRoom(x, y)) continue;
        const origin = { x: 0, y: 0 };
        const dest = { x, y };
        const r4 = astar4.search(maze, origin, dest);
        const e = validatePath(maze, r4, origin, dest, false, false);
        if (e) err4.push(`(${x},${y}) ${e}`);
        const expect4 = dijkstraCost(maze, origin, dest, false, false) * UNIT;
        if (Math.abs(expect4 - r4.stats.cost) > 1e-6) cost4Errors++;
        const r8 = astar8.search(maze, origin, dest);
        steps4 += r4.path.length;
        steps8 += r8.path.length;
        count4++;
    }
}
ok(err4.length === 0, `四方向抽样 ${count4} 个目标全部合法${err4.length ? '：' + err4.slice(0, 3).join(' | ') : ''}`);
ok(cost4Errors === 0, `四方向代价与 Dijkstra 最优解一致（不一致 ${cost4Errors} 条）`);
ok(steps8 <= steps4, `八方向路径更短：八方向共经过 ${steps8} 格，四方向共经过 ${steps4} 格`);

console.log('\n6) 反复调用与状态重置');
let destFar = { x: 1, y: 1 };
let farDist = -1;
for (let x = 0; x < MAP_WIDTH; x++) {
    for (let y = 0; y < MAP_HEIGHT; y++) {
        if (maze.tiles[x][y] !== TILE_FLOOR || maze.inSealedRoom(x, y)) continue;
        const d = x + y;
        if (d > farDist) {
            farDist = d;
            destFar = { x, y };
        }
    }
}
const first = astar8.search(maze, { x: 0, y: 0 }, destFar);
const second = astar8.search(maze, { x: 0, y: 0 }, destFar);
ok(first.stats.pathLength === second.stats.pathLength && first.stats.expanded === second.stats.expanded,
    `同一个 AStar 实例重复搜索结果一致（路径 ${first.stats.pathLength} 格 / 扩展 ${first.stats.expanded} 个节点）`);
ok(second.closed.length === second.stats.expanded, 'CLOSED 表节点数等于统计的扩展次数，可用于绘制搜索过程');
ok(second.open.length >= 0, `搜索结束后 OPEN 表剩余 ${second.open.length} 个前沿节点`);

if (process.argv.includes('--dump')) {
    const outDir = path.join(here, 'out');
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, `maze-${SEED}.tmx`), tmx, 'utf8');
    fs.writeFileSync(path.join(outDir, `maze-${SEED}.txt`), ascii.join('\n'), 'utf8');
    console.log(`\n已导出 tools/out/maze-${SEED}.tmx 与 maze-${SEED}.txt`);
}

console.log(`\n=========== 结果：${checks - failures} / ${checks} 项通过 ===========`);
fs.rmSync(tmpDir, { recursive: true, force: true });
process.exit(failures === 0 ? 0 : 1);

