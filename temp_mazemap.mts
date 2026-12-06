/**
 * 迷宫地图数据。
 *
 * 对应实验指导书中用 Tiled 编辑器制作的 `superMaze.tmx`：
 *  - 地图尺寸 30 列 × 20 行（与指导书"新建地图"一致），每格 30 像素；
 *  - 只有一个主图层 `mainLayer`，瓦片值 0 = 地面（GID 1），1 = 墙体（GID 2）。
 *
 * 由于课程定制要求"不依赖外部图片/地图文件"，这里用二维数组在运行时生成
 * 与 `.tmx` 完全等价的地图数据；`toTmx()` 可以把当前地图导出成 Tiled 可打开的
 * 地图文件（见 tools/export-tmx.js），方便在编辑器中查看和二次编辑。
 */

export const MAP_WIDTH = 30;
export const MAP_HEIGHT = 20;
export const UNIT = 30;

export const TILE_FLOOR = 0;
export const TILE_WALL = 1;

/** 线性同余随机数发生器：同一个 seed 一定生成同一张迷宫，便于复现与测试。 */
export class Lcg {
    private state: number;

    constructor(seed: number) {
        this.state = (seed >>> 0) || 1;
    }

    /** [0, 1) */
    next(): number {
        this.state = (Math.imul(this.state, 1664525) + 1013904223) >>> 0;
        return this.state / 4294967296;
    }

    /** [0, n) 的整数 */
    nextInt(n: number): number {
        return Math.floor(this.next() * n) % Math.max(1, n);
    }
}

export interface Cell {
    x: number;
    y: number;
}

export interface MapRect {
    x0: number;
    y0: number;
    x1: number;
    y1: number;
}

/**
 * 迷宫地图：二维数组 + 生成算法。
 * 生成顺序与实验步骤对应：铺墙 → 凿通迷宫 → 打通环路 → 起点壁龛
 * → 中央大厅 → 封闭密室（用于演示"无法到达"）。
 */
export class MazeMap {
    readonly width = MAP_WIDTH;
    readonly height = MAP_HEIGHT;

    /** tiles[x][y]，0 地面 / 1 墙体（等价于 Tiled 图层的 GID - 1） */
    tiles: number[][] = [];

    /** 当前迷宫种子 */
    seed = 20261029;

    /** 全封闭的密室（内部为地面但四周是墙），用于演示寻路失败 */
    sealedRooms: MapRect[] = [];

    private rnd = new Lcg(1);

    constructor(seed = 20261029) {
        this.generate(seed);
    }

    generate(seed: number): void {
        this.seed = seed >>> 0;
        this.rnd = new Lcg(this.seed);
        this.sealedRooms = [];

        const width = this.width;
        const height = this.height;
        const tiles: number[][] = [];
        for (let x = 0; x < width; x++) {
            tiles[x] = new Array<number>(height).fill(TILE_WALL);
        }

        // ---- 1. 奇数坐标的格子作为迷宫单元 ----
        const cellCols: number[] = [];
        const cellRows: number[] = [];
        for (let x = 1; x <= width - 2; x += 2) cellCols.push(x);
        for (let y = 1; y <= height - 2; y += 2) cellRows.push(y);

        const visited: boolean[][] = [];
        for (let i = 0; i < cellCols.length; i++) {
            visited[i] = new Array<boolean>(cellRows.length).fill(false);
        }

        // ---- 2. 递归回溯（显式栈）凿通迷宫 ----
        const startCol = 0;
        const startRow = 0;
        const stack: number[][] = [[startCol, startRow]];
        visited[startCol][startRow] = true;
        tiles[cellCols[startCol]][cellRows[startRow]] = TILE_FLOOR;

        const directions = [[2, 0], [-2, 0], [0, 2], [0, -2]];
        while (stack.length > 0) {
            const cur = stack[stack.length - 1];
            const ci = cur[0];
            const cj = cur[1];
            const shuffled = this.shuffle(directions);
            let advanced = false;
            for (let d = 0; d < shuffled.length; d++) {
                const ni = ci + shuffled[d][0] / 2;
                const nj = cj + shuffled[d][1] / 2;
                if (ni < 0 || nj < 0 || ni >= cellCols.length || nj >= cellRows.length) continue;
                if (visited[ni][nj]) continue;

                // 打通两格之间的墙
                const wallX = cellCols[ci] + shuffled[d][0] / 2;
                const wallY = cellRows[cj] + shuffled[d][1] / 2;
                tiles[wallX][wallY] = TILE_FLOOR;
                tiles[cellCols[ni]][cellRows[nj]] = TILE_FLOOR;

                visited[ni][nj] = true;
                stack.push([ni, nj]);
                advanced = true;
                break;
            }
            if (!advanced) stack.pop();
        }

        // ---- 3. 按概率打通部分墙体，制造多解环路 ----
        for (let y = 1; y < height - 1; y += 2) {
            for (let x = 2; x < width - 1; x += 2) {
                if (tiles[x][y] !== TILE_WALL) continue;
                if (tiles[x - 1][y] !== TILE_FLOOR || tiles[x + 1][y] !== TILE_FLOOR) continue;
                if (this.rnd.next() < 0.12) tiles[x][y] = TILE_FLOOR;
            }
        }
        for (let x = 1; x < width - 1; x += 2) {
            for (let y = 2; y < height - 1; y += 2) {
                if (tiles[x][y] !== TILE_WALL) continue;
                if (tiles[x][y - 1] !== TILE_FLOOR || tiles[x][y + 1] !== TILE_FLOOR) continue;
                if (this.rnd.next() < 0.12) tiles[x][y] = TILE_FLOOR;
            }
        }

        // ---- 4. 左上角壁龛：起点固定为 (0, 0)，与 initMap() 中 m_map[0][0] 对应 ----
        tiles[0][0] = TILE_FLOOR;
        tiles[1][0] = TILE_FLOOR;
        tiles[0][1] = TILE_FLOOR;

        // ---- 5. 中央大厅：给对角移动留出空间 ----
        const hall: MapRect = { x0: 20, y0: 8, x1: 25, y1: 12 };
        for (let x = hall.x0; x <= hall.x1; x++) {
            for (let y = hall.y0; y <= hall.y1; y++) tiles[x][y] = TILE_FLOOR;
        }
        this.carveDoorToReachable(tiles, hall);

        // ---- 6. 封闭密室：内部可站人但四周全是墙，点进去会寻路失败 ----
        this.addSealedRoom(tiles, 6, 14);
        this.addSealedRoom(tiles, 24, 3);

        this.tiles = tiles;
    }

    isWall(x: number, y: number): boolean {
        if (x < 0 || y < 0 || x >= this.width || y >= this.height) return true;
        return this.tiles[x][y] === TILE_WALL;
    }

    inBounds(x: number, y: number): boolean {
        return x >= 0 && y >= 0 && x < this.width && y < this.height;
    }

    /** 所有地面格（包含密室内部） */
    floorCells(): Cell[] {
        const out: Cell[] = [];
        for (let x = 0; x < this.width; x++) {
            for (let y = 0; y < this.height; y++) {
                if (this.tiles[x][y] === TILE_FLOOR) out.push({ x, y });
            }
        }
        return out;
    }

    /** 从 (sx, sy) 出发的四方向可达标记 */
    reachableFrom(sx: number, sy: number): boolean[][] {
        return this.reachableMap(this.tiles, sx, sy);
    }

    inSealedRoom(x: number, y: number): boolean {
        for (let i = 0; i < this.sealedRooms.length; i++) {
            const r = this.sealedRooms[i];
            if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return true;
        }
        return false;
    }

    /** 导出为 Tiled 1.10 可直接打开的 .tmx（CSV 编码图层） */
    toTmx(): string {
        const lines: string[] = [];
        lines.push('<?xml version="1.0" encoding="UTF-8"?>');
        lines.push(`<map version="1.10" tiledversion="1.10.2" orientation="orthogonal" renderorder="right-down" `
            + `width="${this.width}" height="${this.height}" tilewidth="${UNIT}" tileheight="${UNIT}" `
            + 'infinite="0" nextlayerid="2" nextobjectid="1">');
        lines.push(` <tileset firstgid="1" name="maze_tiles" tilewidth="${UNIT}" tileheight="${UNIT}" tilecount="2" columns="2">`);
        lines.push(`  <image source="maze_tiles.png" width="${UNIT * 2}" height="${UNIT}"/>`);
        lines.push(' </tileset>');
        lines.push(` <layer id="1" name="mainLayer" width="${this.width}" height="${this.height}">`);
        lines.push('  <data encoding="csv">');
        for (let y = 0; y < this.height; y++) {
            const row: number[] = [];
            for (let x = 0; x < this.width; x++) {
                row.push(this.tiles[x][y] === TILE_WALL ? 2 : 1);
            }
            const comma = y === this.height - 1 ? '' : ',';
            lines.push(row.join(',') + comma);
        }
        lines.push('</data>');
        lines.push(' </layer>');
        lines.push('</map>');
        return lines.join('\n');
    }

    /** 生成文本版地图，便于在终端/报告里对比 */
    toAscii(): string[] {
        const out: string[] = [];
        for (let y = 0; y < this.height; y++) {
            let line = '';
            for (let x = 0; x < this.width; x++) {
                line += this.tiles[x][y] === TILE_WALL ? '#' : '.';
            }
            out.push(line);
        }
        return out;
    }

    // =====================================================================
    // 内部工具
    // =====================================================================
    private shuffle<T>(src: T[]): T[] {
        const arr = src.slice();
        for (let i = arr.length - 1; i > 0; i--) {
            const j = this.rnd.nextInt(i + 1);
            const tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
        }
        return arr;
    }

    /** 从大厅边界向左凿一条通道，直到接上已有可达区域 */
    private carveDoorToReachable(tiles: number[][], hall: MapRect): void {
        const reach = this.reachableMap(tiles, 0, 0);
        const midY = Math.floor((hall.y0 + hall.y1) / 2);
        for (let x = hall.x0 - 1; x >= 1; x--) {
            if (reach[x][midY]) return;
            tiles[x][midY] = TILE_FLOOR;
        }
    }

    private reachableMap(tiles: number[][], sx: number, sy: number): boolean[][] {
        const seen: boolean[][] = [];
        for (let x = 0; x < this.width; x++) {
            seen[x] = new Array<boolean>(this.height).fill(false);
        }
        if (tiles[sx][sy] === TILE_WALL) return seen;

        const queue: number[][] = [[sx, sy]];
        seen[sx][sy] = true;
        const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        while (queue.length > 0) {
            const cur = queue.shift() as number[];
            for (let i = 0; i < steps.length; i++) {
                const nx = cur[0] + steps[i][0];
                const ny = cur[1] + steps[i][1];
                if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height) continue;
                if (seen[nx][ny] || tiles[nx][ny] === TILE_WALL) continue;
                seen[nx][ny] = true;
                queue.push([nx, ny]);
            }
        }
        return seen;
    }

    /**
     * 生成一个"密室"：找一段死胡同 T-U-V（T 只有 1 个邻居、U 只有 2 个邻居），
     * 把 V 砌成墙，于是 T、U 两格仍然可以站人，但被彻底封死，A* 永远找不到通路。
     * 因为被切断的只是死胡同本身，迷宫其余部分不受影响，所以一定能通过连通性校验。
     */
    private addSealedRoom(tiles: number[][], preferredX: number, preferredY: number): void {
        const stubs: number[][] = [];
        for (let x = 0; x < this.width; x++) {
            for (let y = 0; y < this.height; y++) {
                if (tiles[x][y] !== TILE_FLOOR) continue;
                if (this.inSealedRoom(x, y)) continue;
                // 起点壁龛附近不封，避免一开局就被关起来
                if (x <= 2 && y <= 2) continue;
                const link = this.corridorStub(tiles, x, y);
                if (link) stubs.push([x, y, link[0], link[1], link[2], link[3]]);
            }
        }
        stubs.sort((a, b) => {
            const da = Math.abs(a[0] - preferredX) + Math.abs(a[1] - preferredY);
            const db = Math.abs(b[0] - preferredX) + Math.abs(b[1] - preferredY);
            return da - db;
        });

        for (let c = 0; c < stubs.length; c++) {
            const tx = stubs[c][0];
            const ty = stubs[c][1];
            const ux = stubs[c][2];
            const uy = stubs[c][3];
            const vx = stubs[c][4];
            const vy = stubs[c][5];

            // 把 V 砌成墙，T、U 两格成为封闭密室
            const trial: number[][] = tiles.map((col) => col.slice());
            trial[vx][vy] = TILE_WALL;

            // 除密室两格外，其余地面必须仍可从起点走到
            const reach = this.reachableMap(trial, 0, 0);
            let connected = true;
            for (let x = 0; x < this.width && connected; x++) {
                for (let y = 0; y < this.height; y++) {
                    if (trial[x][y] === TILE_WALL) continue;
                    if ((x === tx && y === ty) || (x === ux && y === uy)) continue;
                    if (this.inSealedRoom(x, y)) continue;
                    if (!reach[x][y]) {
                        connected = false;
                        break;
                    }
                }
            }
            if (!connected) continue;

            for (let x = 0; x < this.width; x++) {
                for (let y = 0; y < this.height; y++) tiles[x][y] = trial[x][y];
            }
            this.sealedRooms.push({
                x0: Math.min(tx, ux),
                y0: Math.min(ty, uy),
                x1: Math.max(tx, ux),
                y1: Math.max(ty, uy),
            });
            return;
        }
    }

    /**
     * 判断 (x, y) 是否是"死胡同尽头 + 唯一的邻居 + 邻居的另一个邻居"这样的三段结构。
     * 满足则返回 [U.x, U.y, V.x, V.y]（U 为邻居，V 为要砌墙的那格），否则返回 null。
     */
    private corridorStub(tiles: number[][], x: number, y: number): number[] | null {
        const nbrs = this.floorNeighbors(tiles, x, y);
        if (nbrs.length !== 1) return null;
        const u = nbrs[0];
        const uNbrs = this.floorNeighbors(tiles, u.x, u.y);
        if (uNbrs.length !== 2) return null;
        const v = uNbrs[0].x === x && uNbrs[0].y === y ? uNbrs[1] : uNbrs[0];
        if (this.inSealedRoom(u.x, u.y) || this.inSealedRoom(v.x, v.y)) return null;
        return [u.x, u.y, v.x, v.y];
    }

    private floorNeighbors(tiles: number[][], x: number, y: number): Cell[] {
        const out: Cell[] = [];
        const steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
        for (let i = 0; i < steps.length; i++) {
            const nx = x + steps[i][0];
            const ny = y + steps[i][1];
            if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height) continue;
            if (tiles[nx][ny] === TILE_FLOOR) out.push({ x: nx, y: ny });
        }
        return out;
    }
}
