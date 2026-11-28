/**
 * End-to-end test of the streaming routes:
 *   POST /api/game/:id/scene/stream   -> title, narration chunks, narration_done, option events
 *   POST /api/game/:id/resolve/stream -> outcome chunks, done (state with score/status)
 */
const BASE = 'http://localhost:3001';

async function readSSE(res, onEvent) {
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buf = '';
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    buf += decoder.decode(value, { stream: true });
    for (;;) {
      const nl = buf.indexOf('\n');
      if (nl === -1) break;
      const line = buf.slice(0, nl).trim();
      buf = buf.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      try {
        onEvent(JSON.parse(line.slice(5)));
      } catch {
        /* ignore partial */
      }
    }
  }
}

const t0 = Date.now();
const ts = () => `[+${((Date.now() - t0) / 1000).toFixed(1)}s]`;

// 1. new game
const newRes = await fetch(`${BASE}/api/game`, { method: 'POST' });
const { state } = await newRes.json();
console.log(`${ts()} new game ${state.id} — day ${state.day}, phase ${state.phase}`);

// 2. scene stream
console.log(`${ts()} --- scene stream ---`);
let narrationChunks = 0;
let narrationDone = false;
let sceneFinal = null;
const sceneRes = await fetch(`${BASE}/api/game/${state.id}/scene/stream`, { method: 'POST' });
console.log(`${ts()} scene stream status ${sceneRes.status} (${sceneRes.headers.get('content-type')})`);
await readSSE(sceneRes, (p) => {
  if (p.type === 'title') console.log(`${ts()} title: ${p.title}`);
  else if (p.type === 'narration') narrationChunks++;
  else if (p.type === 'narration_done') {
    narrationDone = true;
    console.log(`${ts()} narration_done (${narrationChunks} chunks)`);
  } else if (p.type === 'done') {
    sceneFinal = p.scene;
    console.log(`${ts()} done: ${p.scene.options.length} options, narration ${p.scene.narration.length} chars`);
  } else if (p.type === 'censored') console.log(`${ts()} CENSORED`);
  else if (p.type === 'error') console.log(`${ts()} ERROR: ${p.message}`);
});
console.log(
  `${ts()} scene summary: chunks=${narrationChunks} narrationDone=${narrationDone} finalOptions=${sceneFinal?.options.length}`,
);
if (!narrationDone || !sceneFinal || sceneFinal.options.length === 0) {
  console.error('FAIL: scene stream missing expected events');
  process.exit(1);
}

// 3. resolve stream (pick option 0)
console.log(`${ts()} --- resolve stream ---`);
let outcomeChunks = 0;
let outcomeDone = null;
const resolveRes = await fetch(`${BASE}/api/game/${state.id}/resolve/stream`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ action: { type: 'option', index: 0 } }),
});
console.log(`${ts()} resolve stream status ${resolveRes.status}`);
await readSSE(resolveRes, (p) => {
  if (p.type === 'outcome') {
    outcomeChunks++;
    if (outcomeChunks === 1) console.log(`${ts()} first outcome chunk`);
  } else if (p.type === 'done') {
    outcomeDone = p;
    console.log(
      `${ts()} done: score ${p.state.score} (delta ${p.outcome.score_delta}), verdict ${p.outcome.verdict}, phase ${p.state.phase}, outcome ${p.outcome.outcome.length} chars`,
    );
    for (const c of p.outcome.status_changes) console.log(`${ts()}   change: ${c.name} -> ${c.status}`);
  } else if (p.type === 'censored') console.log(`${ts()} CENSORED (fine ${p.fine})`);
  else if (p.type === 'error') console.log(`${ts()} ERROR: ${p.message}`);
});
console.log(`${ts()} resolve summary: chunks=${outcomeChunks} done=${!!outcomeDone}`);
if (outcomeChunks === 0 || !outcomeDone) {
  console.error('FAIL: resolve stream missing expected events');
  process.exit(1);
}
console.log(`${ts()} PASS`);
