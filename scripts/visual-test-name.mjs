/**
 * Visual check: title screen with name entry, personalized intro, player in cast.
 */
import { spawn } from 'node:child_process';
import { writeFileSync, mkdirSync } from 'node:fs';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9224;
const OUT = '/private/var/folders/pl/8fkdf9kn62323wywyzw6wtlr0000gp/T/opencode/barney-shots';
mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/barney-chrome-profile2',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--hide-scrollbars',
    '--window-size=1280,900',
    'about:blank',
  ],
  { stdio: 'ignore' },
);

let target = null;
for (let i = 0; i < 60; i++) {
  try {
    const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
    target = list.find((t) => t.type === 'page');
    if (target) break;
  } catch {}
  await sleep(250);
}
if (!target) {
  console.error('no devtools target');
  chrome.kill();
  process.exit(1);
}

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((res, rej) => {
  ws.onopen = res;
  ws.onerror = () => rej(new Error('ws error'));
});
let msgId = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
};
const send = (method, params = {}) =>
  new Promise((res) => {
    const id = ++msgId;
    pending.set(id, res);
    ws.send(JSON.stringify({ id, method, params }));
  });
const evalJS = async (expression) => {
  const r = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.text ?? 'eval exception');
  return r.result?.result?.value;
};
const shot = async (name) => {
  const r = await send('Page.captureScreenshot', { format: 'png' });
  writeFileSync(`${OUT}/${name}.png`, Buffer.from(r.result.data, 'base64'));
  console.log(`shot: ${name}.png`);
};
const waitFor = async (expr, label, timeout = 45000, interval = 250) => {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    try {
      if (await evalJS(expr)) return;
    } catch {}
    await sleep(interval);
  }
  throw new Error('timeout: ' + label);
};

await send('Page.enable');
await send('Runtime.enable');
await send('Page.navigate', { url: 'http://localhost:3001' });
await waitFor(`document.readyState === 'complete'`, 'load');
await sleep(1000);
await shot('6-title-with-name');

// type a name into the input, then start
await evalJS(`document.querySelector('.name-input').focus()`);
await send('Input.insertText', { text: 'Matt' });
await sleep(200);
await evalJS(`document.querySelectorAll('.menu-item')[0].click()`);
await waitFor(`!!document.querySelector('.block-intro')`, 'intro');
await sleep(400);
await evalJS(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'x'}))`);
await sleep(300);
await shot('7-personalized-intro');
await evalJS(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'x'}))`);

// wait for the interactive options menu, then screenshot the cast panel
await waitFor(
  `document.querySelectorAll('.option-row:not(.option-pending)').length >= 3 && !document.querySelector('.option-pending')`,
  'scene ready',
);
await sleep(400);
await shot('8-cast-with-player');

chrome.kill();
console.log('DONE');
process.exit(0);
