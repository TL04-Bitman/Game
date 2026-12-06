import { MazeMap, UNIT } from './MazeMap';
import type { Cell } from './MazeMap';

/**
 * 节点状态，对应指导书 mapNode::status：
 * NOT_ACCESS / ACCESS / ORIGIN / DESTINATION / IN_OPENLIST / IN_CLOSEDLIST。
 * 这里用 const 对象 + 字面量联合类型，既保留可读性，又便于用 Node 直接跑单元测试。
 */
export const NodeStatus = {
    NotAccess: 0,
    Access: 1,
    Origin: 2,
    Destination: 3,
    InOpenList: 4,
    InClosedList: 5,
} as const;

export type NodeStatusValue = typeof NodeStatus[keyof typeof NodeStatus];

/** 迷宫中的一个节点（瓦片）。 */
export interface MapNode {
    status: NodeStatusValue;
    x: number;
    y: number;
    /** g 值：从起点走到该点的代价（按像素计） */
    gValue: number;
    /** h 值：到终点的曼哈顿距离估值（按像素计） */
    hValue: number;
    /** f = g + h */
    fValue: number;
    parent: MapNode | null;
}

export interface SearchStats {
    /** 进入 CLOSED 表的节点数量（即 A* 实际扩展的节点数） */
    expanded: number;
    /** OPEN 表出现过的最大长度 */
    maxOpen: number;
    /** 成功时路径总代价（像素） */
    cost: number;
    /** 路径经过的格子数 */
    pathLength: number;
    /** 搜索耗时（毫秒） */
    elapsedMs: number;
}

export interface SearchResult {
    success: boolean;
    /** 从起点到终点的格子序列（含首尾） */
    path: Cell[];
    /** 进入 CLOSED 表的节点，按扩展顺序排列（用于绘制搜索过程） */
    closed: Cell[];
    /** 搜索结束时仍留在 OPEN 表里的节点（前沿） */
    open: Cell[];
    stats: SearchStats;
}

/** 8 个相邻方向，顺序与指导书 neighborDirection 一致 */
const NEIGHBOR_8: number[][] = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
/** 4 个相邻方向（课后思考：四方向与八方向寻路的差异） */
const NEIGHBOR_4: number[][] = [[-1, 0], [1, 0], [0, -1], [0, 1]];

const DIAGONAL_RATIO = 1.4;

/**
 * 估价函数类型：
 *  - `manhattan`：指导书原版的曼哈顿距离 (dx + dy)，只在四方向移动时不会高估；
 *  - `octile`：对角距离 max(dx,dy) + 0.4 * min(dx,dy)，与"直走 1 / 斜走 1.4"的代价完全匹配。
 */
export type HeuristicKind = 'manhattan' | 'octile';

/**
 * A* 寻路。
 *
 * 与指导书 C++ 版本的对应关系：
 *  - `calculateValues()`      → 计算 g / h / f
 *  - `ifChangeParent()`       → OPEN 表中的节点发现更短路径时改父节点
 *  - `checkNeighboringNodes()`→ 检查 8 个相邻节点
 *  - `aStar()`                → 主循环：取 OPEN 表首节点 → 移入 CLOSED 表 → 扩展邻居
 *
 * 与指导书的两点差异（报告中已说明）：
 *  1. OPEN 表用按 f 升序维护的数组代替链表（取 `openList[0]` 即最优节点），
 *     f 相同时优先 h 更小的节点，减少扩展次数；
 *  2. 八方向移动时禁止"贴墙角斜穿"，避免路径从两堵墙的夹角挤过去。
 */
export class AStar {
    /** 单位格边长（像素），与指导书 UNIT 一致，用于 g/h 的量纲 */
    unit: number;
    /** 是否允许八方向移动 */
    allowDiagonal: boolean;
    /** 八方向时是否检查墙角 */
    cornerCheck: boolean;
    /** 估价函数类型 */
    heuristicKind: HeuristicKind;

    map: MapNode[][] = [];
    openList: MapNode[] = [];
    closedList: MapNode[] = [];

    private width = 0;
    private height = 0;

    constructor(unit = UNIT, allowDiagonal = true, cornerCheck = true, heuristicKind?: HeuristicKind) {
        this.unit = unit;
        this.allowDiagonal = allowDiagonal;
        this.cornerCheck = cornerCheck;
        // 八方向默认用对角距离，四方向默认用曼哈顿距离（两者都是"不高估"的估价）
        this.heuristicKind = heuristicKind ?? (allowDiagonal ? 'octile' : 'manhattan');
    }

    /** 根据迷宫生成节点数组（墙体 = NOT_ACCESS）。换地图后必须重新调用。 */
    initMap(maze: MazeMap): void {
        this.width = maze.width;
        this.height = maze.height;
        this.map = [];
        for (let x = 0; x < this.width; x++) {
            const column: MapNode[] = [];
            for (let y = 0; y < this.height; y++) {
                column.push({
                    status: maze.isWall(x, y) ? NodeStatus.NotAccess : NodeStatus.Access,
                    x,
                    y,
                    gValue: 0,
                    hValue: 0,
                    fValue: 0,
                    parent: null,
                });
            }
            this.map.push(column);
        }
        this.openList = [];
        this.closedList = [];
    }

    /** 把上一次搜索留下的状态恢复成 ACCESS（对应指导书 update() 中的重置），墙体保持不变。 */
    resetStatus(): void {
        for (let x = 0; x < this.map.length; x++) {
            for (let y = 0; y < this.map[x].length; y++) {
                const node = this.map[x][y];
                if (node.status === NodeStatus.NotAccess) continue;
                node.status = NodeStatus.Access;
                node.gValue = 0;
                node.hValue = 0;
                node.fValue = 0;
                node.parent = null;
            }
        }
        this.openList = [];
        this.closedList = [];
    }

    /**
     * A* 主函数：起点 → 终点。
     * 返回路径、CLOSED 表（绘制搜索过程）、剩余 OPEN 表与统计信息。
     */
    search(maze: MazeMap, origin: Cell, destination: Cell): SearchResult {
        const startedAt = Date.now();
        this.width = maze.width;
        this.height = maze.height;
        if (this.map.length !== this.width || this.map[0].length !== this.height) {
            this.initMap(maze);
        } else {
            this.resetStatus();
        }

        const empty: SearchResult = {
            success: false,
            path: [],
            closed: [],
            open: [],
            stats: { expanded: 0, maxOpen: 0, cost: 0, pathLength: 0, elapsedMs: 0 },
        };
        if (!maze.inBounds(origin.x, origin.y) || !maze.inBounds(destination.x, destination.y)) return empty;

        const originNode = this.map[origin.x][origin.y];
        const destNode = this.map[destination.x][destination.y];
        if (originNode.status === NodeStatus.NotAccess || destNode.status === NodeStatus.NotAccess) return empty;

        originNode.status = NodeStatus.Origin;
        destNode.status = NodeStatus.Destination;
        originNode.gValue = 0;
        originNode.hValue = this.heuristic(originNode.x, originNode.y, destination);
        originNode.fValue = originNode.hValue;
        originNode.parent = null;
        this.insertToOpenList(originNode);

        let maxOpen = 1;
        let found = false;
        // 最多扩展 4 倍格子数，防止出现意外的死循环
        const guard = this.width * this.height * 4;
        for (let step = 0; step < guard; step++) {
            if (this.openList.length === 0) break;
            const node = this.openList.shift() as MapNode;
            this.insertNodeToClosedList(node);
            if (node === destNode) {
                found = true;
                break;
            }
            this.checkNeighboringNodes(node, destination);
            if (this.openList.length > maxOpen) maxOpen = this.openList.length;
        }

        const path: Cell[] = [];
        if (found) {
            let cursor: MapNode | null = destNode;
            while (cursor) {
                path.push({ x: cursor.x, y: cursor.y });
                cursor = cursor.parent;
            }
            path.reverse();
        }

        const stats: SearchStats = {
            expanded: this.closedList.length,
            maxOpen,
            cost: found ? destNode.gValue : 0,
            pathLength: path.length,
            elapsedMs: Date.now() - startedAt,
        };

        return {
            success: found,
            path,
            closed: this.closedList.map((n) => ({ x: n.x, y: n.y })),
            open: this.openList.map((n) => ({ x: n.x, y: n.y })),
            stats,
        };
    }

    // =====================================================================
    // 指导书中的四个核心函数
    // =====================================================================

    /**
     * 估价函数 h：
     *  - manhattan：(dx + dy) * unit，指导书原版写法；
     *  - octile：max(dx,dy) + 0.4 * min(dx,dy) 再乘 unit，与 1 / 1.4 的步进代价匹配。
     */
    heuristic(x: number, y: number, destination: Cell): number {
        const dx = Math.abs(destination.x - x);
        const dy = Math.abs(destination.y - y);
        if (this.heuristicKind === 'octile') {
            return (Math.max(dx, dy) + (DIAGONAL_RATIO - 1) * Math.min(dx, dy)) * this.unit;
        }
        return (dx + dy) * this.unit;
    }

    /** calculateValues()：计算相邻节点的 g / h / f */
    private calculateValues(nx: number, ny: number, diagonal: boolean, parent: MapNode, destination: Cell): void {
        const node = this.map[nx][ny];
        // 沿对角线移动 g 值多 1.4 个边长，否则多 1 个边长
        node.gValue = parent.gValue + (diagonal ? DIAGONAL_RATIO * this.unit : this.unit);
        node.hValue = this.heuristic(nx, ny, destination);
        node.fValue = node.gValue + node.hValue;
    }

    /** ifChangeParent()：OPEN 表中的节点发现更小的 g 值时更新父节点 */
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

    /** checkNeighboringNodes()：检查当前节点的相邻节点 */
    private checkNeighboringNodes(node: MapNode, destination: Cell): void {
        const dirs = this.allowDiagonal ? NEIGHBOR_8 : NEIGHBOR_4;
        for (let i = 0; i < dirs.length; i++) {
            const nx = node.x + dirs[i][0];
            const ny = node.y + dirs[i][1];
            if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height) continue;

            const neighbor = this.map[nx][ny];
            // 不可到达、或就是起点（起点不需要更短路）都不考虑；CLOSED 表节点下面按情况重开
            if (neighbor.status === NodeStatus.NotAccess) continue;
            if (neighbor.status === NodeStatus.Origin) continue;

            const diagonal = dirs[i][0] !== 0 && dirs[i][1] !== 0;
            // 不允许贴着墙角斜穿：两个正交邻居至少有一个是墙时放弃这条对角线
            if (diagonal && this.cornerCheck) {
                const sideA = this.map[node.x + dirs[i][0]][node.y];
                const sideB = this.map[node.x][node.y + dirs[i][1]];
                if (sideA.status === NodeStatus.NotAccess || sideB.status === NodeStatus.NotAccess) continue;
            }

            if (neighbor.status === NodeStatus.InOpenList) {
                // 已在 OPEN 表中：若发现更小的 g 值则更新父节点
                if (this.ifChangeParent(nx, ny, diagonal, node)) this.sortOpenList();
            } else if (neighbor.status === NodeStatus.InClosedList) {
                // 曼哈顿估价在 "对角代价 1.4" 下不满足一致性，已出表的节点仍可能被更短的路径更新，
                // 这里把它重新放回 OPEN 表（A* with reopening），保证结果与 Dijkstra 最优解一致。
                if (this.ifChangeParent(nx, ny, diagonal, node)) {
                    this.insertToOpenList(neighbor);
                }
            } else {
                // 尚未访问：记录父节点、计算 f/g/h 后插入 OPEN 表
                neighbor.parent = node;
                this.calculateValues(nx, ny, diagonal, node, destination);
                this.insertToOpenList(neighbor);
            }
        }
    }

    /** insertToOpenList()：按 f 升序插入，保证 openList[0] 就是最优节点 */
    private insertToOpenList(node: MapNode): void {
        node.status = NodeStatus.InOpenList;
        let index = this.openList.length;
        for (let i = 0; i < this.openList.length; i++) {
            if (this.compareNodes(node, this.openList[i]) < 0) {
                index = i;
                break;
            }
        }
        this.openList.splice(index, 0, node);
    }

    /** insertNodeToClosedList()：把节点从 OPEN 表移入 CLOSED 表 */
    private insertNodeToClosedList(node: MapNode): void {
        node.status = NodeStatus.InClosedList;
        this.closedList.push(node);
    }

    /** OPEN 表中的节点 g/f 变化后重新排序 */
    private sortOpenList(): void {
        this.openList.sort((a, b) => this.compareNodes(a, b));
    }

    /** f 小的优先；f 相同时 h 小的优先（离终点更近） */
    private compareNodes(a: MapNode, b: MapNode): number {
        if (a.fValue !== b.fValue) return a.fValue - b.fValue;
        if (a.hValue !== b.hValue) return a.hValue - b.hValue;
        return 0;
    }
}
