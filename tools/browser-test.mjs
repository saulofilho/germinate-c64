// Headless Chrome over CDP: opens the page, clicks PLANT, samples the border and audio, saves a screenshot.
// Usage: node tools/browser-test.mjs "http://localhost:8873/?prg=hello" shot.png /path/to/temp-profile
import { spawn } from 'node:child_process';
import fs from 'node:fs';
const [url, shot, prof] = process.argv.slice(2);
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', [
  '--headless=new', '--remote-debugging-port=9333', '--user-data-dir=' + prof,
  '--autoplay-policy=no-user-gesture-required', '--no-first-run', '--window-size=900,800', 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let tgt;
for (let i = 0; i < 50 && !tgt; i++) { await sleep(200); try { tgt = (await (await fetch('http://127.0.0.1:9333/json')).json()).find(t => t.type === 'page'); } catch {} }
const ws = new WebSocket(tgt.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pend = {}; const logs = [];
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } else if (d.method === 'Runtime.consoleAPICalled' || d.method === 'Runtime.exceptionThrown') logs.push(JSON.stringify(d.params).slice(0, 300)); };
const send = (method, params = {}) => new Promise(r => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const ev = async (expr) => { const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true, timeout: 20000 }); return r.result?.result?.value ?? r; };
await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url }); await sleep(2500);
console.log('status:', await ev("document.getElementById('status').textContent"));
const t0 = Date.now();
console.log('click:', await ev("(()=>{document.getElementById('go').click(); return 'ok'})()"), Date.now() - t0, 'ms');
for (let k=0;k<4;k++){ await sleep(Number(process.env.WAIT||700)); console.log('px', await ev("[...document.getElementById('scr').getContext('2d').getImageData(2,2,1,1).data].slice(0,3).join(',')")); }
console.log('after 4s:', JSON.stringify(await ev(`(()=>{const s=window.__germinate,M=s.M,p=M._emu_ring_ptr()>>2,n=M._emu_ring_size(),w=s.ringW();let pk=0;for(let i=1;i<20000;i++)pk=Math.max(pk,Math.abs(M.HEAPF32[p+((w-i)&(n-1))]));return {cnt:s.peek(0x084a),ring:w,peak:+pk.toFixed(3),px:[...document.getElementById('scr').getContext('2d').getImageData(2,2,1,1).data].join(','),frames:window.__frames}})()`)));
const png = await send('Page.captureScreenshot', { format: 'png' });
fs.writeFileSync(shot, Buffer.from(png.result.data, 'base64'));
console.log('logs:', logs.join('\n'));
ws.close(); chrome.kill(); process.exit(0);
