// 通过 Chrome DevTools Protocol 检查 Web 构建是否真的启动。
// 用法：node tools/cdp-check.js
const fs = require('fs');
const path = require('path');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
    const targets = await (await fetch('http://127.0.0.1:9222/json')).json();
    const page = targets.find((t) => t.type === 'page' && t.url.includes('127.0.0.1:8765'));
    if (!page) throw new Error('未找到游戏页面');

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

    await send('Runtime.enable');
    await send('Log.enable');
    await send('Page.enable');
    await send('Network.enable');
    await send('Network.setCacheDisabled', { cacheDisabled: true });
    await send('Emulation.setDeviceMetricsOverride', {
        width: 1440, height: 1120, deviceScaleFactor: 1, mobile: false,
    });
    await send('Page.addScriptToEvaluateOnNewDocument', {
        source: [
            'window.__lab2Errors = [];',
            'window.addEventListener("error", e => window.__lab2Errors.push(String(e.message || e.error)));',
            'window.addEventListener("unhandledrejection", e => window.__lab2Errors.push(String(e.reason)));',
        ].join('\n'),
    });
    await send('Runtime.evaluate', { expression: 'try { localStorage.clear(); } catch (e) {}' });
    await send('Page.navigate', { url: 'http://127.0.0.1:8765/?v=' + Date.now() });
    await sleep(9000);

    const result = await send('Runtime.evaluate', {
        expression: `JSON.stringify({
            title: document.title,
            errors: window.__lab2Errors || [],
            canvas: (() => { const c = document.getElementById('GameCanvas'); return c ? [c.width, c.height] : null; })(),
            ccReady: typeof cc !== 'undefined',
            scene: (typeof cc !== 'undefined' && cc.director) ? (cc.director.getScene() ? cc.director.getScene().name : null) : null,
            canvasNode: (() => {
                const n = cc.find('Canvas');
                return n ? { children: n.children.map(c => c.name), comps: n.components.map(c => c.constructor.name) } : null;
            })(),
            labels: (() => {
                const n = cc.find('Canvas');
                if (!n) return null;
                const out = {};
                for (const c of n.children) {
                    const l = c.components.find((x) => x.constructor.name === 'Label');
                    if (l) out[c.name] = l.string;
                }
                return out;
            })(),
            rect: (() => { const r = document.getElementById('GameCanvas').getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })(),
            body: document.body.innerText.slice(0, 200),
        })`,
        returnByValue: true,
    });
    console.log(result.result.value);
    const info = JSON.parse(result.result.value);

    const logs = events
        .filter((e) => e.method === 'Runtime.exceptionThrown' || e.method === 'Log.entryAdded' || e.method === 'Runtime.consoleAPICalled')
        .map((e) => {
            if (e.method === 'Runtime.exceptionThrown') return 'EXCEPTION ' + (e.params.exceptionDetails.exception?.description || e.params.exceptionDetails.text);
            if (e.method === 'Log.entryAdded') return e.params.entry.level + ' ' + e.params.entry.text;
            return 'console.' + e.params.type + ' ' + e.params.args.map((a) => a.value ?? a.description ?? '').join(' ');
        });
    logs.forEach((l) => console.log(l));

    const capture = async (name) => {
        const r = await send('Runtime.evaluate', {
            expression: `(() => { const r = document.getElementById('GameCanvas').getBoundingClientRect(); return JSON.stringify({x:r.x,y:r.y,w:r.width,h:r.height}); })()`,
            returnByValue: true,
        });
        const rect = JSON.parse(r.result.value);
        const shot = await send('Page.captureScreenshot', {
            format: 'png',
            captureBeyondViewport: true,
            clip: { x: rect.x, y: rect.y, width: rect.w, height: rect.h, scale: 1 },
        });
        const out = path.join(__dirname, '..', name);
        fs.writeFileSync(out, Buffer.from(shot.data, 'base64'));
        console.log('screenshot -> ' + out + ' (' + rect.w + 'x' + rect.h + ')');
    };

    await send('Runtime.evaluate', { expression: 'cc.profiler && cc.profiler.hideStats && cc.profiler.hideStats()' });
    await capture('screenshot-title.png');

    const hero = `(() => cc.find('Canvas').components.find(c => c.constructor.name === 'HeroRun'))()`;

    // 用真实键盘事件验证输入绑定（Canvas 需要先获得焦点）。
    await send('Page.bringToFront');
    await send('Runtime.evaluate', { expression: 'document.getElementById("GameCanvas").focus()' });
    await send('Input.dispatchKeyEvent', {
        type: 'rawKeyDown', code: 'Space', key: ' ', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    await send('Input.dispatchKeyEvent', {
        type: 'keyUp', code: 'Space', key: ' ', windowsVirtualKeyCode: 32, nativeVirtualKeyCode: 32,
    });
    await sleep(300);
    const keyboard = await send('Runtime.evaluate', {
        expression: `(() => { const h = ${hero}; return h.state; })()`,
        returnByValue: true,
    });
    console.log('state after real Space key: ' + keyboard.result.value + (Number(keyboard.result.value) === 1 ? ' (键盘输入正常)' : ' (改用组件调用)'));

    const start = await send('Runtime.evaluate', {
        expression: `(() => { const h = ${hero}; h.tryJumpOrStart(); return h.constructor.name + ':' + h.state; })()`,
        returnByValue: true,
    });
    console.log('start: ' + start.result.value);
    await sleep(1600);
    await send('Runtime.evaluate', {
        expression: `(() => { const h = ${hero}; h.tryJumpOrStart(); return h.state + ' score=' + h.score + ' dist=' + h.distance; })()`,
        returnByValue: true,
    });
    await sleep(700);
    await capture('screenshot-run.png');

    const play = await send('Runtime.evaluate', {
        expression: `(() => {
            const n = cc.find('Canvas');
            const h = n.components.find(c => c.constructor.name === 'HeroRun');
            const out = {};
            for (const c of n.children) {
                const l = c.components.find((x) => x.constructor.name === 'Label');
                if (l) out[c.name] = l.string;
            }
            return JSON.stringify({ state: h.state, score: h.score, distance: h.distance, coins: h.coins, labels: out });
        })()`,
        returnByValue: true,
    });
    console.log('after play: ' + play.result.value);

    // 不再跳跃，等待撞上障碍，验证死亡与结算。
    let dead = null;
    for (let i = 0; i < 24; i++) {
        await sleep(500);
        const cur = await send('Runtime.evaluate', {
            expression: `(() => { const h = ${hero}; return JSON.stringify({ state: h.state, score: h.score, best: h.best }); })()`,
            returnByValue: true,
        });
        dead = JSON.parse(cur.result.value);
        if (dead.state === 3) break;
    }
    console.log('death check: ' + JSON.stringify(dead));
    await sleep(700);
    await capture('screenshot-gameover.png');

    const restart = await send('Runtime.evaluate', {
        expression: `(() => { const h = ${hero}; h.tryJumpOrStart(); return JSON.stringify({ state: h.state, score: h.score, best: h.best }); })()`,
        returnByValue: true,
    });
    console.log('after restart: ' + restart.result.value);

    const finalErrors = await send('Runtime.evaluate', {
        expression: 'JSON.stringify(window.__lab2Errors || [])',
        returnByValue: true,
    });
    console.log('runtime errors: ' + finalErrors.result.value);
    ws.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
