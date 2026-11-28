/**
 * Visual verification: drives headless Chrome over CDP, plays one full turn,
 * and captures screenshots at each stage of the streaming UI.
 */
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9223;
const OUT = '/private/var/folders/pl/8fkdf9kn62323wywyzw6wtlr0000gp/T/opencode/barney-shots';
mkdirSync(OUT, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

console.log('launching headless chrome...');
const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/barney-chrome-profile',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--hide-scrollbars',
    '--window-size=1280,900',
    'about:blank',
  ],
  { stdio: 'ignore' },
);
chrome.on('error', (e) => {
  console.error('chrome failed to launch:', e.message);
  process.exit(1);
});

// wait for the devtools endpoint
let target = null;
for (let i = 0; i < 60; i++) {
  try {
    const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
    const list = await res.json();
    target = list.find((t) => t.type === 'page');
    if (target) break;
  } catch {}
  await sleep(250);
}
if (!target) {
  console.error('no devtools target found');
  chrome.kill();
  process.exit(1);
}
console.log('devtools target ready');

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = (e) => rej(new Error('ws error'));
});

let msgId = 0;
const pending = new Map();
const consoleErrors = [];
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
  if (m.method === 'Runtime.exceptionThrown') {
    consoleErrors.push(m.params?.exceptionDetails?.text ?? 'exception');
  }
  if (m.method === 'Runtime.consoleAPICalled' && m.params?.type === 'error') {
    consoleErrors.push(m.params.args?.map((a) => a.value ?? a.description ?? '').join(' '));
  }
};
function send(method, params = {}) {
  return new Promise((res) => {
    const id = ++msgId;
    pending.set(id, res);
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evalJS(expression) {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.error) throw new Error(r.error.message);
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.text ?? 'eval exception');
  return r.result?.result?.value;
}
async function shot(name) {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, 'base64'));
  console.log(`shot: ${name}.png`);
}
async function waitFor(expr, label, timeout = 45000, interval = 250) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try {
      if (await evalJS(expr)) return;
    } catch {}
    await sleep(interval);
  }
  throw new Error('timeout waiting for: ' + label);
}

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url: 'http://localhost:3001' });
await waitFor(`document.readyState === 'complete'`, 'page load');
await sleep(1000); // react mount
await shot('1-title');

// start a new game
await evalJS(`document.querySelectorAll('.menu-item')[0].click()`);
await waitFor(`!!document.querySelector('.block-intro')`, 'intro block');
await sleep(500);
// skip the intro typewriter, then advance to the first scene
await evalJS(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'x'}))`);
await sleep(400);
await evalJS(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'x'}))`);
console.log('scene requested — waiting for options to stream in...');

// options are generated after the narration: loading box shows while they build
await waitFor(`!!document.querySelector('.block-scene') && !!document.querySelector('.loading-box')`, 'options loading');
await shot('2-options-loading');

// wait for the interactive menu (options appear all at once when ready)
await waitFor(
  `document.querySelectorAll('.option-row:not(.option-pending)').length >= 3 && !document.querySelector('.option-pending')`,
  'interactive options',
);
await sleep(400);
await shot('3-scene-ready');

// choose option 1 and catch the outcome mid-stream
await evalJS(`document.querySelector('.option-row:not(.option-pending)').click()`);
await waitFor(`!!document.querySelector('.block-outcome .cursor')`, 'outcome streaming');
await shot('4-outcome-streaming');

// score/verdict render only after the stream completes
await waitFor(`!!document.querySelector('.outcome-meta')`, 'outcome meta');
await sleep(400);
await shot('5-outcome-complete');

console.log('console errors:', consoleErrors.length ? consoleErrors : 'none');
chrome.kill();
console.log('DONE');
process.exit(0);
