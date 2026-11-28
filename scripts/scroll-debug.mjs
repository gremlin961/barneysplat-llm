/**
 * Reproduce the scroll bug: play two turns, spy on .narration.scrollTo calls,
 * and measure whether the options menu is fully visible after it appears.
 */
import { spawn } from 'node:child_process';

const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const PORT = 9225;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const chrome = spawn(
  CHROME,
  [
    '--headless=new',
    `--remote-debugging-port=${PORT}`,
    '--user-data-dir=/tmp/barney-chrome-profile3',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-sync',
    '--hide-scrollbars',
    '--window-size=1280,640',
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
const waitFor = async (expr, label, timeout = 60000, interval = 250) => {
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

// start a game so .narration exists, then install the scrollTo spy
await evalJS(`document.querySelectorAll('.menu-item')[0].click()`);
await waitFor(`!!document.querySelector('.narration')`, 'narration');
await evalJS(`(() => {
  const n = document.querySelector('.narration');
  window.__scrollLog = [];
  const orig = n.scrollTo.bind(n);
  n.scrollTo = (o) => {
    window.__scrollLog.push({ top: Math.round(o.top), sh: n.scrollHeight, ch: n.clientHeight });
    return orig(o);
  };
  return 'spy installed';
})()`);

async function measure(label) {
  const m = await evalJS(`(() => {
    const n = document.querySelector('.narration');
    const custom = document.querySelector('.options-custom');
    if (!n || !custom) return null;
    const nr = n.getBoundingClientRect();
    const cr = custom.getBoundingClientRect();
    return {
      atBottom: Math.abs(n.scrollTop + n.clientHeight - n.scrollHeight) < 2,
      customFullyVisible: cr.bottom <= nr.bottom + 1,
      gapPx: Math.round(cr.bottom - nr.bottom),
      scrollTop: Math.round(n.scrollTop),
      scrollHeight: n.scrollHeight,
      clientHeight: n.clientHeight,
    };
  })()`);
  const log = await evalJS(`window.__scrollLog.splice(0).slice(-6)`);
  console.log(`\n=== ${label} ===`);
  console.log('measurement:', JSON.stringify(m));
  console.log('last scrollTo calls (top, scrollHeight at call time):', JSON.stringify(log));
  return m;
}

// skip intro, advance to scene 1
await sleep(400);
await evalJS(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'x'}))`);
await sleep(300);
await evalJS(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'x'}))`);
await waitFor(
  `document.querySelectorAll('.option-row:not(.option-pending)').length >= 3 && !document.querySelector('.option-pending')`,
  'menu 1',
);
await sleep(300);
await measure('TURN 1 — menu visible');

// choose option 1, wait for outcome, advance to scene 2
await evalJS(`document.querySelector('.option-row:not(.option-pending)').click()`);
await waitFor(`!!document.querySelector('.outcome-meta')`, 'outcome meta');
await sleep(300);
await evalJS(`window.dispatchEvent(new KeyboardEvent('keydown',{key:'x'}))`);
await waitFor(
  `document.querySelectorAll('.option-row:not(.option-pending)').length >= 3 && !document.querySelector('.option-pending')`,
  'menu 2',
);
await sleep(300);
await measure('TURN 2 — menu visible');

chrome.kill();
console.log('\nDONE');
process.exit(0);
