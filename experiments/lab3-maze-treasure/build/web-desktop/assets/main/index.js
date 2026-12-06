System.register("chunks:///_virtual/AStar.ts", ['cc', './MazeMap.ts'], function (exports) {
  var cclegacy, UNIT;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }, function (module) {
      UNIT = module.UNIT;
    }],
    execute: function () {
      cclegacy._RF.push({}, "a460aNcautPnogLofoKvCq6", "AStar", undefined);
      /**
       * 节点状态，对应指导书 mapNode::status：
       * NOT_ACCESS / ACCESS / ORIGIN / DESTINATION / IN_OPENLIST / IN_CLOSEDLIST。
       * 这里用 const 对象 + 字面量联合类型，既保留可读性，又便于用 Node 直接跑单元测试。
       */
      var NodeStatus = exports('NodeStatus', {
        NotAccess: 0,
        Access: 1,
        Origin: 2,
        Destination: 3,
        InOpenList: 4,
        InClosedList: 5
      });

      /** 迷宫中的一个节点（瓦片）。 */

      /** 8 个相邻方向，顺序与指导书 neighborDirection 一致 */
      var NEIGHBOR_8 = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];
      /** 4 个相邻方向（课后思考：四方向与八方向寻路的差异） */
      var NEIGHBOR_4 = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      var DIAGONAL_RATIO = 1.4;

      /**
       * 估价函数类型：
       *  - `manhattan`：指导书原版的曼哈顿距离 (dx + dy)，只在四方向移动时不会高估；
       *  - `octile`：对角距离 max(dx,dy) + 0.4 * min(dx,dy)，与"直走 1 / 斜走 1.4"的代价完全匹配。
       */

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
      var AStar = exports('AStar', /*#__PURE__*/function () {
        function AStar(unit, allowDiagonal, cornerCheck, heuristicKind) {
          if (unit === void 0) {
            unit = UNIT;
          }
          if (allowDiagonal === void 0) {
            allowDiagonal = true;
          }
          if (cornerCheck === void 0) {
            cornerCheck = true;
          }
          /** 单位格边长（像素），与指导书 UNIT 一致，用于 g/h 的量纲 */
          this.unit = void 0;
          /** 是否允许八方向移动 */
          this.allowDiagonal = void 0;
          /** 八方向时是否检查墙角 */
          this.cornerCheck = void 0;
          /** 估价函数类型 */
          this.heuristicKind = void 0;
          this.map = [];
          this.openList = [];
          this.closedList = [];
          this.width = 0;
          this.height = 0;
          this.unit = unit;
          this.allowDiagonal = allowDiagonal;
          this.cornerCheck = cornerCheck;
          // 八方向默认用对角距离，四方向默认用曼哈顿距离（两者都是"不高估"的估价）
          this.heuristicKind = heuristicKind != null ? heuristicKind : allowDiagonal ? 'octile' : 'manhattan';
        }

        /** 根据迷宫生成节点数组（墙体 = NOT_ACCESS）。换地图后必须重新调用。 */
        var _proto = AStar.prototype;
        _proto.initMap = function initMap(maze) {
          this.width = maze.width;
          this.height = maze.height;
          this.map = [];
          for (var x = 0; x < this.width; x++) {
            var column = [];
            for (var y = 0; y < this.height; y++) {
              column.push({
                status: maze.isWall(x, y) ? NodeStatus.NotAccess : NodeStatus.Access,
                x: x,
                y: y,
                gValue: 0,
                hValue: 0,
                fValue: 0,
                parent: null
              });
            }
            this.map.push(column);
          }
          this.openList = [];
          this.closedList = [];
        }

        /** 把上一次搜索留下的状态恢复成 ACCESS（对应指导书 update() 中的重置），墙体保持不变。 */;
        _proto.resetStatus = function resetStatus() {
          for (var x = 0; x < this.map.length; x++) {
            for (var y = 0; y < this.map[x].length; y++) {
              var node = this.map[x][y];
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
         */;
        _proto.search = function search(maze, origin, destination) {
          var startedAt = Date.now();
          this.width = maze.width;
          this.height = maze.height;
          if (this.map.length !== this.width || this.map[0].length !== this.height) {
            this.initMap(maze);
          } else {
            this.resetStatus();
          }
          var empty = {
            success: false,
            path: [],
            closed: [],
            open: [],
            stats: {
              expanded: 0,
              maxOpen: 0,
              cost: 0,
              pathLength: 0,
              elapsedMs: 0
            }
          };
          if (!maze.inBounds(origin.x, origin.y) || !maze.inBounds(destination.x, destination.y)) return empty;
          var originNode = this.map[origin.x][origin.y];
          var destNode = this.map[destination.x][destination.y];
          if (originNode.status === NodeStatus.NotAccess || destNode.status === NodeStatus.NotAccess) return empty;
          originNode.status = NodeStatus.Origin;
          destNode.status = NodeStatus.Destination;
          originNode.gValue = 0;
          originNode.hValue = this.heuristic(originNode.x, originNode.y, destination);
          originNode.fValue = originNode.hValue;
          originNode.parent = null;
          this.insertToOpenList(originNode);
          var maxOpen = 1;
          var found = false;
          // 最多扩展 4 倍格子数，防止出现意外的死循环
          var guard = this.width * this.height * 4;
          for (var step = 0; step < guard; step++) {
            if (this.openList.length === 0) break;
            var node = this.openList.shift();
            this.insertNodeToClosedList(node);
            if (node === destNode) {
              found = true;
              break;
            }
            this.checkNeighboringNodes(node, destination);
            if (this.openList.length > maxOpen) maxOpen = this.openList.length;
          }
          var path = [];
          if (found) {
            var cursor = destNode;
            while (cursor) {
              path.push({
                x: cursor.x,
                y: cursor.y
              });
              cursor = cursor.parent;
            }
            path.reverse();
          }
          var stats = {
            expanded: this.closedList.length,
            maxOpen: maxOpen,
            cost: found ? destNode.gValue : 0,
            pathLength: path.length,
            elapsedMs: Date.now() - startedAt
          };
          return {
            success: found,
            path: path,
            closed: this.closedList.map(function (n) {
              return {
                x: n.x,
                y: n.y
              };
            }),
            open: this.openList.map(function (n) {
              return {
                x: n.x,
                y: n.y
              };
            }),
            stats: stats
          };
        }

        // =====================================================================
        // 指导书中的四个核心函数
        // =====================================================================

        /**
         * 估价函数 h：
         *  - manhattan：(dx + dy) * unit，指导书原版写法；
         *  - octile：max(dx,dy) + 0.4 * min(dx,dy) 再乘 unit，与 1 / 1.4 的步进代价匹配。
         */;
        _proto.heuristic = function heuristic(x, y, destination) {
          var dx = Math.abs(destination.x - x);
          var dy = Math.abs(destination.y - y);
          if (this.heuristicKind === 'octile') {
            return (Math.max(dx, dy) + (DIAGONAL_RATIO - 1) * Math.min(dx, dy)) * this.unit;
          }
          return (dx + dy) * this.unit;
        }

        /** calculateValues()：计算相邻节点的 g / h / f */;
        _proto.calculateValues = function calculateValues(nx, ny, diagonal, parent, destination) {
          var node = this.map[nx][ny];
          // 沿对角线移动 g 值多 1.4 个边长，否则多 1 个边长
          node.gValue = parent.gValue + (diagonal ? DIAGONAL_RATIO * this.unit : this.unit);
          node.hValue = this.heuristic(nx, ny, destination);
          node.fValue = node.gValue + node.hValue;
        }

        /** ifChangeParent()：OPEN 表中的节点发现更小的 g 值时更新父节点 */;
        _proto.ifChangeParent = function ifChangeParent(nx, ny, diagonal, parent) {
          var node = this.map[nx][ny];
          var step = diagonal ? DIAGONAL_RATIO * this.unit : this.unit;
          if (node.gValue > parent.gValue + step) {
            node.parent = parent;
            node.gValue = parent.gValue + step;
            node.fValue = node.gValue + node.hValue;
            return true;
          }
          return false;
        }

        /** checkNeighboringNodes()：检查当前节点的相邻节点 */;
        _proto.checkNeighboringNodes = function checkNeighboringNodes(node, destination) {
          var dirs = this.allowDiagonal ? NEIGHBOR_8 : NEIGHBOR_4;
          for (var i = 0; i < dirs.length; i++) {
            var nx = node.x + dirs[i][0];
            var ny = node.y + dirs[i][1];
            if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height) continue;
            var neighbor = this.map[nx][ny];
            // 不可到达、或就是起点（起点不需要更短路）都不考虑；CLOSED 表节点下面按情况重开
            if (neighbor.status === NodeStatus.NotAccess) continue;
            if (neighbor.status === NodeStatus.Origin) continue;
            var diagonal = dirs[i][0] !== 0 && dirs[i][1] !== 0;
            // 不允许贴着墙角斜穿：两个正交邻居至少有一个是墙时放弃这条对角线
            if (diagonal && this.cornerCheck) {
              var sideA = this.map[node.x + dirs[i][0]][node.y];
              var sideB = this.map[node.x][node.y + dirs[i][1]];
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

        /** insertToOpenList()：按 f 升序插入，保证 openList[0] 就是最优节点 */;
        _proto.insertToOpenList = function insertToOpenList(node) {
          node.status = NodeStatus.InOpenList;
          var index = this.openList.length;
          for (var i = 0; i < this.openList.length; i++) {
            if (this.compareNodes(node, this.openList[i]) < 0) {
              index = i;
              break;
            }
          }
          this.openList.splice(index, 0, node);
        }

        /** insertNodeToClosedList()：把节点从 OPEN 表移入 CLOSED 表 */;
        _proto.insertNodeToClosedList = function insertNodeToClosedList(node) {
          node.status = NodeStatus.InClosedList;
          this.closedList.push(node);
        }

        /** OPEN 表中的节点 g/f 变化后重新排序 */;
        _proto.sortOpenList = function sortOpenList() {
          var _this = this;
          this.openList.sort(function (a, b) {
            return _this.compareNodes(a, b);
          });
        }

        /** f 小的优先；f 相同时 h 小的优先（离终点更近） */;
        _proto.compareNodes = function compareNodes(a, b) {
          if (a.fValue !== b.fValue) return a.fValue - b.fValue;
          if (a.hValue !== b.hValue) return a.hValue - b.hValue;
          return 0;
        };
        return AStar;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/main", ['./AStar.ts', './MazeMap.ts', './MazeScene.ts', './PixelArt.ts'], function () {
  return {
    setters: [null, null, null, null],
    execute: function () {}
  };
});

System.register("chunks:///_virtual/MazeMap.ts", ['cc'], function (exports) {
  var cclegacy;
  return {
    setters: [function (module) {
      cclegacy = module.cclegacy;
    }],
    execute: function () {
      cclegacy._RF.push({}, "240e76fO2JJibScbtlKlxou", "MazeMap", undefined);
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

      var MAP_WIDTH = exports('MAP_WIDTH', 30);
      var MAP_HEIGHT = exports('MAP_HEIGHT', 20);
      var UNIT = exports('UNIT', 30);
      var TILE_FLOOR = exports('TILE_FLOOR', 0);
      var TILE_WALL = exports('TILE_WALL', 1);

      /** 线性同余随机数发生器：同一个 seed 一定生成同一张迷宫，便于复现与测试。 */
      var Lcg = exports('Lcg', /*#__PURE__*/function () {
        function Lcg(seed) {
          this.state = void 0;
          this.state = seed >>> 0 || 1;
        }

        /** [0, 1) */
        var _proto = Lcg.prototype;
        _proto.next = function next() {
          this.state = Math.imul(this.state, 1664525) + 1013904223 >>> 0;
          return this.state / 4294967296;
        }

        /** [0, n) 的整数 */;
        _proto.nextInt = function nextInt(n) {
          return Math.floor(this.next() * n) % Math.max(1, n);
        };
        return Lcg;
      }());
      /**
       * 迷宫地图：二维数组 + 生成算法。
       * 生成顺序与实验步骤对应：铺墙 → 凿通迷宫 → 打通环路 → 起点壁龛
       * → 中央大厅 → 封闭密室（用于演示"无法到达"）。
       */
      var MazeMap = exports('MazeMap', /*#__PURE__*/function () {
        function MazeMap(seed) {
          if (seed === void 0) {
            seed = 20261029;
          }
          this.width = MAP_WIDTH;
          this.height = MAP_HEIGHT;
          /** tiles[x][y]，0 地面 / 1 墙体（等价于 Tiled 图层的 GID - 1） */
          this.tiles = [];
          /** 当前迷宫种子 */
          this.seed = 20261029;
          /** 全封闭的密室（内部为地面但四周是墙），用于演示寻路失败 */
          this.sealedRooms = [];
          this.rnd = new Lcg(1);
          this.generate(seed);
        }
        var _proto2 = MazeMap.prototype;
        _proto2.generate = function generate(seed) {
          this.seed = seed >>> 0;
          this.rnd = new Lcg(this.seed);
          this.sealedRooms = [];
          var width = this.width;
          var height = this.height;
          var tiles = [];
          for (var x = 0; x < width; x++) {
            tiles[x] = new Array(height).fill(TILE_WALL);
          }

          // ---- 1. 奇数坐标的格子作为迷宫单元 ----
          var cellCols = [];
          var cellRows = [];
          for (var _x = 1; _x <= width - 2; _x += 2) cellCols.push(_x);
          for (var y = 1; y <= height - 2; y += 2) cellRows.push(y);
          var visited = [];
          for (var i = 0; i < cellCols.length; i++) {
            visited[i] = new Array(cellRows.length).fill(false);
          }

          // ---- 2. 递归回溯（显式栈）凿通迷宫 ----
          var startCol = 0;
          var startRow = 0;
          var stack = [[startCol, startRow]];
          visited[startCol][startRow] = true;
          tiles[cellCols[startCol]][cellRows[startRow]] = TILE_FLOOR;
          var directions = [[2, 0], [-2, 0], [0, 2], [0, -2]];
          while (stack.length > 0) {
            var cur = stack[stack.length - 1];
            var ci = cur[0];
            var cj = cur[1];
            var shuffled = this.shuffle(directions);
            var advanced = false;
            for (var d = 0; d < shuffled.length; d++) {
              var ni = ci + shuffled[d][0] / 2;
              var nj = cj + shuffled[d][1] / 2;
              if (ni < 0 || nj < 0 || ni >= cellCols.length || nj >= cellRows.length) continue;
              if (visited[ni][nj]) continue;

              // 打通两格之间的墙
              var wallX = cellCols[ci] + shuffled[d][0] / 2;
              var wallY = cellRows[cj] + shuffled[d][1] / 2;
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
          for (var _y = 1; _y < height - 1; _y += 2) {
            for (var _x2 = 2; _x2 < width - 1; _x2 += 2) {
              if (tiles[_x2][_y] !== TILE_WALL) continue;
              if (tiles[_x2 - 1][_y] !== TILE_FLOOR || tiles[_x2 + 1][_y] !== TILE_FLOOR) continue;
              if (this.rnd.next() < 0.12) tiles[_x2][_y] = TILE_FLOOR;
            }
          }
          for (var _x3 = 1; _x3 < width - 1; _x3 += 2) {
            for (var _y2 = 2; _y2 < height - 1; _y2 += 2) {
              if (tiles[_x3][_y2] !== TILE_WALL) continue;
              if (tiles[_x3][_y2 - 1] !== TILE_FLOOR || tiles[_x3][_y2 + 1] !== TILE_FLOOR) continue;
              if (this.rnd.next() < 0.12) tiles[_x3][_y2] = TILE_FLOOR;
            }
          }

          // ---- 4. 左上角壁龛：起点固定为 (0, 0)，与 initMap() 中 m_map[0][0] 对应 ----
          tiles[0][0] = TILE_FLOOR;
          tiles[1][0] = TILE_FLOOR;
          tiles[0][1] = TILE_FLOOR;

          // ---- 5. 中央大厅：给对角移动留出空间 ----
          var hall = {
            x0: 20,
            y0: 8,
            x1: 25,
            y1: 12
          };
          for (var _x4 = hall.x0; _x4 <= hall.x1; _x4++) {
            for (var _y3 = hall.y0; _y3 <= hall.y1; _y3++) tiles[_x4][_y3] = TILE_FLOOR;
          }
          this.carveDoorToReachable(tiles, hall);

          // ---- 6. 封闭密室：内部可站人但四周全是墙，点进去会寻路失败 ----
          this.addSealedRoom(tiles, 6, 14);
          this.addSealedRoom(tiles, 24, 3);
          this.tiles = tiles;
        };
        _proto2.isWall = function isWall(x, y) {
          if (x < 0 || y < 0 || x >= this.width || y >= this.height) return true;
          return this.tiles[x][y] === TILE_WALL;
        };
        _proto2.inBounds = function inBounds(x, y) {
          return x >= 0 && y >= 0 && x < this.width && y < this.height;
        }

        /** 所有地面格（包含密室内部） */;
        _proto2.floorCells = function floorCells() {
          var out = [];
          for (var x = 0; x < this.width; x++) {
            for (var y = 0; y < this.height; y++) {
              if (this.tiles[x][y] === TILE_FLOOR) out.push({
                x: x,
                y: y
              });
            }
          }
          return out;
        }

        /** 从 (sx, sy) 出发的四方向可达标记 */;
        _proto2.reachableFrom = function reachableFrom(sx, sy) {
          return this.reachableMap(this.tiles, sx, sy);
        };
        _proto2.inSealedRoom = function inSealedRoom(x, y) {
          for (var i = 0; i < this.sealedRooms.length; i++) {
            var r = this.sealedRooms[i];
            if (x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1) return true;
          }
          return false;
        }

        /** 导出为 Tiled 1.10 可直接打开的 .tmx（CSV 编码图层） */;
        _proto2.toTmx = function toTmx() {
          var lines = [];
          lines.push('<?xml version="1.0" encoding="UTF-8"?>');
          lines.push("<map version=\"1.10\" tiledversion=\"1.10.2\" orientation=\"orthogonal\" renderorder=\"right-down\" " + ("width=\"" + this.width + "\" height=\"" + this.height + "\" tilewidth=\"" + UNIT + "\" tileheight=\"" + UNIT + "\" ") + 'infinite="0" nextlayerid="2" nextobjectid="1">');
          lines.push(" <tileset firstgid=\"1\" name=\"maze_tiles\" tilewidth=\"" + UNIT + "\" tileheight=\"" + UNIT + "\" tilecount=\"2\" columns=\"2\">");
          lines.push("  <image source=\"maze_tiles.png\" width=\"" + UNIT * 2 + "\" height=\"" + UNIT + "\"/>");
          lines.push(' </tileset>');
          lines.push(" <layer id=\"1\" name=\"mainLayer\" width=\"" + this.width + "\" height=\"" + this.height + "\">");
          lines.push('  <data encoding="csv">');
          for (var y = 0; y < this.height; y++) {
            var row = [];
            for (var x = 0; x < this.width; x++) {
              row.push(this.tiles[x][y] === TILE_WALL ? 2 : 1);
            }
            var comma = y === this.height - 1 ? '' : ',';
            lines.push(row.join(',') + comma);
          }
          lines.push('</data>');
          lines.push(' </layer>');
          lines.push('</map>');
          return lines.join('\n');
        }

        /** 生成文本版地图，便于在终端/报告里对比 */;
        _proto2.toAscii = function toAscii() {
          var out = [];
          for (var y = 0; y < this.height; y++) {
            var line = '';
            for (var x = 0; x < this.width; x++) {
              line += this.tiles[x][y] === TILE_WALL ? '#' : '.';
            }
            out.push(line);
          }
          return out;
        }

        // =====================================================================
        // 内部工具
        // =====================================================================
        ;

        _proto2.shuffle = function shuffle(src) {
          var arr = src.slice();
          for (var i = arr.length - 1; i > 0; i--) {
            var j = this.rnd.nextInt(i + 1);
            var tmp = arr[i];
            arr[i] = arr[j];
            arr[j] = tmp;
          }
          return arr;
        }

        /** 从大厅边界向左凿一条通道，直到接上已有可达区域 */;
        _proto2.carveDoorToReachable = function carveDoorToReachable(tiles, hall) {
          var reach = this.reachableMap(tiles, 0, 0);
          var midY = Math.floor((hall.y0 + hall.y1) / 2);
          for (var x = hall.x0 - 1; x >= 1; x--) {
            if (reach[x][midY]) return;
            tiles[x][midY] = TILE_FLOOR;
          }
        };
        _proto2.reachableMap = function reachableMap(tiles, sx, sy) {
          var seen = [];
          for (var x = 0; x < this.width; x++) {
            seen[x] = new Array(this.height).fill(false);
          }
          if (tiles[sx][sy] === TILE_WALL) return seen;
          var queue = [[sx, sy]];
          seen[sx][sy] = true;
          var steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          while (queue.length > 0) {
            var cur = queue.shift();
            for (var i = 0; i < steps.length; i++) {
              var nx = cur[0] + steps[i][0];
              var ny = cur[1] + steps[i][1];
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
         */;
        _proto2.addSealedRoom = function addSealedRoom(tiles, preferredX, preferredY) {
          var stubs = [];
          for (var x = 0; x < this.width; x++) {
            for (var y = 0; y < this.height; y++) {
              if (tiles[x][y] !== TILE_FLOOR) continue;
              if (this.inSealedRoom(x, y)) continue;
              // 起点壁龛附近不封，避免一开局就被关起来
              if (x <= 2 && y <= 2) continue;
              var link = this.corridorStub(tiles, x, y);
              if (link) stubs.push([x, y, link[0], link[1], link[2], link[3]]);
            }
          }
          stubs.sort(function (a, b) {
            var da = Math.abs(a[0] - preferredX) + Math.abs(a[1] - preferredY);
            var db = Math.abs(b[0] - preferredX) + Math.abs(b[1] - preferredY);
            return da - db;
          });
          for (var c = 0; c < stubs.length; c++) {
            var tx = stubs[c][0];
            var ty = stubs[c][1];
            var ux = stubs[c][2];
            var uy = stubs[c][3];
            var vx = stubs[c][4];
            var vy = stubs[c][5];

            // 把 V 砌成墙，T、U 两格成为封闭密室
            var trial = tiles.map(function (col) {
              return col.slice();
            });
            trial[vx][vy] = TILE_WALL;

            // 除密室两格外，其余地面必须仍可从起点走到
            var reach = this.reachableMap(trial, 0, 0);
            var connected = true;
            for (var _x5 = 0; _x5 < this.width && connected; _x5++) {
              for (var _y4 = 0; _y4 < this.height; _y4++) {
                if (trial[_x5][_y4] === TILE_WALL) continue;
                if (_x5 === tx && _y4 === ty || _x5 === ux && _y4 === uy) continue;
                if (this.inSealedRoom(_x5, _y4)) continue;
                if (!reach[_x5][_y4]) {
                  connected = false;
                  break;
                }
              }
            }
            if (!connected) continue;
            for (var _x6 = 0; _x6 < this.width; _x6++) {
              for (var _y5 = 0; _y5 < this.height; _y5++) tiles[_x6][_y5] = trial[_x6][_y5];
            }
            this.sealedRooms.push({
              x0: Math.min(tx, ux),
              y0: Math.min(ty, uy),
              x1: Math.max(tx, ux),
              y1: Math.max(ty, uy)
            });
            return;
          }
        }

        /**
         * 判断 (x, y) 是否是"死胡同尽头 + 唯一的邻居 + 邻居的另一个邻居"这样的三段结构。
         * 满足则返回 [U.x, U.y, V.x, V.y]（U 为邻居，V 为要砌墙的那格），否则返回 null。
         */;
        _proto2.corridorStub = function corridorStub(tiles, x, y) {
          var nbrs = this.floorNeighbors(tiles, x, y);
          if (nbrs.length !== 1) return null;
          var u = nbrs[0];
          var uNbrs = this.floorNeighbors(tiles, u.x, u.y);
          if (uNbrs.length !== 2) return null;
          var v = uNbrs[0].x === x && uNbrs[0].y === y ? uNbrs[1] : uNbrs[0];
          if (this.inSealedRoom(u.x, u.y) || this.inSealedRoom(v.x, v.y)) return null;
          return [u.x, u.y, v.x, v.y];
        };
        _proto2.floorNeighbors = function floorNeighbors(tiles, x, y) {
          var out = [];
          var steps = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (var i = 0; i < steps.length; i++) {
            var nx = x + steps[i][0];
            var ny = y + steps[i][1];
            if (nx < 0 || ny < 0 || nx >= this.width || ny >= this.height) continue;
            if (tiles[nx][ny] === TILE_FLOOR) out.push({
              x: nx,
              y: ny
            });
          }
          return out;
        };
        return MazeMap;
      }());
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/MazeScene.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './MazeMap.ts', './AStar.ts', './PixelArt.ts'], function (exports) {
  var _inheritsLoose, cclegacy, _decorator, profiler, input, Input, Color, Node, Layers, UITransform, Graphics, Label, KeyCode, EventMouse, Vec3, Component, MAP_WIDTH, MAP_HEIGHT, UNIT, Lcg, MazeMap, AStar, PixelCanvas, GOLD_LIGHT, paintSky, paintStoneBlocks, GOLD_DEEP, GOLD, hash, paintWallBlock, paintFloorCell, CHEST_SPRITE, drawSpriteCentered, MAZE_HERO_WALK, spriteSize, drawSprite;
  return {
    setters: [function (module) {
      _inheritsLoose = module.inheritsLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
      _decorator = module._decorator;
      profiler = module.profiler;
      input = module.input;
      Input = module.Input;
      Color = module.Color;
      Node = module.Node;
      Layers = module.Layers;
      UITransform = module.UITransform;
      Graphics = module.Graphics;
      Label = module.Label;
      KeyCode = module.KeyCode;
      EventMouse = module.EventMouse;
      Vec3 = module.Vec3;
      Component = module.Component;
    }, function (module) {
      MAP_WIDTH = module.MAP_WIDTH;
      MAP_HEIGHT = module.MAP_HEIGHT;
      UNIT = module.UNIT;
      Lcg = module.Lcg;
      MazeMap = module.MazeMap;
    }, function (module) {
      AStar = module.AStar;
    }, function (module) {
      PixelCanvas = module.PixelCanvas;
      GOLD_LIGHT = module.GOLD_LIGHT;
      paintSky = module.paintSky;
      paintStoneBlocks = module.paintStoneBlocks;
      GOLD_DEEP = module.GOLD_DEEP;
      GOLD = module.GOLD;
      hash = module.hash;
      paintWallBlock = module.paintWallBlock;
      paintFloorCell = module.paintFloorCell;
      CHEST_SPRITE = module.CHEST_SPRITE;
      drawSpriteCentered = module.drawSpriteCentered;
      MAZE_HERO_WALK = module.MAZE_HERO_WALK;
      spriteSize = module.spriteSize;
      drawSprite = module.drawSprite;
    }],
    execute: function () {
      var _dec, _class;
      cclegacy._RF.push({}, "860bc9/hHhEhI0+SpB0xall", "MazeScene", undefined);
      var ccclass = _decorator.ccclass;

      /** 默认种子：同一个数字生成的迷宫完全一样，方便写报告和复现 bug */
      var DEFAULT_SEED = 20261029;
      /** 小人移动速度（格/秒） */
      var STEP_SPEED = 9;
      /** 顶部 HUD 高度 / 底部提示条高度 */
      var HUD_TOP = 74;
      var HUD_BOTTOM = 52;
      /** 结算特效粒子 */
      var PARTICLE_COUNT = 22;

      /** 夜色地宫的 8 档背景色（越靠下越亮，像远处火把的辉光） */
      var CAVE_SKY = [0x0A0E1C, 0x0D1324, 0x10182C, 0x141D35, 0x18233E, 0x1C2A48, 0x213152, 0x26395C];
      /** 棋盘石框的砖块种子：每次重画都一样，砖缝不会乱跳 */
      var FRAME_SEED = 0x51F3;
      var MoveState = {
        Idle: 0,
        Moving: 1
      };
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
      var MazeScene = exports('MazeScene', (_dec = ccclass('MazeScene'), _dec(_class = /*#__PURE__*/function (_Component) {
        _inheritsLoose(MazeScene, _Component);
        function MazeScene() {
          var _this;
          for (var _len = arguments.length, args = new Array(_len), _key = 0; _key < _len; _key++) {
            args[_key] = arguments[_key];
          }
          _this = _Component.call.apply(_Component, [this].concat(args)) || this;
          // ---- 画布与棋盘布局 ----
          _this.W = 960;
          _this.H = 640;
          _this.tile = 26;
          /** 纹素边长（像素）：所有绘制都吸附到这个网格 */
          _this.unit = 2;
          _this.boardLeft = 0;
          _this.boardBottom = 0;
          _this.boardW = 0;
          _this.boardH = 0;
          // ---- 绘制节点 ----
          _this.bgGfx = void 0;
          _this.boardGfx = void 0;
          _this.overlayGfx = void 0;
          _this.actorGfx = void 0;
          // ---- 像素画布（同色矩形合批，一次 fill 画一批） ----
          _this.pcBg = void 0;
          _this.pcBoard = void 0;
          _this.pcOverlay = void 0;
          _this.pcActor = void 0;
          _this.titleLabel = void 0;
          _this.seedLabel = void 0;
          _this.infoLabel = void 0;
          _this.hintLabel = void 0;
          _this.tipLabel = void 0;
          // ---- 逻辑数据 ----
          _this.maze = new MazeMap(DEFAULT_SEED);
          _this.astar = new AStar(UNIT, true, true);
          _this.seed = DEFAULT_SEED;
          _this.origin = {
            x: 0,
            y: 0
          };
          _this.treasure = {
            x: 1,
            y: 1
          };
          _this.path = [];
          _this.closed = [];
          _this.frontier = [];
          _this.stats = {
            expanded: 0,
            maxOpen: 0,
            cost: 0,
            pathLength: 0,
            elapsedMs: 0
          };
          _this.state = MoveState.Idle;
          _this.waypoint = 0;
          _this.player = {
            x: 0,
            y: 0
          };
          _this.walkPhase = 0;
          _this.time = 0;
          _this.collected = 0;
          _this.steps = 0;
          _this.diagonal = true;
          _this.showVisited = true;
          _this.visitedAlpha = 0;
          _this.particles = [];
          _this.hover = null;
          _this.forbid = null;
          _this.forbidTimer = 0;
          _this.tipTimer = 0;
          return _this;
        }
        var _proto = MazeScene.prototype;
        // =====================================================================
        // 生命周期
        // =====================================================================
        _proto.onLoad = function onLoad() {
          profiler.hideStats();
          this.readViewSize();
          this.createNodes();
          this.layout();
          this.resetGame(this.seed);
          this.bindInput();
        };
        _proto.start = function start() {
          this.drawStatic();
          this.drawBoard();
          this.drawOverlay();
          this.drawActors();
          this.updateHud();
        };
        _proto.update = function update(dt) {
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
        };
        _proto.onDestroy = function onDestroy() {
          input.off(Input.EventType.KEY_DOWN, this.onKeyDown, this);
          input.off(Input.EventType.TOUCH_END, this.onTouchEnd, this);
          input.off(Input.EventType.MOUSE_UP, this.onMouseUp, this);
          input.off(Input.EventType.MOUSE_MOVE, this.onMouseMove, this);
        }

        // =====================================================================
        // 节点创建与布局
        // =====================================================================
        ;

        _proto.createNodes = function createNodes() {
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
        };
        _proto.makeGraphics = function makeGraphics(name) {
          var node = new Node(name);
          node.layer = Layers.Enum.UI_2D;
          this.node.addChild(node);
          var ut = node.addComponent(UITransform);
          ut.setContentSize(this.W, this.H);
          ut.setAnchorPoint(0.5, 0.5);
          return node.addComponent(Graphics);
        };
        _proto.makeLabel = function makeLabel(name, size, color, anchorX) {
          var node = new Node(name);
          node.layer = Layers.Enum.UI_2D;
          this.node.addChild(node);
          var ut = node.addComponent(UITransform);
          ut.setContentSize(720, Math.ceil(size * 1.6));
          ut.setAnchorPoint(anchorX, 0.5);
          var label = node.addComponent(Label);
          label.string = '';
          label.fontSize = size;
          label.lineHeight = Math.ceil(size * 1.25);
          label.color = color;
          label.useSystemFont = true;
          label.fontFamily = 'Microsoft YaHei, PingFang SC, sans-serif';
          label.horizontalAlign = anchorX === 0 ? Label.HorizontalAlign.LEFT : anchorX === 1 ? Label.HorizontalAlign.RIGHT : Label.HorizontalAlign.CENTER;
          label.verticalAlign = Label.VerticalAlign.CENTER;
          label.enableOutline = true;
          label.outlineColor = new Color(10, 14, 26, 220);
          label.outlineWidth = 2;
          return label;
        }

        /** 读取 Canvas 尺寸，返回是否发生变化 */;
        _proto.readViewSize = function readViewSize() {
          var ui = this.getComponent(UITransform);
          var w = ui && ui.contentSize.width > 0 ? Math.max(640, ui.contentSize.width) : 960;
          var h = ui && ui.contentSize.height > 0 ? Math.max(480, ui.contentSize.height) : 640;
          if (Math.abs(w - this.W) < 0.5 && Math.abs(h - this.H) < 0.5) return false;
          this.W = w;
          this.H = h;
          return true;
        }

        /** 按画布尺寸计算棋盘大小、格子边长，并摆放所有节点 */;
        _proto.layout = function layout() {
          var availW = this.W - 56;
          var availH = this.H - HUD_TOP - HUD_BOTTOM - 10;
          var raw = Math.min(availW / MAP_WIDTH, availH / MAP_HEIGHT);
          // 纹素边长：一格约 13 个纹素，和实验二的 2×2 方块观感一致
          this.unit = Math.max(2, Math.round(raw / 13 / 2) * 2);
          // 格子边长取 纹素 × 偶数，格心与格线才都落在纹素网格上
          var step = this.unit * 2;
          this.tile = Math.max(step * 2, Math.floor(raw / step) * step);
          this.boardW = this.tile * MAP_WIDTH;
          this.boardH = this.tile * MAP_HEIGHT;
          this.boardLeft = -this.boardW / 2;

          // 棋盘在"顶部 HUD 之下、底部提示之上"的区域里垂直居中
          var bandTop = this.H / 2 - HUD_TOP;
          var bandBottom = -this.H / 2 + HUD_BOTTOM;
          this.boardBottom = (bandTop + bandBottom) / 2 - this.boardH / 2;

          // 整块棋盘吸附到纹素网格，避免半像素造成的糊边
          this.boardLeft = Math.round(this.boardLeft / this.unit) * this.unit;
          this.boardBottom = Math.round(this.boardBottom / this.unit) * this.unit;
          var left = -this.W / 2;
          var right = this.W / 2;
          var top = this.H / 2;
          var bottom = -this.H / 2;
          this.titleLabel.node.setPosition(left + 28, top - 25);
          this.seedLabel.node.setPosition(right - 28, top - 25);
          this.infoLabel.node.setPosition(left + 28, top - 52);
          this.hintLabel.node.setPosition(0, bottom + 24);
          // 提示文字放在顶部 HUD 中间，避免遮挡棋盘（标题居左、种子居右，中间留空）
          this.tipLabel.node.setPosition(0, top - 30);
          var gfxList = [this.bgGfx, this.boardGfx, this.overlayGfx, this.actorGfx];
          for (var i = 0; i < gfxList.length; i++) {
            var ut = gfxList[i].node.getComponent(UITransform);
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

        /** 格子中心 → 节点局部坐标（y 轴向上，迷宫第 0 行在最上面） */;
        _proto.cellCenter = function cellCenter(cell) {
          return {
            x: this.boardLeft + (cell.x + 0.5) * this.tile,
            y: this.boardBottom + (MAP_HEIGHT - cell.y - 0.5) * this.tile
          };
        }

        /** 节点局部坐标 → 格子坐标（点在棋盘外返回 null） */;
        _proto.cellAt = function cellAt(px, py) {
          var fx = (px - this.boardLeft) / this.tile;
          var fy = (this.boardBottom + this.boardH - py) / this.tile;
          if (fx < 0 || fy < 0) return null;
          var x = Math.floor(fx);
          var y = Math.floor(fy);
          if (!this.maze.inBounds(x, y)) return null;
          // 额外排除棋盘右侧/上侧的浮点误差
          if (x >= MAP_WIDTH || y >= MAP_HEIGHT) return null;
          return {
            x: x,
            y: y
          };
        }

        // =====================================================================
        // 输入
        // =====================================================================
        ;

        _proto.bindInput = function bindInput() {
          input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
          input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
          input.on(Input.EventType.MOUSE_UP, this.onMouseUp, this);
          input.on(Input.EventType.MOUSE_MOVE, this.onMouseMove, this);
        };
        _proto.onKeyDown = function onKeyDown(event) {
          switch (event.keyCode) {
            case KeyCode.SPACE:
            case KeyCode.ENTER:
              this.walkTo(this.treasure);
              break;
            case KeyCode.KEY_R:
              this.resetGame(this.seed + 1);
              this.drawBoard();
              this.showTip("\u65B0\u8FF7\u5BAB #" + this.seed, 1.4);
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
              this.stats = {
                expanded: 0,
                maxOpen: 0,
                cost: 0,
                pathLength: 0,
                elapsedMs: 0
              };
              this.visitedAlpha = 0;
              this.updateHud();
              this.showTip(this.diagonal ? '八方向移动（可斜走）' : '四方向移动（只能直走）', 1.4);
              break;
          }
        };
        _proto.onTouchEnd = function onTouchEnd(event) {
          var p = event.getUILocation();
          this.pickAt(p.x, p.y);
        };
        _proto.onMouseUp = function onMouseUp(event) {
          if (event.getButton() !== EventMouse.BUTTON_LEFT) return;
          var p = event.getUILocation();
          this.pickAt(p.x, p.y);
        };
        _proto.onMouseMove = function onMouseMove(event) {
          var p = event.getUILocation();
          this.hover = this.screenToCell(p.x, p.y);
        }

        /** 屏幕（UI）坐标 → 棋盘格子 */;
        _proto.screenToCell = function screenToCell(uiX, uiY) {
          var ui = this.getComponent(UITransform);
          if (!ui) return null;
          var local = ui.convertToNodeSpaceAR(new Vec3(uiX, uiY, 0));
          return this.cellAt(local.x, local.y);
        }

        /** 点击棋盘的统一处理：墙 → 禁止标记；空地 → A* 寻路 */;
        _proto.pickAt = function pickAt(uiX, uiY) {
          var cell = this.screenToCell(uiX, uiY);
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
         */;
        _proto.walkTo = function walkTo(target) {
          if (this.maze.isWall(target.x, target.y)) return;
          if (target.x === this.origin.x && target.y === this.origin.y) return;
          if (this.state === MoveState.Moving) return;
          var result = this.astar.search(this.maze, this.origin, target);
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
        /** 用指定种子重新开局 */;
        _proto.resetGame = function resetGame(seed) {
          this.seed = seed >>> 0;
          this.maze.generate(this.seed);
          this.astar = new AStar(UNIT, this.diagonal, true);
          this.astar.initMap(this.maze);
          this.origin = {
            x: 0,
            y: 0
          };
          this.player = this.cellCenter(this.origin);
          this.path = [];
          this.closed = [];
          this.frontier = [];
          this.stats = {
            expanded: 0,
            maxOpen: 0,
            cost: 0,
            pathLength: 0,
            elapsedMs: 0
          };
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
         */;
        _proto.spawnTreasure = function spawnTreasure() {
          var reach = this.maze.reachableFrom(this.origin.x, this.origin.y);
          var candidates = [];
          for (var x = 0; x < MAP_WIDTH; x++) {
            for (var y = 0; y < MAP_HEIGHT; y++) {
              if (!reach[x][y]) continue;
              if (x === this.origin.x && y === this.origin.y) continue;
              if (Math.abs(x - this.origin.x) + Math.abs(y - this.origin.y) < 10) continue;
              candidates.push({
                x: x,
                y: y
              });
            }
          }
          if (candidates.length === 0) {
            this.treasure = {
              x: this.origin.x,
              y: this.origin.y
            };
            return;
          }
          var rnd = new Lcg(this.seed ^ (this.collected + 1) * 7919);
          this.treasure = candidates[rnd.nextInt(candidates.length)];
        }

        /** 沿 A* 路径匀速移动；一帧内可能走完多格，用预算循环处理 */;
        _proto.stepMove = function stepMove(dt) {
          var budget = this.tile * STEP_SPEED * dt;
          while (budget > 0 && this.waypoint < this.path.length) {
            var target = this.cellCenter(this.path[this.waypoint]);
            var dx = target.x - this.player.x;
            var dy = target.y - this.player.y;
            var dist = Math.sqrt(dx * dx + dy * dy);
            if (dist <= budget) {
              this.player.x = target.x;
              this.player.y = target.y;
              budget -= dist;
              this.waypoint++;
              this.walkPhase += 1.1;
            } else {
              this.player.x += dx / dist * budget;
              this.player.y += dy / dist * budget;
              this.walkPhase += budget / Math.max(1, this.tile) * 3.2;
              budget = 0;
            }
          }
          if (this.waypoint >= this.path.length) this.onArrive();
        }

        /** 到达路径终点：更新站位、步数，踩到宝箱就结算 */;
        _proto.onArrive = function onArrive() {
          var last = this.path.length > 0 ? this.path[this.path.length - 1] : this.origin;
          this.steps += Math.max(0, this.path.length - 1);
          this.origin = {
            x: last.x,
            y: last.y
          };
          this.state = MoveState.Idle;
          this.path = [];
          this.waypoint = 0;
          this.player = this.cellCenter(this.origin);
          if (last.x === this.treasure.x && last.y === this.treasure.y) {
            this.collected++;
            this.burst(this.player.x, this.player.y, GOLD_LIGHT);
            this.showTip("\u627E\u5230\u5B9D\u7BB1 +1\uFF08\u7D2F\u8BA1 " + this.collected + " \u4E2A\uFF09", 1.6);
            this.spawnTreasure();
            this.closed = [];
            this.frontier = [];
          }
          this.updateHud();
        };
        _proto.showTip = function showTip(text, seconds, bad) {
          if (seconds === void 0) {
            seconds = 1.6;
          }
          if (bad === void 0) {
            bad = false;
          }
          this.tipLabel.string = text;
          this.tipLabel.color = bad ? new Color(255, 148, 138, 255) : new Color(255, 226, 140, 255);
          this.tipTimer = seconds;
        };
        _proto.updateHud = function updateHud() {
          var s = this.stats;
          this.titleLabel.string = '实验三 · 迷宫寻宝（A* 寻路）';
          this.seedLabel.string = "\u79CD\u5B50 " + this.seed + "\u3000" + (this.diagonal ? '八方向' : '四方向');
          this.infoLabel.string = "\u5B9D\u7BB1 " + this.collected + "\u3000\u6B65\u6570 " + this.steps + "\u3000\uFF5C\u3000A* \u6269\u5C55 " + s.expanded + " \u8282\u70B9 \xB7 \u8DEF\u5F84 " + s.pathLength + " \u683C \xB7 " + s.elapsedMs.toFixed(2) + " ms";
          this.hintLabel.string = '左键点击格子寻路　空格：直接去宝箱　R：换迷宫　V：搜索过程　D：四/八方向';
        }

        // =====================================================================
        // 粒子特效
        // =====================================================================
        ;

        _proto.burst = function burst(x, y, color) {
          for (var i = 0; i < PARTICLE_COUNT; i++) {
            var angle = Math.PI * 2 * i / PARTICLE_COUNT + this.time;
            var speed = this.tile * (1.6 + i % 5 * 0.35);
            this.particles.push({
              x: x,
              y: y,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed + this.tile * 0.8,
              life: 0.75,
              maxLife: 0.75,
              size: Math.max(2, this.tile * 0.16),
              color: color
            });
          }
        };
        _proto.updateParticles = function updateParticles(dt) {
          if (this.particles.length === 0) return;
          var gravity = -this.tile * 3.2;
          for (var i = this.particles.length - 1; i >= 0; i--) {
            var p = this.particles[i];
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
        ;

        _proto.drawStatic = function drawStatic() {
          var pc = this.pcBg;
          this.bgGfx.clear();
          var left = -this.W / 2;
          var bottom = -this.H / 2;
          var top = this.H / 2;
          var u = pc.unit;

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
        };
        _proto.drawBoard = function drawBoard() {
          var pc = this.pcBoard;
          this.boardGfx.clear();
          var t = this.tile;
          if (t <= 0) return;
          var u = pc.unit;
          var l = this.boardLeft;
          var b = this.boardBottom;
          var w = this.boardW;
          var h = this.boardH;
          var band = u * 2;

          // 投影：两级方块台阶，向下错开，代替 roundRect 的柔和阴影
          pc.rect(l - band - u, b - band * 2, w + band * 2 + u, band, 0x000000, 55);
          pc.rect(l - band + u, b - band - u, w + band * 2, u, 0x000000, 70);

          // 石框：一圈石砖 + 四面明暗，看起来像地宫入口的石台边
          var fl = l - band;
          var fb = b - band;
          var fw = w + band * 2;
          var fh = h + band * 2;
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
          var stud = u * 3;
          var corners = [[fl, fb], [fl + fw - stud, fb], [fl, fb + fh - stud], [fl + fw - stud, fb + fh - stud]];
          for (var i = 0; i < corners.length; i++) {
            var cx = corners[i][0];
            var cy = corners[i][1];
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
          for (var x = 0; x < MAP_WIDTH; x++) {
            for (var y = 0; y < MAP_HEIGHT; y++) {
              var px = l + x * t;
              var py = b + (MAP_HEIGHT - 1 - y) * t;
              var cellSeed = hash(x, y, this.seed) & 0x7FFFFFFF;
              if (this.maze.isWall(x, y)) {
                paintWallBlock(pc, px, py, t, t, cellSeed);
              } else {
                paintFloorCell(pc, px, py, t, t, cellSeed, this.maze.inSealedRoom(x, y), (x + y) % 2 === 0);
              }
            }
          }
          pc.flush();
        }

        // =====================================================================
        // 绘制：搜索过程、路径、悬停、禁止标记
        // =====================================================================
        ;

        _proto.drawOverlay = function drawOverlay() {
          var pc = this.pcOverlay;
          this.overlayGfx.clear();
          var t = this.tile;
          if (t <= 0) return;
          var u = pc.unit;

          // A* 的 CLOSED 表（青色方块）与 OPEN 表（橙色方块）：全是方块，没有圆
          if (this.showVisited && this.visitedAlpha > 0) {
            var a = this.visitedAlpha;
            var size = Math.max(u * 2, Math.round(t * 0.34 / u) * u);
            var inner = Math.max(u, size - u * 2);
            var closedAlpha = Math.floor(150 * a);
            for (var i = 0; i < this.closed.length; i++) {
              var c = this.closed[i];
              if (this.maze.isWall(c.x, c.y)) continue;
              var p = this.cellCenter(c);
              var px = p.x - size / 2;
              var py = p.y - size / 2;
              pc.rect(px, py, size, size, 0x1E7B96, Math.floor(closedAlpha * 0.6));
              pc.rect(px + u, py + u, inner, inner, 0x4FD8FF, closedAlpha);
            }
            var frontSize = Math.max(u * 2, Math.round(t * 0.26 / u) * u);
            var frontAlpha = Math.floor(210 * Math.min(1, a * 1.8));
            for (var _i = 0; _i < this.frontier.length; _i++) {
              var _c = this.frontier[_i];
              if (this.maze.isWall(_c.x, _c.y)) continue;
              var _p = this.cellCenter(_c);
              var _px = _p.x - frontSize / 2;
              var _py = _p.y - frontSize / 2;
              pc.rect(_px, _py, frontSize, frontSize, 0xFFA22E, frontAlpha);
              pc.rect(_px + u, _py + u, frontSize - u * 2, frontSize - u * 2, 0xFFE0A0, frontAlpha);
            }
            pc.layer();
          }

          // A* 求出的路径：一条方块台阶带（奶油色）+ 每格中心一个白色节点方块
          if (this.path.length > 1) {
            for (var _i2 = 1; _i2 < this.path.length; _i2++) {
              var _a = this.cellCenter(this.path[_i2 - 1]);
              var b2 = this.cellCenter(this.path[_i2]);
              // 台阶块彼此重叠，因此用不透明色，免得重叠处叠出深色斑
              pc.stairLine(_a.x, _a.y, b2.x, b2.y, u * 2, u * 3, 0xFFF3C4, 255);
            }
            pc.layer();
            for (var _i3 = 0; _i3 < this.path.length; _i3++) {
              var _p2 = this.cellCenter(this.path[_i3]);
              pc.rect(_p2.x - u, _p2.y - u, u * 2, u * 2, 0xFFFFFF, 255);
            }
          }

          // 鼠标悬停的格子：四个角的 L 形方块，比 1px 描边更像像素光标
          if (this.hover) {
            var _c2 = this.hover;
            var _px2 = this.boardLeft + _c2.x * t;
            var _py2 = this.boardBottom + (MAP_HEIGHT - 1 - _c2.y) * t;
            var wall = this.maze.isWall(_c2.x, _c2.y);
            var len = Math.max(u * 2, Math.round(t * 0.22 / u) * u);
            this.drawBracket(pc, _px2, _py2, t, len, u, wall ? 0xFF8A7A : 0x9AF0FF, 220);
          }

          // 点到墙时的"禁止通行"标记：一个方块拼的粗叉
          if (this.forbid && this.forbidTimer > 0) {
            var _c3 = this.cellCenter(this.forbid);
            var n = Math.max(5, Math.round(t * 0.62 / u));
            this.drawCross(pc, _c3.x, _c3.y, n, 0xFF5C50);
          }
          pc.flush();
        }

        /**
         * 像素叉：按纹素逐行拼两条对角线，每步落一块 2×2 纹素，彼此重叠 1 格，
         * 所以笔画是连续的粗斜线。对角线上若用 stairLine，会因吸附出断续的方格。
         */;
        _proto.drawCross = function drawCross(pc, cx, cy, texels, value, alpha) {
          if (alpha === void 0) {
            alpha = 255;
          }
          var u = pc.unit;
          var n = Math.max(3, Math.round(texels));
          var left = Math.round(cx - n * u / 2);
          var bottom = Math.round(cy - n * u / 2);
          for (var j = 0; j + 1 < n; j++) {
            pc.rect(left + j * u, bottom + j * u, u * 2, u * 2, value, alpha);
            var k = n - 2 - j;
            if (k !== j) pc.rect(left + k * u, bottom + j * u, u * 2, u * 2, value, alpha);
          }
        }

        /** 像素光标：四个角各画一个 L 形方块，代替 Graphics 的描边矩形 */;
        _proto.drawBracket = function drawBracket(pc, px, py, size, len, th, value, alpha) {
          var l = Math.round(px);
          var b = Math.round(py);
          var s = Math.round(size);
          var k = Math.round(len);
          var w = Math.max(1, Math.round(th));
          var v = Math.max(1, k - w);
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
        ;

        _proto.drawActors = function drawActors() {
          var pc = this.pcActor;
          this.actorGfx.clear();
          if (this.tile <= 0) return;
          this.drawTreasure(pc);
          this.drawPlayer(pc);

          // 结算粒子：个头随寿命收缩的小方块，亮度同步衰减
          for (var i = 0; i < this.particles.length; i++) {
            var p = this.particles[i];
            var k = Math.max(0, p.life / p.maxLife);
            var s = Math.max(pc.unit, Math.round(p.size * (0.5 + 0.5 * k) / pc.unit) * pc.unit);
            pc.rect(p.x - s / 2, p.y - s / 2, s, s, p.color, Math.floor(255 * Math.min(1, k * 1.5)));
          }
          pc.flush();
        };
        _proto.drawTreasure = function drawTreasure(pc) {
          var t = this.tile;
          var u = pc.unit;
          var c = this.cellCenter(this.treasure);
          var bob = Math.round(Math.sin(this.time * 2.4) * t * 0.05 / u) * u;
          var cx = Math.round(c.x);
          var cy = Math.round(c.y) + bob;

          // 光晕：两圈切角方块，代替原来的圆形径向渐变
          pc.octagon(cx - t * 0.6, cy - t * 0.5, t * 1.2, t, u * 3, GOLD, 18);
          pc.octagon(cx - t * 0.42, cy - t * 0.34, t * 0.84, t * 0.68, u * 2, GOLD_LIGHT, 22);
          // 地面投影：方块化横条，代替 ellipse
          pc.stairShadow(cx, cy - t * 0.3, Math.max(u * 3, Math.round(t * 0.34 / u) * u), u, 0x000000, 0x000000, 85);

          // 宝箱本体：12 × 10 纹素的像素精灵，取整后约占 0.9 格宽
          var texel = Math.max(2, Math.round(t * 0.9 / CHEST_SPRITE.rows[0].length));
          drawSpriteCentered(pc, cx, cy, texel, CHEST_SPRITE);

          // 箱盖反光：一闪一闪的小方块
          var blink = Math.max(0, Math.sin(this.time * 3.4));
          var glint = Math.max(u, Math.round(t * 0.06 / u) * u);
          var gx = cx + Math.round(t * 0.1 / u) * u;
          var gy = cy + Math.round(t * 0.12 / u) * u;
          pc.rect(gx, gy, glint, glint, GOLD_LIGHT, Math.floor(235 * blink));
        };
        _proto.drawPlayer = function drawPlayer(pc) {
          var t = this.tile;
          var moving = this.state === MoveState.Moving;
          // 走路时两帧交替（并腿 / 分腿），停下就用第一帧
          var sprite = MAZE_HERO_WALK[moving && Math.floor(this.walkPhase) % 2 === 1 ? 1 : 0];
          // 精灵自己一套纹素：取整后让小人约占 0.82 格高，刚好不压到相邻格
          var texel = Math.max(2, Math.round(t * 0.82 / sprite.rows.length));
          var size = spriteSize(sprite, texel);
          var x = Math.round(this.player.x);
          var y = Math.round(this.player.y);
          // 每走一步抬一下脚，抬高一个纹素
          var hop = moving && Math.sin(this.walkPhase * 3) > 0 ? texel : 0;
          var bottom = pc.q(y - size.h / 2);

          // 影子：一格高的方块化横条，贴在脚下
          pc.stairShadow(x, bottom, Math.max(pc.unit * 3, Math.round(size.w * 0.34 / texel) * texel), pc.unit, 0x000000, 0x000000, 90);

          // 小人：左上角吸附到纹素网格，避免走起来抖半个像素
          drawSprite(pc, Math.round(x - size.w / 2), bottom + size.h + hop, texel, sprite);
        };
        return MazeScene;
      }(Component)) || _class));
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/PixelArt.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc'], function (exports) {
  var _createForOfIteratorHelperLoose, cclegacy, Color;
  return {
    setters: [function (module) {
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
      Color = module.Color;
    }],
    execute: function () {
      exports({
        bgUnit: bgUnit,
        col: col,
        dim: dim,
        drawSprite: drawSprite,
        drawSpriteCentered: drawSpriteCentered,
        hash: hash,
        paintCloud: paintCloud,
        paintFloorCell: paintFloorCell,
        paintMountainRange: paintMountainRange,
        paintPitColumn: paintPitColumn,
        paintSaw: paintSaw,
        paintSideColumn: paintSideColumn,
        paintSky: paintSky,
        paintSquareSun: paintSquareSun,
        paintStoneBlocks: paintStoneBlocks,
        paintWallBlock: paintWallBlock,
        rand01: rand01,
        rgb: rgb,
        snap: snap,
        spriteSize: spriteSize
      });
      cclegacy._RF.push({}, "7e89aCQ5VhESZZmYDjP1Oec", "PixelArt", undefined);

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
      var SKY = exports('SKY', [0x162452, 0x1E3468, 0x28467E, 0x345A94, 0x426EA8, 0x5484BA, 0x689CCA, 0x80B4DA, 0x9ACAE8, 0xB4DCF4]);
      /** 泥土 4 档（kDirt） */
      var DIRT = exports('DIRT', [0x8B6444, 0x7A563A, 0x96714C, 0x6B4A32]);
      /** 草皮 3 档（kGrass） */
      var GRASS = exports('GRASS', [0x7AAE44, 0x86B84C, 0x6FA03C]);
      /** 草皮细部 4 档（实验一顶层材质的 kShades） */
      var GRASS_TOP = exports('GRASS_TOP', [0x86B84C, 0x7AAE44, 0x93C45A, 0x6FA03C]);
      /** 沙子 4 档 */
      var SAND = exports('SAND', [0xE3D5A4, 0xD9C996, 0xEBDFB2, 0xCFBF8C]);
      /** 木板 / 土路 4 档 */
      var WOOD = exports('WOOD', [0x9C8158, 0x8E7350, 0xA98C63, 0x836A49]);
      /** 石头 4 档（kStone） */
      var STONE = exports('STONE', [0x8E8E8E, 0x7E7E7E, 0x9A9A9A, 0x747474]);
      /** 水 3 档（kWater） */
      var WATER = exports('WATER', [0x3F76E4, 0x3767D2, 0x4C84EC]);

      /** 通用点缀色 */
      var INK = exports('INK', 0x1B2030);
      var INK_SOFT = exports('INK_SOFT', 0x2E3550);
      var GRASS_DARK = exports('GRASS_DARK', 0x5E8A32);
      var GOLD = exports('GOLD', 0xD9A441);
      var GOLD_LIGHT = exports('GOLD_LIGHT', 0xFFF3B0);
      var GOLD_DEEP = exports('GOLD_DEEP', 0xB07A25);
      var EMBER = exports('EMBER', 0xB04A3A);

      /** 0xRRGGBB 组装 */
      function rgb(r, g, b) {
        return (r & 0xFF) << 16 | (g & 0xFF) << 8 | b & 0xFF;
      }

      /** 整体调暗 / 调亮，和实验一 pixel::Dim 一样按通道乘系数 */
      function dim(value, factor) {
        var r = Math.max(0, Math.min(255, Math.round((value >> 16 & 0xFF) * factor)));
        var g = Math.max(0, Math.min(255, Math.round((value >> 8 & 0xFF) * factor)));
        var b = Math.max(0, Math.min(255, Math.round((value & 0xFF) * factor)));
        return r << 16 | g << 8 | b;
      }
      var colorCache = new Map();

      /** 缓存 Color 对象：每帧要赋值几百次，避免反复 new */
      function col(value, alpha) {
        if (alpha === void 0) {
          alpha = 255;
        }
        var a = Math.max(0, Math.min(255, Math.round(alpha)));
        var key = (value & 0xFFFFFF) * 256 + a;
        var c = colorCache.get(key);
        if (!c) {
          c = new Color(value >> 16 & 0xFF, value >> 8 & 0xFF, value & 0xFF, a);
          colorCache.set(key, c);
        }
        return c;
      }

      /**
       * 整数哈希（与实验一 pixel::Hash 同一套常量）。
       * 用来生成稳定的随机纹理：同一格每一帧的噪点位置都一样，画面不会"沸腾"。
       */
      function hash(x, y, seed) {
        var h = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 2246822519);
        h = Math.imul(h ^ h >>> 13, 1274126177);
        return (h ^ h >>> 16) >>> 0;
      }

      /** [0, 1) 的稳定伪随机 */
      function rand01(x, y, seed) {
        return (hash(x, y, seed) & 0xFFFFFF) / 16777216;
      }

      /** 背景方块尺寸：约 画布宽 / 180，取 4~12 之间的偶数（实验一 pixel::BgUnit） */
      function bgUnit(width) {
        var unit = Math.floor(width / 180 / 2) * 2;
        return Math.max(4, Math.min(12, unit));
      }

      /** 把坐标吸附到指定网格上 */
      function snap(value, size) {
        if (size <= 0) return Math.round(value);
        return Math.round(value / size) * size;
      }

      // =====================================================================
      // 二、像素画布：同色合批 + 基础笔刷
      // =====================================================================
      var PixelCanvas = exports('PixelCanvas', /*#__PURE__*/function () {
        function PixelCanvas(g, unit) {
          if (unit === void 0) {
            unit = 2;
          }
          this.g = void 0;
          /** 基础纹素边长（像素）。实验二 / 三都用 2，和实验一的 2×1 纹素观感一致 */
          this.unit = void 0;
          this.groups = new Map();
          this.order = [];
          this.g = g;
          this.unit = Math.max(1, Math.round(unit));
        }

        /** 吸附到本画布的纹素网格 */
        var _proto = PixelCanvas.prototype;
        _proto.q = function q(value) {
          return Math.round(value / this.unit) * this.unit;
        }

        /** 一个整像素矩形；坐标与宽高都取整，保证边缘干净不糊 */;
        _proto.rect = function rect(x, y, w, h, value, alpha) {
          if (alpha === void 0) {
            alpha = 255;
          }
          var rw = Math.round(w);
          var rh = Math.round(h);
          if (rw <= 0 || rh <= 0) return;
          var a = Math.max(0, Math.min(255, Math.round(alpha)));
          var key = (value & 0xFFFFFF) * 256 + a;
          var bucket = this.groups.get(key);
          if (!bucket) {
            bucket = {
              color: col(value, a),
              rects: []
            };
            this.groups.set(key, bucket);
            this.order.push(key);
          }
          bucket.rects.push(Math.round(x), Math.round(y), rw, rh);
        }

        /** 画一个纹素 */;
        _proto.texel = function texel(x, y, value, alpha) {
          if (alpha === void 0) {
            alpha = 255;
          }
          this.rect(x, y, this.unit, this.unit, value, alpha);
        }

        /**
         * 铺噪点：逐行合并同色游程（实验一 FillNoise 的写法）。
         * 相比一个纹素一个矩形，矩形数量能少一半以上。
         */;
        _proto.noise = function noise(x, y, w, h, seed, shades, alpha) {
          if (alpha === void 0) {
            alpha = 255;
          }
          var u = this.unit;
          var cols = Math.max(1, Math.round(w / u));
          var rows = Math.max(1, Math.round(h / u));
          for (var j = 0; j < rows; j++) {
            var start = 0;
            var shade = shades[hash(start, j, seed) % shades.length];
            for (var i = 1; i <= cols; i++) {
              var next = i < cols ? shades[hash(i, j, seed) % shades.length] : -1;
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
         */;
        _proto.noiseCoarse = function noiseCoarse(x, y, w, h, seed, shades, stepUnits, alpha) {
          if (stepUnits === void 0) {
            stepUnits = 3;
          }
          if (alpha === void 0) {
            alpha = 255;
          }
          var u = this.unit * Math.max(1, Math.round(stepUnits));
          var cols = Math.max(1, Math.round(w / u));
          var rows = Math.max(1, Math.round(h / u));
          for (var j = 0; j < rows; j++) {
            var start = 0;
            var shade = shades[hash(start, j, seed) % shades.length];
            for (var i = 1; i <= cols; i++) {
              var next = i < cols ? shades[hash(i, j, seed) % shades.length] : -1;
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
         */;
        _proto.octagon = function octagon(x, y, w, h, cut, value, alpha) {
          if (alpha === void 0) {
            alpha = 255;
          }
          var c = Math.max(0, Math.min(Math.round(cut), Math.floor(Math.min(w, h) / 2)));
          if (c <= 0) {
            this.rect(x, y, w, h, value, alpha);
            return;
          }
          var s = Math.max(1, Math.round(c / 2));
          var bands = [[s, c], [c - s, s], [h - 2 * c, 0], [c - s, s], [s, c]];
          var by = y;
          for (var _i = 0, _bands = bands; _i < _bands.length; _i++) {
            var band = _bands[_i];
            var bh = band[0];
            var inset = band[1];
            if (bh > 0) this.rect(x + inset, by, w - 2 * inset, bh, value, alpha);
            by += bh;
          }
        }

        /** 像素面板：一层描边 + 一层填充，四角切掉（MC 风格 GUI） */;
        _proto.panel = function panel(x, y, w, h, fill, edge, alpha, cut, border) {
          if (alpha === void 0) {
            alpha = 235;
          }
          if (cut === void 0) {
            cut = 4;
          }
          if (border === void 0) {
            border = 2;
          }
          var b = Math.max(1, Math.round(border));
          this.octagon(x, y, w, h, cut, edge, alpha);
          this.octagon(x + b, y + b, w - 2 * b, h - 2 * b, Math.max(0, cut - b), fill, alpha);
        }

        /** 方块化投影：横条逐级收窄，代替 ellipse 阴影 */;
        _proto.stairShadow = function stairShadow(cx, baseY, halfW, halfH, outer, inner, alpha) {
          if (alpha === void 0) {
            alpha = 255;
          }
          var u = this.unit;
          var rows = Math.max(1, Math.round(halfH * 2 / u));
          for (var i = 0; i < rows; i++) {
            var dy = Math.abs((i + 0.5) / rows * 2 - 1);
            var k = Math.sqrt(Math.max(0, 1 - dy * dy));
            var w = Math.round(halfW * k / u) * u;
            if (w <= 0) continue;
            var y = baseY - halfH + i * u;
            this.rect(cx - w, y, w * 2, u, outer, alpha);
            var innerW = w - u;
            if (innerW > 0) this.rect(cx - innerW, y, innerW * 2, u, inner, alpha);
          }
        }

        /**
         * 台阶线：用一串方块代替斜线（A* 路径、禁止标记都靠它）。
         */;
        _proto.stairLine = function stairLine(x1, y1, x2, y2, step, size, value, alpha) {
          if (alpha === void 0) {
            alpha = 255;
          }
          var u = Math.max(1, Math.round(size));
          var dist = Math.hypot(x2 - x1, y2 - y1);
          var count = Math.max(1, Math.floor(dist / Math.max(1, step)));
          for (var i = 0; i <= count; i++) {
            var t = count === 0 ? 0 : i / count;
            var px = snap(x1 + (x2 - x1) * t - u / 2, u);
            var py = snap(y1 + (y2 - y1) * t - u / 2, u);
            this.rect(px, py, u, u, value, alpha);
          }
        }

        /** 提交这一层：相同颜色的矩形只发一次 fill */;
        _proto.flush = function flush() {
          var g = this.g;
          for (var _iterator = _createForOfIteratorHelperLoose(this.order), _step; !(_step = _iterator()).done;) {
            var key = _step.value;
            var bucket = this.groups.get(key);
            if (!bucket || bucket.rects.length === 0) continue;
            g.fillColor = bucket.color;
            var r = bucket.rects;
            for (var i = 0; i < r.length; i += 4) {
              g.rect(r[i], r[i + 1], r[i + 2], r[i + 3]);
            }
            g.fill();
          }
          this.groups.clear();
          this.order.length = 0;
        }

        /** 分层边界：先落盘再画上层，保证批次先后顺序和视觉遮挡关系一致 */;
        _proto.layer = function layer() {
          this.flush();
        };
        return PixelCanvas;
      }());

      // =====================================================================
      // 三、精灵：用字符表拼像素画（一个字符 = 一个纹素）
      // =====================================================================
      /** 把精灵画到 (left, top) —— top 是精灵最上面一条纹素的上沿 */
      function drawSprite(pc, left, top, texel, sprite, flip, alpha) {
        if (flip === void 0) {
          flip = false;
        }
        if (alpha === void 0) {
          alpha = 255;
        }
        var rows = sprite.rows;
        var cols = rows[0].length;
        for (var j = 0; j < rows.length; j++) {
          var row = rows[j];
          var i = 0;
          while (i < cols) {
            var ch = row.charAt(i);
            if (ch === '.' || ch === ' ') {
              i++;
              continue;
            }
            var end = i + 1;
            while (end < cols && row.charAt(end) === ch) end++;
            var value = sprite.palette[ch];
            if (value !== undefined) {
              var ci = flip ? cols - end : i;
              pc.rect(left + ci * texel, top - (j + 1) * texel, (end - i) * texel, texel, value, alpha);
            }
            i = end;
          }
        }
      }

      /** 以 (cx, cy) 为中心画精灵（cy 是精灵中心） */
      function drawSpriteCentered(pc, cx, cy, texel, sprite, flip, alpha) {
        if (flip === void 0) {
          flip = false;
        }
        if (alpha === void 0) {
          alpha = 255;
        }
        var w = sprite.rows[0].length * texel;
        var h = sprite.rows.length * texel;
        drawSprite(pc, Math.round(cx - w / 2), Math.round(cy + h / 2), texel, sprite, flip, alpha);
      }

      /** 精灵尺寸（像素） */
      function spriteSize(sprite, texel) {
        return {
          w: sprite.rows[0].length * texel,
          h: sprite.rows.length * texel
        };
      }

      // ---- 主角：兜帽短披风的小跑者（12 纹素宽 × 26 纹素高） ----
      // 上半身固定，腿部分 4 帧循环，配合身体起伏就是一段像素跑步动画。
      var HERO_HEAD = ['....rrrr....', '...rRRRRr...', '..rRRRRRRr..', '..rRkkkkRr..', '..rRkKKkRr..', '..rRkekeRr..', '..rRkkkkRr..', '...rkkkkr...', '....ssss....', '...sSSSSs...', '...bbbbbb...', '..Bbbbbbbd..', '..Bbbggbbd..', '..Bbbbbbbd..', '..Bbbbbbbd..', '...bbbbbb...', '...pppppp...', '...pp..pp...'];
      var HERO_LEGS_TOGETHER = ['...pp..pp...', '...pp..pp...', '...PP..PP...', '...pp..pp...', '...pp..pp...', '...oo..oo...', '..ooo..ooo..', '............'];
      var HERO_LEGS_APART = ['..pp....pp..', '..pp....pp..', '..PP....PP..', '.pp......pp.', '.pp......pp.', '.oo......oo.', 'ooo......ooo', '............'];
      var HERO_LEGS_JUMP = ['...pp..pp...', '..pp....pp..', '..oo....pp..', '.ooo.....oo.', '............', '............', '............', '............'];
      var HERO_PALETTE = {
        r: 0xA33A32,
        // 兜帽暗面
        R: 0xC4503F,
        // 兜帽亮面
        k: 0xC79B72,
        // 皮肤
        K: 0xE3B98D,
        // 皮肤高光
        e: 0x2A1F1A,
        // 眼睛
        s: 0xD9433B,
        // 围巾
        S: 0xEF6A57,
        // 围巾亮面
        b: 0x2E7D8F,
        // 上衣
        B: 0x3E9FB0,
        // 上衣亮面
        d: 0x1F5A68,
        // 上衣暗面
        g: 0xD9A441,
        // 腰带
        p: 0x3B4B8C,
        // 裤子
        P: 0x4E61A8,
        // 裤子亮面
        o: 0x4A3323 // 靴子
      };

      // ---- 星币：3 帧旋转（正面 → 侧面 → 竖边），靠换图而不是插值 ----
      var COIN_PALETTE = {
        o: GOLD_DEEP,
        y: 0xFFD24A,
        w: GOLD_LIGHT
      };
      var COIN_FRAMES = exports('COIN_FRAMES', [{
        palette: COIN_PALETTE,
        rows: ['............', '....oooo....', '..ooyyyyoo..', '.oyywwyyyyo.', '.oywyyyyyyo.', '.oyyyyyyyyo.', '.oyyyyyyyyo.', '.oyyyyyyyyo.', '..oyyyyyyo..', '....oooo....', '............', '............']
      }, {
        palette: COIN_PALETTE,
        rows: ['............', '.....oo.....', '....oyyo....', '...oywyyo...', '...oyyyyo...', '...oyyyyo...', '...oyyyyo...', '...oyyyyo...', '....oyyo....', '.....oo.....', '............', '............']
      }, {
        palette: COIN_PALETTE,
        rows: ['............', '.....oo.....', '.....oo.....', '....oyyo....', '....oyyo....', '....oyyo....', '....oyyo....', '....oyyo....', '.....oo.....', '.....oo.....', '............', '............']
      }]);

      // ---- 宝箱：实验三的奖励（箱盖 / 箱体 / 金搭扣） ----
      var CHEST_SPRITE = exports('CHEST_SPRITE', {
        palette: {
          d: 0x4A3320,
          w: 0x9C6B38,
          W: 0xC08A4A,
          g: GOLD,
          G: GOLD_LIGHT
        },
        rows: ['..dddddddd..', '.dwwwwwwwwd.', '.dwWWWWWWwd.', '.dwwwwwwwwd.', '.dgggGGgggd.', '.dgggGGgggd.', '.dwwwwwwwwd.', '.dwwwwwwwwd.', '.dddddddddd.', '............']
      });

      // ---- 迷宫冒险者：实验三的主角（8 纹素宽 × 11 纹素高） ----
      // 上半身固定，只有两条腿换色块，两帧一循环就是走路动画。
      var MAZE_HERO_PALETTE = {
        r: 0xC44C42,
        // 帽子
        R: 0x8E3A34,
        // 帽子暗面
        f: 0xFFE2B4,
        // 皮肤
        k: 0x2A3040,
        // 眼睛
        b: 0x3E9FB0,
        // 上衣亮面
        B: 0x2E7D8F,
        // 上衣暗面
        g: GOLD,
        // 腰带
        p: 0x3B4B8C,
        // 裤子
        o: 0x4A3323 // 靴子
      };

      var MAZE_HERO_BODY = ['..rrrr..', '.rrrrrr.', '.RrrrrR.', '..ffff..', '..fkfk..', '..ffff..', '.bbbbbb.', 'BbbbbbbB', '.BBBBBB.', '..gggg..'];
      function mazeHeroSprite(legs) {
        return {
          rows: MAZE_HERO_BODY.concat(legs),
          palette: MAZE_HERO_PALETTE
        };
      }

      /** 站立（待在原地时用） */
      var MAZE_HERO_IDLE = exports('MAZE_HERO_IDLE', mazeHeroSprite(['..p..p..', '..o..o..']));
      /** 走路两帧：并腿 / 分腿交替 */
      var MAZE_HERO_WALK = exports('MAZE_HERO_WALK', [mazeHeroSprite(['..p..p..', '..o..o..']), mazeHeroSprite(['.pp..pp.', '.oo..oo.'])]);
      /** 冒险者精灵的纹素尺寸（宽 × 高） */
      var MAZE_HERO_SPRITE_COLS = exports('MAZE_HERO_SPRITE_COLS', 8);
      var MAZE_HERO_SPRITE_ROWS = exports('MAZE_HERO_SPRITE_ROWS', 11);

      // ---- 木箱：实验二的障碍 1（暗边 + 亮面 + 交叉木条） ----
      var CRATE_SPRITE = exports('CRATE_SPRITE', {
        palette: {
          d: 0x6B4A2A,
          w: 0x9C8158,
          W: 0xBCA17A
        },
        rows: ['dddddddddddd', 'dWWWWWWWWWWd', 'dwdwwwwwwdwd', 'dwwdwwwwdwwd', 'dwwwdwwdwwwd', 'dwwwwddwwwwd', 'dwwwwddwwwwd', 'dwwwdwwdwwwd', 'dwwdwwwwdwwd', 'dwdwwwwwwdwd', 'dwwwwwwwwwwd', 'dddddddddddd']
      });

      // ---- 石刺：实验二的障碍 0 ----
      var SPIKE_SPRITE = exports('SPIKE_SPRITE', {
        palette: {
          L: 0xC8CEDC,
          s: STONE[2],
          d: 0x545A6E
        },
        rows: ['.....LL.....', '....LssL....', '....LssL....', '...LssssL...', '...LssssL...', '..LssssssL..', '..LssssssL..', '.LssssssssL.', 'LLLLLLLLLLLL', 'dddddddddddd']
      });
      function heroSprite(legs) {
        return {
          rows: HERO_HEAD.concat(legs),
          palette: HERO_PALETTE
        };
      }

      /** 4 帧跑步循环（0 / 2 帧并腿，1 / 3 帧分腿，左右交替） */
      var HERO_RUN = exports('HERO_RUN', [heroSprite(HERO_LEGS_TOGETHER), heroSprite(HERO_LEGS_APART), heroSprite(HERO_LEGS_TOGETHER), heroSprite(HERO_LEGS_APART)]);
      /** 起跳 / 下落时收腿 */
      var HERO_JUMP = exports('HERO_JUMP', heroSprite(HERO_LEGS_JUMP));

      /** 主角精灵的纹素尺寸（宽 × 高），调用方据此算包围盒 */
      var HERO_SPRITE_COLS = exports('HERO_SPRITE_COLS', 12);
      var HERO_SPRITE_ROWS = exports('HERO_SPRITE_ROWS', 26);

      // =====================================================================
      // 四、天空 / 太阳 / 云 / 远山（实验二、实验三共用背景）
      // =====================================================================

      /**
       * 天空：10 档横向色带 + 色带交界处一格棋盘抖动。
       * 实验一 Sky() 的色带是纯色块，这里用抖动代替渐变，远看更接近 MC 的天空。
       */
      function paintSky(pc, left, bottom, w, h, palette, dither) {
        if (palette === void 0) {
          palette = SKY;
        }
        if (dither === void 0) {
          dither = true;
        }
        var u = pc.unit;
        var levels = palette.length;
        var bandH = Math.max(u, Math.ceil(h / levels / u) * u);
        var top = bottom + h;
        for (var i = 0; i < levels && top > bottom; i++) {
          var bh = Math.min(bandH, top - bottom);
          var y0 = top - bh;
          pc.rect(left, y0, w, bh, palette[i]);
          if (dither && i + 1 < levels && bh >= u) {
            // 交界处每 4 格点一格下一档颜色，形成 50% 的棋盘过渡
            var step = 4 * u;
            for (var x = left; x < left + w; x += step) {
              var width = Math.min(2 * u, left + w - x);
              if (width > 0) pc.rect(x, y0, width, u, palette[i + 1]);
            }
          }
          top = y0;
        }
        if (top > bottom) pc.rect(left, bottom, w, top - bottom, palette[levels - 1]);
      }

      /** 方形太阳：两层切角方块 + 外两圈半透明光晕（实验一 Sun() 的方块版） */
      function paintSquareSun(pc, cx, cy, unit) {
        var u = Math.max(2, Math.round(unit));
        var left = Math.round(cx - 5 * u);
        var bottom = Math.round(cy - 5 * u);
        // 光晕用两层低透明度的大方块，代替 radial gradient，边缘依旧是台阶
        pc.octagon(left - 2 * u, bottom - 2 * u, 14 * u, 14 * u, 2 * u, 0xFFF6C4, 45);
        pc.octagon(left - u, bottom - u, 12 * u, 12 * u, u, 0xFFF0A8, 85);
        pc.octagon(left, bottom, 10 * u, 10 * u, u, 0xF8F0B2);
        pc.octagon(left + u, bottom + u, 8 * u, 8 * u, u, 0xFFFCD6);
      }

      /** 云的行形状：[dx, 行号, 宽度]（行号 0 在最上面） */
      var CLOUD_SHAPES = [[[-2, 0, 5], [-5, 1, 10], [-6, 2, 12]], [[-1, 0, 4], [-4, 1, 9], [-5, 2, 11]], [[-4, 0, 3], [2, 0, 3], [-6, 1, 12], [-4, 2, 9]]];

      /** 方块云：三条横向色块 + 阶梯状轮廓，不做椭圆 */
      function paintCloud(pc, cx, bottomY, unit, variant, alpha) {
        if (alpha === void 0) {
          alpha = 200;
        }
        var u = Math.max(2, Math.round(unit));
        var shape = CLOUD_SHAPES[(variant % CLOUD_SHAPES.length + CLOUD_SHAPES.length) % CLOUD_SHAPES.length];
        var top = bottomY + 3 * u;
        for (var _iterator2 = _createForOfIteratorHelperLoose(shape), _step2; !(_step2 = _iterator2()).done;) {
          var piece = _step2.value;
          var dx = piece[0];
          var row = piece[1];
          var width = piece[2];
          var x = snap(cx + dx * u, u);
          var y = top - (row + 1) * u;
          var value = row === 0 ? 0xFFFFFF : 0xF7FBFF;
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
      function paintMountainRange(pc, left, right, baseY, bottomY, unit, amplitude, offset, seed, body, light, shade, dark) {
        var u = Math.max(2, Math.round(unit));
        var amp = Math.max(u, amplitude);
        var phase1 = rand01(1, 1, seed);
        var phase2 = rand01(2, 3, seed);
        var tri = function tri(v) {
          var f = v - Math.floor(v);
          return 1 - Math.abs(2 * f - 1);
        };
        var startX = Math.floor(left / u) * u;
        for (var x = startX; x < right; x += u) {
          var t = (x + offset) / 1200;
          var ridge = 0.45 * tri(t * 3.1 + phase1) + 0.35 * tri(t * 6.7 + phase2) + 0.20 * tri(t * 11.3 + phase1 * 0.5);
          var blocks = Math.max(1, Math.round((0.30 + ridge * 0.70) * amp / u));
          var topY = baseY + blocks * u;
          var height = topY - bottomY;
          var h1 = topY - Math.max(u, Math.round(height * 0.40 / u) * u);
          var h2 = topY - Math.max(2 * u, Math.round(height * 0.75 / u) * u);
          var x1 = Math.min(x + u, right);
          var cw = x1 - x;
          pc.rect(x, h1, cw, topY - h1, body);
          pc.rect(x, h2, cw, h1 - h2, shade);
          pc.rect(x, bottomY, cw, h2 - bottomY, dark);
          // 两档色阶交界处按列奇偶交错一格，交界线就不会是笔直的一条硬边
          if ((x / u & 1) === 0) {
            pc.rect(x, h1 - u, cw, u, shade);
            pc.rect(x, h2 - u, cw, u, dark);
          }
          // 山脊顶端压一档高光，再随机点几块暗色颗粒当岩石
          pc.rect(x, topY - u, cw, u, light);
          if ((hash(x / u, 7, seed) & 3) === 0) {
            pc.rect(x, topY - 3 * u, cw, u, dark);
          }
          var rows = Math.max(1, Math.round(height / u));
          var gx = x / u;
          // 岩石颗粒：只在一半的列上点 1~2 块，密度降下来更像山体而不是麻点
          if ((hash(gx, 11, seed) & 1) === 0) {
            var grain = 3 + hash(gx, 17, seed) % Math.max(1, rows - 3);
            var gy = topY - (grain + 1) * u;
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
      var TILE_GRASS = exports('TILE_GRASS', 0);
      var TILE_ROCK = exports('TILE_ROCK', 1);
      var TILE_SAND = exports('TILE_SAND', 2);
      var TILE_PIT = exports('TILE_PIT', 3);

      /**
       * 石砖面：每行两块石头 + 1px 砖缝，砖块按哈希取 4 档灰度。
       * 实验一的 StoneTex 立面就是这个思路，这里补了一条顶面高光。
       */
      function paintStoneBlocks(pc, x, bottom, w, h, seed, brightness, maxRows) {
        if (brightness === void 0) {
          brightness = 1;
        }
        if (maxRows === void 0) {
          maxRows = 64;
        }
        var u = pc.unit;
        if (w <= 0 || h <= 0) return;
        var cw = Math.max(2 * u, Math.round(w / 2 / u) * u);
        var ch = Math.max(2 * u, Math.round(cw * 0.62 / u) * u);
        pc.rect(x, bottom, w, h, dim(0x585858, brightness));
        var row = 0;
        for (var cy = bottom; cy < bottom + h && row < maxRows; cy += ch, row++) {
          var offset = (row & 1) === 0 ? 0 : Math.round(cw / 2 / u) * u;
          for (var cx = x - cw + offset; cx < x + w; cx += cw) {
            var sx = Math.max(x, cx + 1);
            var ex = Math.min(x + w, cx + cw);
            var sy = Math.max(bottom, cy + 1);
            var ey = Math.min(bottom + h, cy + ch);
            if (ex - sx < 2 || ey - sy < 2) continue;
            var s = hash(Math.round(cx / u), Math.round(cy / u), seed);
            pc.rect(sx, sy, ex - sx, ey - sy, dim(STONE[s % STONE.length], brightness));
            pc.rect(sx, ey - 1, ex - sx, 1, dim(0xB6B6B6, brightness));
            if ((s & 3) === 0) {
              var cw2 = Math.min(3, ex - sx - 4);
              if (cw2 > 0) pc.rect(sx + 2, sy + 2, cw2, 2, dim(0x6A6A6A, brightness));
            }
          }
        }
      }

      /**
       * 实验二的横版地面列：从 bottomY 铺到 topY（topY 就是玩家站的那条线）。
       * 草/沙/岩三种材质各有一套色表，最上面一层都是实验一的同款"顶面"色阶。
       */
      function paintSideColumn(pc, x, bottomY, w, topY, kind, seed) {
        var u = pc.unit;
        var h = topY - bottomY;
        if (h <= 0) return;
        var cols = Math.max(1, Math.round(w / u));
        var rowsTotal = Math.max(1, Math.round(h / u));
        if (kind === TILE_GRASS) {
          pc.rect(x, bottomY, w, h, DIRT[0]);
          // 整面粗颗粒：3 格一采样，既有噪点质感又不会堆出上万个矩形
          pc.noiseCoarse(x, bottomY, w, h, seed, DIRT, 3);
          // 三条横向层理，越往下越暗，看起来像压实的土层
          for (var i = 1; i <= 3; i++) {
            var y = topY - Math.round(h * i / 4 / u) * u;
            if (y > bottomY + u) pc.rect(x, y, w, u, DIRT[3]);
          }
          // 碎石：全高撒 10 块 1~2 格宽的小石头
          for (var k = 0; k < 10; k++) {
            var px = x + hash(k, 11, seed) % cols * u;
            var range = Math.max(1, rowsTotal - 2);
            var py = bottomY + u + hash(k, 12, seed) % range * u;
            var sw = Math.min((1 + (hash(k, 13, seed) & 1)) * u, x + w - px);
            pc.rect(px, py, sw, u, (k & 1) === 0 ? DIRT[1] : DIRT[2]);
          }
          // 草皮：下沿按格锯齿，深度 3~5 纹素
          for (var _i2 = 0; _i2 < cols; _i2++) {
            var depth = 3 + hash(_i2, 5, seed) % 3;
            var value = GRASS_TOP[hash(_i2, 6, seed) % GRASS_TOP.length];
            pc.rect(x + _i2 * u, topY - depth * u, u, depth * u, value);
            pc.rect(x + _i2 * u, topY - depth * u, u, u, GRASS_DARK);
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
          for (var _i3 = 1; _i3 <= 3; _i3++) {
            var _y = topY - Math.round(h * _i3 / 4 / u) * u;
            if (_y > bottomY + u) pc.rect(x, _y, w, u, SAND[2]);
          }
          pc.rect(x, topY - 2 * u, w, u, SAND[2]);
          pc.rect(x, topY - u, w, u, 0xEBDFB2);
          return;
        }
        paintPitColumn(pc, x, bottomY, w, topY);
      }

      /** 深坑：几乎是黑的竖井 + 几层横向层理 + 底部余烬 */
      function paintPitColumn(pc, x, bottomY, w, topY, seed) {
        var u = pc.unit;
        var h = topY - bottomY;
        if (h <= 0) return;
        pc.rect(x, bottomY, w, h, 0x141320);
        // 洞壁层理：越往下越暗
        for (var i = 0; i < 4; i++) {
          var y = topY - (6 + i * 7) * u;
          if (y - 2 * u <= bottomY) break;
          pc.rect(x, y, w, 2 * u, i === 0 ? 0x2A2233 : 0x1D1828);
          for (var bx = x; bx < x + w; bx += 4 * u) {
            var width = Math.min(2 * u, x + w - bx);
            pc.rect(bx, y - u, width, u, 0x2A2233);
          }
        }
        // 底部余烬：两点暖色，暗示下面还有东西
        var emberY = bottomY + Math.max(4, Math.round(h * 0.18));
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
      function paintSaw(pc, cx, cy, radius, texel, phase) {
        var u = Math.max(1, Math.round(texel));
        var r = Math.max(4 * u, radius);
        var outer = Math.max(2 * u, Math.round(r * 0.78 / u) * u);
        for (var i = 0; i < 8; i++) {
          var a = phase + i * Math.PI / 4;
          var tx = snap(cx + Math.cos(a) * (outer + u * 0.5), u);
          var ty = snap(cy + Math.sin(a) * (outer + u * 0.5), u);
          pc.rect(tx - u, ty - u, 2 * u, 2 * u, 0x7E879E);
          pc.rect(tx - u, ty, u, u, 0xA6B0C6);
        }
        pc.octagon(cx - outer, cy - outer, outer * 2, outer * 2, Math.max(u, Math.round(outer / 2)), 0x7E879E);
        var inner = Math.max(2 * u, Math.round(outer * 0.74 / u) * u);
        pc.octagon(cx - inner, cy - inner, inner * 2, inner * 2, Math.max(u, Math.round(inner / 2)), 0xA6B0C6);
        // 左上受光 / 右下背光，只在轮盘上，和齿的转动无关
        pc.rect(cx - inner, cy + inner - u, u, u, 0xC8CEDC);
        pc.rect(cx - inner + u, cy + inner - 2 * u, u, u, 0xC8CEDC);
        pc.rect(cx + inner - u, cy - inner, u, u, 0x5E6478);
        var hub = Math.max(u, Math.round(outer * 0.3 / u) * u);
        pc.rect(cx - hub, cy - hub, hub * 2, hub * 2, 0x3C4258);
        pc.rect(cx - hub, cy + hub - u, hub * 2, u, 0x2A2F42);
        pc.rect(cx - hub, cy - hub, u, u, GOLD);
        pc.rect(cx + hub - u, cy + hub - u, u, u, GOLD_DEEP);
      }

      /**
       * 实验三的墙体：顶视的石头立方体。
       * 外圈一圈暗色当墙脚阴影，中间是石砖面，左 / 上亮边、右 / 下暗边。
       */
      function paintWallBlock(pc, x, bottomY, w, h, seed) {
        if (w <= 2 || h <= 2) return;
        var inset = Math.max(1, Math.round(Math.min(w, h) * 0.08));
        pc.rect(x, bottomY, w, h, 0x3A3A3A);
        paintStoneBlocks(pc, x + inset, bottomY + inset * 2, w - 2 * inset, h - 3 * inset, seed, 1, 2);
        pc.rect(x + inset, bottomY + h - inset - 1, w - 2 * inset, 1, 0xC0C0C0);
        pc.rect(x + inset, bottomY + inset * 2, 1, h - 3 * inset, 0xB0B0B0);
        pc.rect(x + w - inset - 1, bottomY + inset * 2, 1, h - 3 * inset, 0x4A4A4A);
        pc.rect(x + inset, bottomY + inset, w - 2 * inset, 1, 0x2E2E2E);
      }

      /** 实验三的地板：沙子（或密室暗红石）方块 + 沙粒 + 1px 格子缝 */
      function paintFloorCell(pc, x, bottomY, w, h, seed, sealed, checker) {
        var u = pc.unit;
        if (w <= 0 || h <= 0) return;
        var base = sealed ? checker ? 0x6B3A46 : 0x5F3340 : checker ? SAND[1] : SAND[3];
        pc.rect(x, bottomY, w, h, base);
        var cols = Math.max(1, Math.round(w / u));
        var rows = Math.max(1, Math.round(h / u));
        var grain = sealed ? [0x7E4652, 0x5A2E3A, 0x8C4A56] : [SAND[0], SAND[2], SAND[3]];
        for (var k = 0; k < 5; k++) {
          var px = x + hash(k, 1, seed) % cols * u;
          var py = bottomY + hash(k, 2, seed) % rows * u;
          pc.rect(px, py, u, u, grain[hash(k, 3, seed) % grain.length]);
        }
        // 格子缝：1px 暗线，把地板切成一块块
        pc.rect(x, bottomY, w, 1, sealed ? 0x40202A : 0xB9A472);
        pc.rect(x, bottomY, 1, h, sealed ? 0x40202A : 0xB9A472);
        if (sealed) {
          // 密室：用方块拼一个叉，提醒"这一格走不进去"
          var size = Math.max(2, Math.round(Math.min(w, h) * 0.08 / u) * u);
          pc.stairLine(x + w * 0.3, bottomY + h * 0.3, x + w * 0.7, bottomY + h * 0.7, size, size + 2, 0x3A1A24, 210);
          pc.stairLine(x + w * 0.3, bottomY + h * 0.7, x + w * 0.7, bottomY + h * 0.3, size, size + 2, 0x3A1A24, 210);
          pc.stairLine(x + w * 0.3, bottomY + h * 0.3, x + w * 0.7, bottomY + h * 0.7, size, size, 0xE06878, 230);
          pc.stairLine(x + w * 0.3, bottomY + h * 0.7, x + w * 0.7, bottomY + h * 0.3, size, size, 0xE06878, 230);
        }
      }
      cclegacy._RF.pop();
    }
  };
});

(function(r) {
  r('virtual:///prerequisite-imports/main', 'chunks:///_virtual/main'); 
})(function(mid, cid) {
    System.register(mid, [cid], function (_export, _context) {
    return {
        setters: [function(_m) {
            var _exportObj = {};

            for (var _key in _m) {
              if (_key !== "default" && _key !== "__esModule") _exportObj[_key] = _m[_key];
            }
      
            _export(_exportObj);
        }],
        execute: function () { }
    };
    });
});