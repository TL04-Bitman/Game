System.register("chunks:///_virtual/HeroRun.ts", ['./rollupPluginModLoBabelHelpers.js', 'cc', './PixelArt.ts'], function (exports) {
  var _inheritsLoose, _createForOfIteratorHelperLoose, cclegacy, _decorator, profiler, UITransform, input, Input, Color, Node, Layers, Graphics, Label, KeyCode, view, EventMouse, sys, Component, snap, rgb, paintSky, bgUnit, paintSquareSun, paintCloud, paintMountainRange, TILE_PIT, paintPitColumn, hash, paintSideColumn, TILE_GRASS, COIN_FRAMES, drawSpriteCentered, SPIKE_SPRITE, CRATE_SPRITE, paintSaw, HERO_RUN, drawSprite, HERO_SPRITE_COLS, GOLD, GOLD_LIGHT, rand01, PixelCanvas, HERO_JUMP;
  return {
    setters: [function (module) {
      _inheritsLoose = module.inheritsLoose;
      _createForOfIteratorHelperLoose = module.createForOfIteratorHelperLoose;
    }, function (module) {
      cclegacy = module.cclegacy;
      _decorator = module._decorator;
      profiler = module.profiler;
      UITransform = module.UITransform;
      input = module.input;
      Input = module.Input;
      Color = module.Color;
      Node = module.Node;
      Layers = module.Layers;
      Graphics = module.Graphics;
      Label = module.Label;
      KeyCode = module.KeyCode;
      view = module.view;
      EventMouse = module.EventMouse;
      sys = module.sys;
      Component = module.Component;
    }, function (module) {
      snap = module.snap;
      rgb = module.rgb;
      paintSky = module.paintSky;
      bgUnit = module.bgUnit;
      paintSquareSun = module.paintSquareSun;
      paintCloud = module.paintCloud;
      paintMountainRange = module.paintMountainRange;
      TILE_PIT = module.TILE_PIT;
      paintPitColumn = module.paintPitColumn;
      hash = module.hash;
      paintSideColumn = module.paintSideColumn;
      TILE_GRASS = module.TILE_GRASS;
      COIN_FRAMES = module.COIN_FRAMES;
      drawSpriteCentered = module.drawSpriteCentered;
      SPIKE_SPRITE = module.SPIKE_SPRITE;
      CRATE_SPRITE = module.CRATE_SPRITE;
      paintSaw = module.paintSaw;
      HERO_RUN = module.HERO_RUN;
      drawSprite = module.drawSprite;
      HERO_SPRITE_COLS = module.HERO_SPRITE_COLS;
      GOLD = module.GOLD;
      GOLD_LIGHT = module.GOLD_LIGHT;
      rand01 = module.rand01;
      PixelCanvas = module.PixelCanvas;
      HERO_JUMP = module.HERO_JUMP;
    }],
    execute: function () {
      var _dec, _class;
      cclegacy._RF.push({}, "a3f6cHSe0VOiZwBXS6PSmtw", "HeroRun", undefined);
      var ccclass = _decorator.ccclass;

      /** 游戏状态机 */
      var GameState = /*#__PURE__*/function (GameState) {
        GameState[GameState["Ready"] = 0] = "Ready";
        GameState[GameState["Running"] = 1] = "Running";
        GameState[GameState["Paused"] = 2] = "Paused";
        GameState[GameState["Dead"] = 3] = "Dead";
        return GameState;
      }(GameState || {});
      var TILE_W = 44;
      var GROUND_STEP = 38;
      var GRAVITY = 2350;
      var JUMP_SPEED = 780;
      var PLAYER_HALF_W = 13;
      var PLAYER_HALF_H = 27;

      /**
       * 《英雄快跑》—— 横版跑酷。
       * 场景、角色、障碍、星币和 HUD 全部由 cc.Graphics 程序化绘制，不依赖任何图片资源。
       */
      var HeroRun = exports('HeroRun', (_dec = ccclass('HeroRun'), _dec(_class = /*#__PURE__*/function (_Component) {
        _inheritsLoose(HeroRun, _Component);
        function HeroRun() {
          var _this;
          for (var _len = arguments.length, args = new Array(_len), _key = 0; _key < _len; _key++) {
            args[_key] = arguments[_key];
          }
          _this = _Component.call.apply(_Component, [this].concat(args)) || this;
          // ---- 视口 ----
          _this.W = 960;
          _this.H = 640;
          _this.groundBase = -190;
          // ---- 场景节点 ----
          _this.worldGfx = void 0;
          _this.hudGfx = void 0;
          _this.scoreLabel = void 0;
          _this.bestLabel = void 0;
          _this.titleLabel = void 0;
          _this.stateLabel = void 0;
          _this.subLabel = void 0;
          _this.hintLabel = void 0;
          _this.brandLabel = void 0;
          // ---- 游戏状态 ----
          _this.state = GameState.Ready;
          _this.seed = 20261020;
          _this.rngState = 1;
          _this.runCount = 0;
          _this.time = 0;
          _this.runTime = 0;
          _this.deathTime = 0;
          _this.scroll = 0;
          _this.speed = 330;
          _this.distance = 0;
          _this.coins = 0;
          _this.score = 0;
          _this.best = 0;
          // ---- 玩家 ----
          _this.playerX = -260;
          _this.playerY = 0;
          _this.vy = 0;
          _this.grounded = true;
          _this.coyote = 0;
          _this.jumpBuffer = 0;
          _this.moveDir = 0;
          _this.playerOffset = 0;
          // ---- 世界内容 ----
          _this.terrainMap = [];
          _this.obstacles = [];
          _this.coinList = [];
          _this.particles = [];
          _this.clouds = [];
          _this.spawnCursor = 600;
          _this.dustTimer = 0;
          // ---- 表现 ----
          _this.shake = 0;
          _this.flash = 0;
          _this.hudPulse = 0;
          return _this;
        }
        var _proto = HeroRun.prototype;
        // =====================================================================
        // 生命周期
        // =====================================================================
        _proto.onLoad = function onLoad() {
          // 关闭调试构建默认显示的 FPS/绘制统计面板，让运行时画面干净。
          profiler.hideStats();
          var ui = this.getComponent(UITransform);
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
        };
        _proto.start = function start() {
          this.layoutHud();
          this.draw();
        };
        _proto.update = function update(dt) {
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
        };
        _proto.onDestroy = function onDestroy() {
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
        ;

        _proto.createNodes = function createNodes() {
          this.worldGfx = this.makeGraphics('WorldGfx');
          this.hudGfx = this.makeGraphics('HudGfx');
          this.scoreLabel = this.makeLabel('Score', 22, new Color(255, 246, 220, 255), 0);
          this.bestLabel = this.makeLabel('Best', 18, new Color(255, 216, 140, 255), 1);
          this.titleLabel = this.makeLabel('Title', 62, new Color(255, 232, 170, 255), 0.5);
          this.stateLabel = this.makeLabel('State', 24, new Color(255, 255, 255, 255), 0.5);
          this.subLabel = this.makeLabel('Sub', 18, new Color(205, 224, 235, 255), 0.5);
          this.hintLabel = this.makeLabel('Hint', 16, new Color(220, 232, 240, 220), 0.5);
          this.brandLabel = this.makeLabel('Brand', 13, new Color(255, 255, 255, 110), 1);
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
          ut.setContentSize(660, Math.ceil(size * 1.6));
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
          label.outlineColor = new Color(12, 16, 30, 210);
          label.outlineWidth = 2;
          return label;
        };
        _proto.layoutHud = function layoutHud() {
          var left = -this.W / 2;
          var right = this.W / 2;
          var top = this.H / 2;
          var bottom = -this.H / 2;
          this.scoreLabel.node.setPosition(left + 30, top - 38);
          this.bestLabel.node.setPosition(right - 30, top - 38);
          this.titleLabel.node.setPosition(0, 78);
          this.stateLabel.node.setPosition(0, 8);
          this.subLabel.node.setPosition(0, -32);
          this.hintLabel.node.setPosition(0, bottom + 26);
          this.brandLabel.node.setPosition(right - 22, bottom + 20);
        };
        _proto.bindInput = function bindInput() {
          input.on(Input.EventType.KEY_DOWN, this.onKeyDown, this);
          input.on(Input.EventType.KEY_UP, this.onKeyUp, this);
          input.on(Input.EventType.TOUCH_START, this.onTouchStart, this);
          input.on(Input.EventType.TOUCH_END, this.onTouchEnd, this);
          input.on(Input.EventType.TOUCH_CANCEL, this.onTouchEnd, this);
          input.on(Input.EventType.MOUSE_DOWN, this.onMouseDown, this);
          input.on(Input.EventType.MOUSE_UP, this.onMouseUp, this);
        };
        _proto.onKeyDown = function onKeyDown(event) {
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
          }
        };
        _proto.onKeyUp = function onKeyUp(event) {
          if (event.keyCode === KeyCode.ARROW_LEFT || event.keyCode === KeyCode.KEY_A) {
            if (this.moveDir < 0) this.moveDir = 0;
          } else if (event.keyCode === KeyCode.ARROW_RIGHT || event.keyCode === KeyCode.KEY_D) {
            if (this.moveDir > 0) this.moveDir = 0;
          }
        };
        _proto.onTouchStart = function onTouchStart(event) {
          var p = event.getUILocation();
          var size = view.getVisibleSize();
          this.handlePointer(p.x / Math.max(1, size.width), p.y / Math.max(1, size.height));
        };
        _proto.onTouchEnd = function onTouchEnd() {
          this.moveDir = 0;
        };
        _proto.onMouseDown = function onMouseDown(event) {
          if (event.getButton() !== EventMouse.BUTTON_LEFT) return;
          var p = event.getUILocation();
          var size = view.getVisibleSize();
          this.handlePointer(p.x / Math.max(1, size.width), p.y / Math.max(1, size.height));
        };
        _proto.onMouseUp = function onMouseUp(event) {
          if (event.getButton() === EventMouse.BUTTON_LEFT) this.moveDir = 0;
        };
        _proto.handlePointer = function handlePointer(nx, ny) {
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
        ;

        _proto.resetWorld = function resetWorld() {
          this.seed = 20261020 + this.runCount * 7919 >>> 0;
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
        };
        _proto.beginRun = function beginRun() {
          if (this.state !== GameState.Ready) return;
          this.state = GameState.Running;
          this.runTime = 0;
          this.jumpBuffer = 0;
          this.saveBest();
        };
        _proto.restartAndRun = function restartAndRun() {
          // 手动按 R 放弃当前一局时也不要丢掉已经获得的最高分。
          this.saveBest();
          this.runCount++;
          this.resetWorld();
          this.state = GameState.Running;
          this.runTime = 0;
        };
        _proto.togglePause = function togglePause() {
          if (this.state === GameState.Running) {
            this.state = GameState.Paused;
          } else if (this.state === GameState.Paused) {
            this.state = GameState.Running;
          }
        };
        _proto.tryJumpOrStart = function tryJumpOrStart() {
          if (this.state === GameState.Ready) this.beginRun();else if (this.state === GameState.Dead) this.restartAndRun();else if (this.state === GameState.Paused) this.state = GameState.Running;else this.queueJump();
        };
        _proto.queueJump = function queueJump() {
          if (this.state !== GameState.Running) return;
          this.jumpBuffer = 0.14;
        };
        _proto.stepGame = function stepGame(dt) {
          this.runTime += dt;
          this.speed = 330 + Math.min(330, this.distance * 0.16);
          this.scroll += this.speed * dt;
          this.distance = this.scroll / 10;
          var offsetTarget = this.moveDir * 76;
          this.playerOffset += (offsetTarget - this.playerOffset) * Math.min(1, dt * 9);
          var worldX = this.scroll + this.playerX + this.playerOffset;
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
            var top = this.groundTopAt(worldX);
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
            var _top = this.groundTopAt(worldX);
            if (_top > -1e8 && this.vy <= 0 && this.playerY - PLAYER_HALF_H <= _top) {
              this.playerY = _top + PLAYER_HALF_H;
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
          var keepFrom = worldX - 280;
          this.obstacles = this.obstacles.filter(function (o) {
            return o.x > keepFrom;
          });
          this.coinList = this.coinList.filter(function (c) {
            return c.x > keepFrom && !c.taken;
          });
        };
        _proto.checkCollisions = function checkCollisions(worldX) {
          var left = worldX - PLAYER_HALF_W + 4;
          var right = worldX + PLAYER_HALF_W - 4;
          var bottom = this.playerY - PLAYER_HALF_H + 4;
          var top = this.playerY + PLAYER_HALF_H - 5;
          for (var _iterator = _createForOfIteratorHelperLoose(this.obstacles), _step; !(_step = _iterator()).done;) {
            var o = _step.value;
            if (o.hit) continue;
            var ground = this.groundTopAt(o.x);
            if (ground < -1e8) continue;
            if (right > o.x - o.w / 2 && left < o.x + o.w / 2 && top > ground && bottom < ground + o.h) {
              o.hit = true;
              this.die();
              return;
            }
          }
        };
        _proto.collectCoins = function collectCoins(worldX) {
          for (var _iterator2 = _createForOfIteratorHelperLoose(this.coinList), _step2; !(_step2 = _iterator2()).done;) {
            var c = _step2.value;
            if (c.taken) continue;
            var ground = this.groundTopAt(c.x);
            if (ground < -1e8) continue;
            var cy = ground + c.lift + Math.sin(this.time * 3 + c.phase) * 7;
            if (Math.abs(c.x - worldX) < 30 && Math.abs(cy - this.playerY) < 44) {
              c.taken = true;
              this.coins++;
              this.spawnSparkle(c.x - this.scroll, cy);
            }
          }
        };
        _proto.die = function die() {
          if (this.state === GameState.Dead) return;
          this.state = GameState.Dead;
          this.deathTime = 0;
          this.shake = 15;
          this.flash = 0.75;
          this.saveBest();
          for (var i = 0; i < 28; i++) {
            var a = Math.random() * Math.PI * 2;
            var sp = 120 + Math.random() * 280;
            this.particles.push({
              x: this.playerX + this.playerOffset,
              y: this.playerY,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp + 120,
              life: 0.7 + Math.random() * 0.5,
              maxLife: 1.2,
              size: 2 + Math.random() * 5,
              color: new Color(255, 120 + Math.floor(Math.random() * 100), 70, 255),
              gravity: 900
            });
          }
        }

        // =====================================================================
        // 地形：程序内二维数组 [地面类型, 台阶高度]
        // 0 草地 / 1 岩石 / 2 沙土 / 3 深坑
        // =====================================================================
        ;

        _proto.ensureTerrain = function ensureTerrain(target) {
          while (this.terrainMap.length < target) {
            var i = this.terrainMap.length;
            if (i < 18) {
              this.terrainMap.push([0, 0]);
              continue;
            }
            var r = this.rnd();
            var nearPit = this.terrainMap.length > 2 && (this.terrainMap[i - 1][0] === 3 || this.terrainMap[i - 2][0] === 3);
            if (r < 0.075 && i > 42 && !nearPit) {
              var w = 2 + Math.floor(this.rnd() * 2);
              for (var k = 0; k < w; k++) this.terrainMap.push([3, 0]);
            } else if (r < 0.33) {
              var _w = 2 + Math.floor(this.rnd() * 3);
              for (var _k = 0; _k < _w; _k++) this.terrainMap.push([1, 1]);
            } else {
              var _w2 = 4 + Math.floor(this.rnd() * 5);
              var type = this.rnd() < 0.28 ? 2 : 0;
              for (var _k2 = 0; _k2 < _w2; _k2++) this.terrainMap.push([type, 0]);
            }
          }
        };
        _proto.rnd = function rnd() {
          this.rngState = this.rngState * 1664525 + 1013904223 >>> 0;
          return this.rngState / 4294967296;
        };
        _proto.tileAt = function tileAt(col) {
          if (col < 0) return [0, 0];
          this.ensureTerrain(col + 2);
          return this.terrainMap[col] || [0, 0];
        };
        _proto.groundTopAt = function groundTopAt(worldX) {
          var col = Math.floor(worldX / TILE_W);
          var tile = this.tileAt(col);
          if (tile[0] === 3) return -1e9;
          return this.groundBase + tile[1] * GROUND_STEP;
        };
        _proto.spawnAhead = function spawnAhead() {
          var limit = this.scroll + this.W / 2 + 520;
          while (this.spawnCursor < limit) {
            var col = Math.floor(this.spawnCursor / TILE_W);
            this.ensureTerrain(col + 30);
            var tile = this.tileAt(col);
            if (tile[0] === 3 || tile[1] > 0) {
              this.spawnCursor += TILE_W;
              continue;
            }
            var progress = Math.min(1, this.distance / 900);
            this.spawnCursor += 310 - 125 * progress + this.rnd() * 110;
            var pick = this.rnd();
            var kind = pick < 0.4 ? 0 : pick < 0.72 ? 1 : 2;
            // 尺寸对齐像素精灵：尖刺 12×10 纹素、木箱 12×12 纹素、锯片直径 12 纹素，
            // 纹素边长取 4，于是三者都是 48px 的整倍数，视觉和碰撞盒刚好重合。
            var w = 48;
            var h = kind === 0 ? 40 : 48;
            this.obstacles.push({
              x: this.spawnCursor,
              kind: kind,
              w: w,
              h: h,
              phase: this.rnd() * Math.PI * 2,
              hit: false
            });
            if (this.rnd() < 0.78) {
              var ox = this.spawnCursor;
              for (var k = -1; k <= 1; k++) {
                this.coinList.push({
                  x: ox + k * 46,
                  lift: 112 + (k === 0 ? 26 : 0),
                  phase: this.rnd() * Math.PI * 2,
                  taken: false
                });
              }
            }
          }
        };
        _proto.loadBest = function loadBest() {
          try {
            var v = sys.localStorage.getItem('lab2-hero-run-best');
            return v ? Math.max(0, parseInt(v, 10) || 0) : 0;
          } catch (e) {
            return 0;
          }
        };
        _proto.saveBest = function saveBest() {
          try {
            var value = Math.max(this.best, this.score);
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
        ;

        _proto.createClouds = function createClouds() {
          this.clouds = [];
          for (var i = 0; i < 8; i++) {
            this.clouds.push({
              x: -this.W / 2 + Math.random() * this.W,
              y: this.H * (0.08 + Math.random() * 0.34),
              scale: 0.65 + Math.random() * 0.85,
              speed: 5 + Math.random() * 12,
              alpha: 45 + Math.random() * 55
            });
          }
        };
        _proto.updateClouds = function updateClouds(dt) {
          for (var _iterator3 = _createForOfIteratorHelperLoose(this.clouds), _step3; !(_step3 = _iterator3()).done;) {
            var c = _step3.value;
            c.x -= (c.speed + (this.state === GameState.Running ? this.speed * 0.025 : 0)) * dt;
            if (c.x < -this.W / 2 - 180) {
              c.x = this.W / 2 + 160;
              c.y = this.H * (0.06 + Math.random() * 0.36);
            }
          }
        };
        _proto.updateParticles = function updateParticles(dt) {
          for (var _iterator4 = _createForOfIteratorHelperLoose(this.particles), _step4; !(_step4 = _iterator4()).done;) {
            var p = _step4.value;
            p.life -= dt;
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy -= p.gravity * dt;
          }
          this.particles = this.particles.filter(function (p) {
            return p.life > 0;
          });
        };
        _proto.spawnDust = function spawnDust(count, power) {
          for (var i = 0; i < count; i++) {
            this.particles.push({
              x: this.playerX + this.playerOffset + (Math.random() - 0.5) * 24,
              y: this.playerY - PLAYER_HALF_H + 2,
              vx: -50 - this.speed * 0.22 + (Math.random() - 0.5) * 90,
              vy: 40 + Math.random() * 110 * power,
              life: 0.3 + Math.random() * 0.4,
              maxLife: 0.7,
              size: 2 + Math.random() * 4,
              color: new Color(206, 184, 142, 180),
              gravity: 260
            });
          }
        };
        _proto.spawnSparkle = function spawnSparkle(x, y) {
          for (var i = 0; i < 12; i++) {
            var a = Math.random() * Math.PI * 2;
            var sp = 40 + Math.random() * 150;
            this.particles.push({
              x: x,
              y: y,
              vx: Math.cos(a) * sp,
              vy: Math.sin(a) * sp,
              life: 0.35 + Math.random() * 0.45,
              maxLife: 0.8,
              size: 2 + Math.random() * 3,
              color: new Color(255, 214, 92, 255),
              gravity: 240
            });
          }
        }

        // =====================================================================
        // 绘制：全部走 PixelArt 的像素画布，规格与实验一（等距地图）一致
        //   - 统一 2px 纹素，所有坐标吸附到 2 的倍数
        //   - 不用 roundRect / arc / 渐变，圆和斜面一律用方块搭
        //   - 同色矩形攒成一次 fill()，尽量少发 draw call
        // =====================================================================
        ;

        _proto.drawParticles = function drawParticles(pc) {
          var u = pc.unit;
          for (var _iterator5 = _createForOfIteratorHelperLoose(this.particles), _step5; !(_step5 = _iterator5()).done;) {
            var p = _step5.value;
            var a = Math.max(0, Math.min(1, p.life / p.maxLife));
            var size = Math.max(u, Math.round(p.size * 0.6 / u) * u);
            pc.rect(snap(p.x, u), snap(p.y, u), size, size, rgb(p.color.r, p.color.g, p.color.b), Math.floor(255 * a * (p.color.a / 255)));
          }
        };
        _proto.draw = function draw() {
          if (!this.worldGfx || !this.hudGfx) return;

          // 抖动也量化到纹素，避免出现半像素模糊
          this.worldGfx.node.setPosition(Math.round((Math.random() - 0.5) * this.shake / 2) * 2, Math.round((Math.random() - 0.5) * this.shake / 2) * 2);
          var g = this.worldGfx;
          g.clear();
          var pc = new PixelCanvas(g, 2);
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
          var h = this.hudGfx;
          h.clear();
          this.drawHud(h);
          if (this.flash > 0) {
            h.fillColor = new Color(255, 74, 40, Math.floor(130 * this.flash));
            h.rect(-this.W / 2, -this.H / 2, this.W, this.H);
            h.fill();
          }
        }

        /** 天空：11 阶色带 + 交界处的棋盘抖动，和实验一的天空同一套色阶 */;
        _proto.drawSky = function drawSky(pc) {
          paintSky(pc, -this.W / 2, -this.H / 2, this.W, this.H);
        }

        /** 方形太阳：三层同心方块，不画圆 */;
        _proto.drawSun = function drawSun(pc) {
          var unit = bgUnit(this.W);
          paintSquareSun(pc, snap(this.W * 0.24, unit), snap(this.H * 0.26, unit), unit);
        }

        /** 云：横排方块拼成的团，压到纹素网格上 */;
        _proto.drawClouds = function drawClouds(pc) {
          for (var i = 0; i < this.clouds.length; i++) {
            var c = this.clouds[i];
            var unit = Math.max(4, Math.min(12, Math.round(c.scale * 7 / 2) * 2));
            var alpha = Math.max(200, Math.min(255, Math.round(c.alpha + 155)));
            paintCloud(pc, snap(c.x, unit), snap(c.y, unit), unit, i, alpha);
          }
        }

        /** 三层视差山脊：每层一条方块折线 + 受光面 + 山脚压暗 */;
        _proto.drawMountains = function drawMountains(pc) {
          var unit = Math.max(4, Math.round(bgUnit(this.W) * 1.5 / 2) * 2);
          var bottom = -this.H / 2;
          var layers = [{
            f: 0.06,
            base: this.groundBase + 96,
            amp: this.H * 0.26,
            body: 0x86A6C4,
            light: 0xA4C0DA,
            shade: 0x7898B8,
            dark: 0x6C8CAE
          }, {
            f: 0.13,
            base: this.groundBase + 62,
            amp: this.H * 0.20,
            body: 0x6084A6,
            light: 0x789CBC,
            shade: 0x547692,
            dark: 0x486888
          }, {
            f: 0.24,
            base: this.groundBase + 30,
            amp: this.H * 0.14,
            body: 0x4A7A6E,
            light: 0x62988A,
            shade: 0x3C6459,
            dark: 0x315048
          }];
          for (var i = 0; i < layers.length; i++) {
            var l = layers[i];
            paintMountainRange(pc, -this.W / 2 - unit, this.W / 2 + unit, l.base, bottom, unit, l.amp, -this.scroll * l.f, this.seed + i * 131, l.body, l.light, l.shade, l.dark);
          }
        }

        /**
         * 地面：按列铺"像素剖面"。
         * 草/沙/岩用 paintSideColumn，深坑用 paintPitColumn 先铺底，
         * 再叠 1px 接缝和台阶暗面，做出砖块拼接的感觉。
         */;
        _proto.drawGround = function drawGround(pc) {
          var u = pc.unit;
          var left = Math.floor((this.scroll - this.W / 2 - 90) / TILE_W);
          var right = Math.ceil((this.scroll + this.W / 2 + 90) / TILE_W);
          var bottom = -this.H / 2;
          for (var col = left; col <= right; col++) {
            var tile = this.tileAt(col);
            if (tile[0] !== TILE_PIT) continue;
            var sx = Math.round(snap(col * TILE_W - this.scroll, u));
            paintPitColumn(pc, sx, bottom, TILE_W + 2, Math.round(snap(this.groundBase, u)), hash(col, 3, this.seed));
          }
          for (var _col = left; _col <= right; _col++) {
            var _tile = this.tileAt(_col);
            if (_tile[0] === TILE_PIT) continue;
            var _sx = Math.round(snap(_col * TILE_W - this.scroll, u));
            var top = Math.round(snap(this.groundBase + _tile[1] * GROUND_STEP, u));
            paintSideColumn(pc, _sx, bottom, TILE_W + 2, top, _tile[0], hash(_col, 7, this.seed));

            // 列与列之间留 1px 缝，远看就是一块块拼起来的砖
            pc.rect(_sx + TILE_W, bottom, 1, top - bottom, 0x000000, 40);

            // 台阶侧面：左边比我高就不管，比我矮就压一道暗面
            var before = this.tileAt(_col - 1);
            if (before[0] !== TILE_PIT && before[1] < _tile[1]) {
              var from = Math.round(snap(this.groundBase + before[1] * GROUND_STEP, u));
              pc.rect(_sx, from, 2 * u, top - from, 0x000000, 70);
              pc.rect(_sx, from, u, top - from, 0x000000, 50);
            }
            var after = this.tileAt(_col + 1);
            if (after[0] !== TILE_PIT && after[1] < _tile[1]) {
              var _from = Math.round(snap(this.groundBase + after[1] * GROUND_STEP, u));
              pc.rect(_sx + TILE_W - 2 * u, _from, 2 * u, top - _from, 0x000000, 45);
            }
            if (_tile[0] === TILE_GRASS) this.drawGrassDecor(pc, _col, _sx, top);
          }
        }

        /** 草皮上的小花和草簇：全部 2px 方块，不存在圆点 */;
        _proto.drawGrassDecor = function drawGrassDecor(pc, col, sx, top) {
          var u = pc.unit;
          var h = hash(col, 21, this.seed);
          if ((h & 7) === 0) {
            var fx = sx + 8 + h % 7 * 4;
            pc.rect(fx, top, u, 3 * u, 0x3F7A30);
            pc.rect(fx - u, top + 3 * u, u, u, 0xFAE068);
            pc.rect(fx + u, top + 3 * u, u, u, 0xFAE068);
            pc.rect(fx, top + 4 * u, u, u, 0xFFF3B0);
          } else if ((h & 3) === 1) {
            var gx = sx + 6 + h % 9 * 4;
            pc.rect(gx, top, u, 2 * u, 0x5E8A32);
            pc.rect(gx + 2 * u, top, u, 3 * u, 0x6FA03C);
            pc.rect(gx + 4 * u, top, u, 2 * u, 0x7AAE44);
          }
        }

        /** 星币：4 帧"旋转"的像素金币 + 一闪一闪的两格反光 */;
        _proto.drawCoins = function drawCoins(pc) {
          var u = pc.unit;
          var frame = COIN_FRAMES[Math.floor(this.time * 7) % COIN_FRAMES.length];
          for (var _iterator6 = _createForOfIteratorHelperLoose(this.coinList), _step6; !(_step6 = _iterator6()).done;) {
            var c = _step6.value;
            if (c.taken) continue;
            var ground = this.groundTopAt(c.x);
            if (ground < -1e8) continue;
            var sx = c.x - this.scroll;
            if (sx < -this.W / 2 - 60 || sx > this.W / 2 + 60) continue;
            var sy = ground + c.lift + Math.sin(this.time * 3 + c.phase) * 7;
            drawSpriteCentered(pc, sx, sy, u, frame);
            var blink = Math.sin(this.time * 5 + c.phase) > 0.55;
            if (blink) {
              pc.rect(sx - 8 * u, sy + 5 * u, u, u, 0xFFFFFF);
              pc.rect(sx - 7 * u, sy + 4 * u, u, u, 0xFFF3B0);
            }
          }
        }

        /** 障碍：尖刺 / 木箱用像素精灵，锯片用随相位转动的方块轮盘 */;
        _proto.drawObstacles = function drawObstacles(pc) {
          var u = pc.unit;
          for (var _iterator7 = _createForOfIteratorHelperLoose(this.obstacles), _step7; !(_step7 = _iterator7()).done;) {
            var o = _step7.value;
            var ground = this.groundTopAt(o.x);
            if (ground < -1e8) continue;
            var sx = o.x - this.scroll;
            if (sx < -this.W / 2 - 90 || sx > this.W / 2 + 90) continue;
            pc.stairShadow(snap(sx, u), snap(ground, u) + u, o.w * 0.6, 6, 0x000000, 0x000000, 60);
            if (o.kind === 0) {
              drawSpriteCentered(pc, snap(sx, u), snap(ground + o.h / 2, u), u * 2, SPIKE_SPRITE);
            } else if (o.kind === 1) {
              drawSpriteCentered(pc, snap(sx, u), snap(ground + o.h / 2, u), u * 2, CRATE_SPRITE);
            } else {
              // 锯片的齿比轮盘多出一圈，半径收 2 格，整体正好落在 48px 的碰撞盒里
              paintSaw(pc, snap(sx, u), snap(ground + o.h / 2, u), o.h / 2 - 2 * u, u, this.time * 5.5 + o.phase);
            }
          }
        }

        /** 主角：4 帧跑步循环 + 1 帧腾空，全部来自 PixelArt 的字符画 */;
        _proto.drawPlayer = function drawPlayer(pc) {
          if (this.state === GameState.Dead && this.deathTime > 0.12) return;
          var u = pc.unit;
          var x = snap(this.playerX + this.playerOffset, u);
          var grounded = this.grounded && this.state !== GameState.Dead;
          var frame = grounded ? Math.floor(this.runTime * 11) % HERO_RUN.length : 0;
          var bob = grounded ? [0, u, 0, -u][frame] : 0;
          var y = snap(this.playerY + bob, u);
          var ground = this.groundTopAt(this.scroll + x);
          if (ground > -1e8) {
            pc.stairShadow(x, snap(ground, u) + u, 13, 6, 0x0A0E18, 0x0A0E18, 70);
          }

          // 围巾：身后三节方块，跑起来时拉得更长
          var wave = Math.round(Math.sin(this.time * 9) * 2) * u;
          var len = this.state === GameState.Running ? 9 : 5;
          for (var i = 1; i <= 3; i++) {
            var seg = Math.round(len * i / 3) * u;
            var dy = (i === 2 ? 6 : 5) * u;
            var wobble = Math.round(wave * i / 3 / u) * u;
            pc.rect(x - 4 * u - seg, y + dy + wobble, 3 * u, u, i === 3 ? 0xEF6A57 : 0xD9433B);
          }

          // 精灵最后一行是空的，所以脚底要往下让 1 格纹素才踩在地面上
          var sprite = grounded ? HERO_RUN[frame] : HERO_JUMP;
          drawSprite(pc, x - HERO_SPRITE_COLS / 2 * u, y - PLAYER_HALF_H + 25 * u, u, sprite);
        }

        /** 高速时掠过的速度线：一条条 2px 高的方块，不做渐变拖影 */;
        _proto.drawSpeedLines = function drawSpeedLines(pc) {
          if (this.state !== GameState.Running || this.speed < 380) return;
          var u = pc.unit;
          var strength = Math.min(1, (this.speed - 380) / 240);
          var alpha = Math.floor(26 + 46 * strength);
          var centerY = this.groundBase + this.H * 0.12;
          for (var i = 0; i < 14; i++) {
            var y = snap(centerY + (this.hash01(i * 7 + 3) - 0.5) * this.H * 0.5, u);
            var len = snap(28 + this.hash01(i * 5 + 1) * 96, 4 * u);
            var span = this.W + 240;
            var x = snap(-this.W / 2 - 120 + (this.time * (300 + i * 26) + i * 137) % span, u);
            if (x + len < this.playerX - 24) pc.rect(x, y, len, u, 0xFFF6DE, alpha);
          }
        }

        // =====================================================================
        // HUD：像素面板 + 系统字体（字体本身不做像素化，只把框和分隔线做成方块）
        // =====================================================================
        ;

        _proto.drawHud = function drawHud(h) {
          var pc = new PixelCanvas(h, 2);
          var left = -this.W / 2;
          var right = this.W / 2;
          var top = this.H / 2;
          var bottom = -this.H / 2;
          var pulse = Math.round(195 + 45 * (0.5 + 0.5 * Math.sin(this.hudPulse * 3)));

          // 顶部计分条 / 底部操作条：一深一浅两圈方框
          pc.panel(left + 16, top - 64, this.W - 32, 46, 0x141C33, GOLD, pulse, 6, 2);
          pc.panel(left + 16, bottom + 6, this.W - 32, 36, 0x141C33, 0x4A5A80, 190, 6, 2);
          if (this.state !== GameState.Running) {
            pc.rect(left, bottom, this.W, this.H, 0x0A0E1A, 130);
            var pw = Math.min(600, this.W - 80);
            var ph = 300;
            var px = Math.round(-pw / 2);
            var py = Math.round(-ph / 2 - 2);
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
              var step = Math.floor(this.hudPulse * 4) % 3;
              var ay = py - 28 - step * 4;
              pc.rect(-16, ay, 32, 6, GOLD, 220);
              pc.rect(-10, ay - 6, 20, 6, GOLD, 220);
              pc.rect(-4, ay - 12, 8, 6, GOLD_LIGHT, 230);
            }
          }
          pc.flush();
        };
        _proto.updateHud = function updateHud() {
          this.scoreLabel.string = "SCORE  " + this.pad(this.score, 7);
          this.bestLabel.string = "BEST  " + this.pad(Math.max(this.best, this.score), 7);
          this.hintLabel.string = 'J / 空格 起跳    P 暂停    R 重开';
          this.brandLabel.string = '实验二 · 像素风程序化绘制';
          var showPanel = this.state !== GameState.Running;
          this.titleLabel.node.active = showPanel;
          this.stateLabel.node.active = showPanel;
          this.subLabel.node.active = showPanel;
          if (!showPanel) return;
          var meters = Math.floor(this.distance / 10);
          if (this.state === GameState.Ready) {
            this.titleLabel.string = '英雄快跑';
            this.stateLabel.string = '按 J / 空格 起跑';
            this.subLabel.string = "\u661F\u5E01 " + this.coins + "   \u8DDD\u79BB " + meters + " m   \u6700\u4F73 " + this.best;
          } else if (this.state === GameState.Paused) {
            this.titleLabel.string = '已暂停';
            this.stateLabel.string = 'P 继续   R 重开';
            this.subLabel.string = "\u5F97\u5206 " + this.score + "   \u661F\u5E01 " + this.coins + "   \u8DDD\u79BB " + meters + " m";
          } else {
            this.titleLabel.string = '撞上了';
            this.stateLabel.string = 'R / 空格 再来一局';
            this.subLabel.string = "\u5F97\u5206 " + this.score + "   \u661F\u5E01 " + this.coins + "   \u8DDD\u79BB " + meters + " m";
          }
        }

        // =====================================================================
        // 小工具
        // =====================================================================
        /** 数字补齐到固定位数，HUD 里的分数不会左右跳动 */;
        _proto.pad = function pad(value, size) {
          var text = "" + Math.max(0, Math.floor(value));
          while (text.length < size) text = "0" + text;
          return text;
        }

        /** 稳定的 0~1 伪随机：背景速度线每帧位置一致，不会闪 */;
        _proto.hash01 = function hash01(n) {
          return rand01(n, 17, this.seed);
        };
        return HeroRun;
      }(Component)) || _class));
      cclegacy._RF.pop();
    }
  };
});

System.register("chunks:///_virtual/main", ['./HeroRun.ts', './PixelArt.ts'], function () {
  return {
    setters: [null, null],
    execute: function () {}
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
      cclegacy._RF.push({}, "fad6crUJnJF27FZmG0yR2vf", "PixelArt", undefined);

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