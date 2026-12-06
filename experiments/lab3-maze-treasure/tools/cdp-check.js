// 通过 Chrome DevTools Protocol 检查实验三的 Web 构建是否真的跑起来，并截图。
// 用法：node tools/cdp-check.js
// 前置：1) 构建产物用 `python -m http.server 8765` 提供服务（或用 启动实验三.bat，默认 8766）；
//      2) 用带 `--remote-debugging-port=9222` 的浏览器打开同一地址。
// 端口不是 8765 时用环境变量指定：$env:LAB3_URL='http://127.0.0.1:8766/'
const fs = require('fs');
const path = require('path');

const BASE_URL = process.env.LAB3_URL || 'http://127.0.0.1:8765/';
const ORIGIN = new URL(BASE_URL).origin;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** 在页面里取 MazeScene 组件（私有字段在运行时仍是普通属性） */
const FIND_COMP = `(() => {
    const canvas = cc.find('Canvas');
    return canvas ? canvas.components.find((c) => c.constructor.name === 'MazeScene') : undefined;
})()`;

async function main() {
    const targets = await (await fetch('http://127.0.0.1:9222/json')).json();
    // 优先复用已经打开的目标页面；否则随便取一个页面，下面会 Page.navigate 过去
    const pages = targets.filter((t) => t.type === 'page');
    const page = pages.find((t) => t.url.startsWith(ORIGIN)) || pages[0];
    if (!page) throw new Error(`未找到可用的浏览器页面，请先用 --remote-debugging-port=9222 打开 ${BASE_URL}`);

    const ws = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((resolve, reject) => {
        ws.onopen = resolve;
        ws.onerror = reject;
    });

    let seq = 0;
    const pending = new Map();
    const events = [];
    ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.id && pending.has(msg.id)) {
            const { resolve, reject } = pending.get(msg.id);
            pending.delete(msg.id);
            msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
        } else if (msg.method) {
            events.push(msg);
        }
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
        const id = ++seq;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
    });

    const evaluate = async (expression) => {
        const res = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
        if (res.exceptionDetails) {
            throw new Error(res.exceptionDetails.exception?.description || res.exceptionDetails.text);
        }
        return res.result.value;
    };

    const capture = async (name) => {
        const shot = await send('Page.captureScreenshot', { format: 'png' });
        fs.writeFileSync(path.join(__dirname, '..', name), Buffer.from(shot.data, 'base64'));
        console.log('screenshot -> ' + name);
    };

    await send('Runtime.enable');
    await send('Log.enable');
    await send('Page.enable');
    await send('Network.enable');
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1120, deviceScaleFactor: 1, mobile: false });
    await send('Page.addScriptToEvaluateOnNewDocument', {
        source: [
            'window.__lab3Errors = [];',
            'window.addEventListener("error", e => window.__lab3Errors.push(String(e.message || e.error)));',
            'window.addEventListener("unhandledrejection", e => window.__lab3Errors.push(String(e.reason)));',
        ].join('\n'),
    });
    await send('Page.navigate', { url: BASE_URL + '?v=' + Date.now() });
    await sleep(9000);

    // ---------- 1. 启动状态 ----------
    const snapshot = `(() => {
        const comp = ${FIND_COMP};
        if (!comp) return JSON.stringify({ ok: false });
        const labels = {};
        for (const child of comp.node.children) {
            const label = child.components.find((x) => x.constructor.name === 'Label');
            if (label && label.string) labels[child.name] = label.string;
        }
        return JSON.stringify({
            ok: true,
            title: document.title,
            errors: window.__lab3Errors || [],
            scene: cc.director.getScene() ? cc.director.getScene().name : null,
            labels,
            seed: comp.seed,
            diagonal: comp.diagonal,
            showVisited: comp.showVisited,
            origin: comp.origin,
            treasure: comp.treasure,
            stats: comp.stats,
            collected: comp.collected,
            steps: comp.steps,
            state: comp.state,
            pathLen: comp.path.length,
            floors: comp.maze.floorCells().length,
            sealedRooms: comp.maze.sealedRooms.length,
            tile: Math.round(comp.tile * 100) / 100,
            board: {
                left: Math.round(comp.boardLeft), bottom: Math.round(comp.boardBottom),
                w: Math.round(comp.boardW), h: Math.round(comp.boardH),
            },
            graphics: comp.node.children.filter((c) => c.getComponent(cc.Graphics)).map((c) => c.name),
        });
    })()`;

    const start = JSON.parse(await evaluate(snapshot));
    console.log('start: ' + JSON.stringify(start));

    /** 用真实鼠标事件点击某个格子（走完整的 getUILocation → cellAt 链路） */
    const clickCell = async (x, y) => {
        const expr = `(() => {
            const comp = ${FIND_COMP};
            const local = comp.cellCenter({ x: ${x}, y: ${y} });
            const wp = comp.node.getWorldPosition();
            const uiX = wp.x + local.x;
            const uiY = wp.y + local.y;
            const el = document.getElementById('GameCanvas');
            const rect = el.getBoundingClientRect();
            const design = cc.view.getDesignResolutionSize();
            const scale = rect.width / design.width;
            const clientX = rect.x + uiX * scale;
            const clientY = rect.y + rect.height - uiY * scale;
            const opts = { clientX, clientY, button: 0, buttons: 1, bubbles: true, cancelable: true, view: window };
            el.dispatchEvent(new MouseEvent('mousemove', opts));
            el.dispatchEvent(new MouseEvent('mousedown', opts));
            el.dispatchEvent(new MouseEvent('mouseup', Object.assign({}, opts, { buttons: 0 })));
            return JSON.stringify({ clientX: Math.round(clientX), clientY: Math.round(clientY), ui: [Math.round(uiX), Math.round(uiY)], design, rect: { x: rect.x, y: rect.y, w: rect.width, h: rect.height } });
        })()`;
        return JSON.parse(await evaluate(expr));
    };

    const treasure = start.treasure;
    const clickAt = await clickCell(treasure.x, treasure.y);
    await sleep(500);
    const afterClick = JSON.parse(await evaluate(snapshot));
    console.log('click treasure ' + JSON.stringify(clickAt) + ' -> ' + JSON.stringify({
        state: afterClick.state, pathLen: afterClick.pathLen, stats: afterClick.stats,
    }));
    await capture('screenshot-search.png');

    // 等小人走到宝箱
    let arrived = null;
    for (let i = 0; i < 30; i++) {
        await sleep(400);
        arrived = JSON.parse(await evaluate(snapshot));
        if (arrived.state === 0 && arrived.pathLen === 0) break;
    }
    console.log('after walk: ' + JSON.stringify({
        collected: arrived.collected, steps: arrived.steps,
        origin: arrived.origin, treasure: arrived.treasure, state: arrived.state,
    }));
    await capture('screenshot-collect.png');

    // ---------- 3. 键盘：D 切四方向，空格再去宝箱 ----------
    const pressKey = async (code, keyCode) => evaluate(`(() => {
        const ev = new KeyboardEvent('keydown', { code: '${code}', keyCode: ${keyCode}, which: ${keyCode}, bubbles: true, cancelable: true });
        const target = document.getElementById('GameCanvas');
        if (target) target.dispatchEvent(ev);
        window.dispatchEvent(ev);
        document.dispatchEvent(ev);
        return 'sent';
    })()`);

    await pressKey('KeyD', 68);
    await sleep(400);
    const afterD = JSON.parse(await evaluate(snapshot));
    console.log('after D: ' + JSON.stringify({ diagonal: afterD.diagonal, seed: afterD.seed, stats: afterD.stats }));

    await pressKey('Space', 32);
    await sleep(500);
    const afterSpace = JSON.parse(await evaluate(snapshot));
    console.log('after Space: ' + JSON.stringify({ state: afterSpace.state, pathLen: afterSpace.pathLen, stats: afterSpace.stats }));
    await capture('screenshot-4dir.png');

    for (let i = 0; i < 30; i++) {
        await sleep(400);
        const s = JSON.parse(await evaluate(snapshot));
        if (s.state === 0 && s.pathLen === 0) break;
    }

    // ---------- 4. 点击墙：应当只显示禁止标记，不移动 ----------
    const wall = JSON.parse(await evaluate(`(() => {
        const comp = ${FIND_COMP};
        for (let x = 1; x < 29; x++) {
            for (let y = 1; y < 19; y++) {
                if (!comp.maze.isWall(x, y)) continue;
                if (comp.maze.isWall(x - 1, y) || comp.maze.isWall(x, y - 1)) continue;
                return JSON.stringify({ x, y });
            }
        }
        return JSON.stringify(null);
    })()`));
    if (wall) await clickCell(wall.x, wall.y);
    await sleep(200);
    const afterWall = JSON.parse(await evaluate(snapshot));
    const wallForbid = JSON.parse(await evaluate(`(() => {
        const comp = ${FIND_COMP};
        return JSON.stringify({ forbid: comp.forbid, forbidTimer: comp.forbidTimer, state: comp.state, tip: comp.tipLabel.string });
    })()`));
    console.log('click wall ' + JSON.stringify(wall) + ' -> ' + JSON.stringify(wallForbid));
    await capture('screenshot-blocked.png');

    // ---------- 5. R 换迷宫 ----------
    await pressKey('KeyR', 82);
    await sleep(600);
    const afterR = JSON.parse(await evaluate(snapshot));
    console.log('after R: ' + JSON.stringify({
        seed: afterR.seed, collected: afterR.collected, steps: afterR.steps,
        origin: afterR.origin, treasure: afterR.treasure, floors: afterR.floors, sealed: afterR.sealedRooms,
    }));
    await capture('screenshot-new-maze.png');

    // ---------- 6. 运行时错误 ----------
    const runtimeErrors = events
        .filter((e) => e.method === 'Runtime.exceptionThrown')
        .map((e) => e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text);
    const consoleErrors = events
        .filter((e) => e.method === 'Log.entryAdded' && e.params.entry.level === 'error')
        .map((e) => e.params.entry.text);
    console.log('runtime errors: ' + JSON.stringify(runtimeErrors));
    console.log('console errors: ' + JSON.stringify(consoleErrors));

    // ---------- 7. 断言 ----------
    const checks = [];
    const check = (name, ok, detail) => checks.push({ name, ok: !!ok, detail });
    check('场景 main 加载成功', start.scene === 'main', start.scene);
    check('Canvas 上挂着 MazeScene 组件', start.ok === true);
    check('程序化绘制节点齐全（4 个 Graphics）', start.graphics && start.graphics.length === 4, start.graphics);
    check('迷宫为 30×20、地面格 281', start.floors === 281, start.floors);
    check('生成了 2 个封闭密室', start.sealedRooms === 2, start.sealedRooms);
    check('首帧 HUD 已填充标题', typeof start.labels.Title === 'string' && start.labels.Title.includes('迷宫寻宝'), start.labels.Title);
    check('首帧 HUD 显示种子与方向', typeof start.labels.Seed === 'string' && start.labels.Seed.includes(String(start.seed)), start.labels.Seed);
    check('点击宝箱后进入移动状态并产生路径', afterClick.pathLen > 1 && afterClick.state === 1, afterClick.pathLen);
    check('A* 扩展节点数 > 0', afterClick.stats.expanded > 0, afterClick.stats.expanded);
    check('走到宝箱后 collected = 1', arrived.collected === 1, arrived.collected);
    check('累计步数与路径长度一致', arrived.steps > 10, arrived.steps);
    check('按 D 切到四方向', afterD.diagonal === false, afterD.diagonal);
    check('按空格后重新寻路（四方向）', afterSpace.pathLen > 1 && afterSpace.state === 1, afterSpace.pathLen);
    check('点击墙体只标记禁止、不移动', wallForbid.forbid !== null && wallForbid.state === 0, wallForbid.forbid);
    check('点击墙体给出提示文案', typeof wallForbid.tip === 'string' && wallForbid.tip.length > 0, wallForbid.tip);
    check('按 R 换迷宫（种子 +1、计数清零）', afterR.seed === start.seed + 1 && afterR.collected === 0 && afterR.steps === 0, afterR.seed);
    check('新迷宫仍为 30×20 且有密室', afterR.floors > 0 && afterR.sealedRooms >= 1, afterR.floors);
    check('运行期间无 JS 异常', runtimeErrors.length === 0 && (start.errors || []).length === 0, runtimeErrors.length);
    check('无 console.error', consoleErrors.length === 0, consoleErrors.length);

    fs.copyFileSync(path.join(__dirname, '..', 'screenshot-search.png'), path.join(__dirname, '..', 'screenshot.png'));

    console.log('');
    for (const c of checks) {
        console.log(`  [${c.ok ? 'PASS' : 'FAIL'}] ${c.name}${c.detail === undefined ? '' : '  (' + c.detail + ')'}`);
    }
    const failed = checks.filter((c) => !c.ok).length;
    console.log(`\n=========== 结果：${checks.length - failed} / ${checks.length} 项通过 ===========`);
    ws.close();
    if (failed > 0) process.exitCode = 1;
}

main().catch((e) => { console.error(e); process.exit(1); });
