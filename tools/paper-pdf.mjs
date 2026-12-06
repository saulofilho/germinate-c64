// Print the paper (docs/paper/index.html) to PDF with headless Chrome.
// Usage: node tools/paper-pdf.mjs <url> <out.pdf> <temp-profile-dir>
// e.g.   node tools/paper-pdf.mjs http://localhost:8873/paper/ docs/paper/germinate-paper.pdf build/chrome-prof-paper
import { spawn } from 'node:child_process';
import fs from 'node:fs';

const [url, out, prof] = process.argv.slice(2);
if (!url || !out || !prof) { console.log('usage: node tools/paper-pdf.mjs <url> <out.pdf> <temp-profile-dir>'); process.exit(2); }
const port = 9337;
const chrome = spawn('/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ['--headless=new', `--remote-debugging-port=${port}`, '--user-data-dir=' + prof, 'about:blank'], { stdio: 'ignore' });
const sleep = ms => new Promise(r => setTimeout(r, ms));
let t;
for (let i = 0; i < 50 && !t; i++) { await sleep(200); try { t = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(x => x.type === 'page'); } catch {} }
const ws = new WebSocket(t.webSocketDebuggerUrl);
await new Promise(r => ws.onopen = r);
let id = 0; const pend = {}; const errors = [];
ws.onmessage = m => { const d = JSON.parse(m.data); if (d.id && pend[d.id]) { pend[d.id](d); delete pend[d.id]; } else if (d.method === 'Runtime.exceptionThrown') errors.push(d.params.exceptionDetails.text); };
const send = (method, params = {}) => new Promise(r => { pend[++id] = r; ws.send(JSON.stringify({ id, method, params })); });
const ev = async e => (await send('Runtime.evaluate', { expression: e, returnByValue: true, awaitPromise: true })).result?.result?.value;
await send('Runtime.enable'); await send('Page.enable');
await send('Page.navigate', { url }); await sleep(1500);
await ev('document.fonts.ready.then(() => Promise.all([...document.images].map(i => i.complete || new Promise(r => i.onload = i.onerror = r))))');
const broken = await ev('[...document.images].filter(i => !i.naturalWidth).map(i => i.src)');
const pdf = await send('Page.printToPDF', { printBackground: true, preferCSSPageSize: true,
  displayHeaderFooter: true, headerTemplate: '<span></span>',
  footerTemplate: '<div style="font:8px Helvetica,Arial,sans-serif;width:100%;text-align:center;color:#666"><span class="pageNumber"></span></div>' });
fs.writeFileSync(out, Buffer.from(pdf.result.data, 'base64'));
const pages = (Buffer.from(pdf.result.data, 'base64').toString('latin1').match(/\/Type\s*\/Page[^s]/g) || []).length;
console.log(`${out}: ${pages} pages; broken images: ${broken.length ? broken.join(', ') : 'none'}; errors: ${errors.length ? errors.join('; ') : 'none'}`);
ws.close(); chrome.kill(); process.exit(0);
