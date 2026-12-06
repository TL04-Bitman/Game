// 在已打开的游戏页面中执行一段表达式并打印结果。
// 用法：node tools/cdp-eval.js "JSON.stringify(...)"
const expression = process.argv[2] || 'document.title';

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
    ws.onmessage = (ev) => {
        const msg = JSON.parse(ev.data);
        if (msg.id && pending.has(msg.id)) {
            const { resolve, reject } = pending.get(msg.id);
            pending.delete(msg.id);
            msg.error ? reject(new Error(JSON.stringify(msg.error))) : resolve(msg.result);
        }
    };
    const send = (method, params = {}) => new Promise((resolve, reject) => {
        const id = ++seq;
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
    });
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) {
        console.error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
        process.exitCode = 1;
    } else {
        console.log(typeof result.result.value === 'string' ? result.result.value : JSON.stringify(result.result.value));
    }
    ws.close();
}

main().catch((e) => { console.error(e); process.exit(1); });
