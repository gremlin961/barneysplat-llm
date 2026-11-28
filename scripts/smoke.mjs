/* Headless smoke test: plays a few turns through the API. */
const BASE = 'http://localhost:3001';

async function j(url, opts = {}) {
  const res = await fetch(url, { headers: { 'Content-Type': 'application/json' }, ...opts });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`${res.status} ${data.error ?? res.statusText}`);
  return data;
}

const t0 = Date.now();
const s = (ms) => `${((ms) / 1000).toFixed(1)}s`;

async function main() {
  const { state } = await j(`${BASE}/api/game`, { method: 'POST' });
  console.log(`NEW GAME ${state.id} — cast: ${state.cast.map((c) => c.name).join(', ')}`);

  for (let turn = 0; turn < 4; turn++) {
    let t = Date.now();
    const sr = await j(`${BASE}/api/game/${state.id}/scene`, { method: 'POST' });
    if (sr.censored) { console.log('SCENE CENSORED (unexpected in smoke test)'); break; }
    console.log(`\n=== [${s(Date.now() - t)}] ${sr.scene.title}`);
    console.log(sr.scene.narration.slice(0, 220) + '...');
    sr.scene.options.forEach((o, i) => console.log(`   ${i + 1}. ${o.label}`));

    const action =
      turn === 2
        ? { type: 'custom', text: 'I replace the craft-services coffee with a 50/50 mix of espresso and grain alcohol, then blame the intern' }
        : { type: 'option', index: Math.floor(Math.random() * sr.scene.options.length) };

    t = Date.now();
    const rr = await j(`${BASE}/api/game/${state.id}/resolve`, {
      method: 'POST',
      body: JSON.stringify({ action }),
    });
    if (rr.censored) {
      console.log(`[${s(Date.now() - t)}] CENSORED — fined $${rr.fine}`);
      continue;
    }
    console.log(`[${s(Date.now() - t)}] ${action.type === 'custom' ? 'FREESTYLE' : 'OPTION ' + (action.index + 1)} → ${rr.outcome.verdict} ${rr.outcome.score_delta >= 0 ? '+' : ''}${rr.outcome.score_delta} pts`);
    console.log('   ' + rr.outcome.outcome.slice(0, 200) + '...');
    if (rr.outcome.status_changes.length) {
      console.log('   changes: ' + rr.outcome.status_changes.map((c) => `${c.name}→${c.status}`).join(', '));
    }
    console.log(`   state: day ${rr.state.day} turn ${rr.state.turn} phase ${rr.state.phase} score ${rr.state.score}`);
    if (rr.state.phase === 'over') { console.log('GAME OVER:', rr.state.ending?.slice(0, 150)); break; }
  }

  // scores + events round trip
  const sc = await j(`${BASE}/api/scores`, { method: 'POST', body: JSON.stringify({ initials: 'TST', score: 1234, summary: 'smoke test' }) });
  console.log(`\nSCORES: ${sc.scores.length} entries, top: ${JSON.stringify(sc.scores[0])}`);
  const ev = await j(`${BASE}/api/events`, { method: 'POST', body: JSON.stringify({ title: 'Smoke Test Event', setting: 'The cast visits a petting zoo.', options: ['Swap the goat feed'], turnType: 'fieldtrip' }) });
  console.log(`EVENTS: ${ev.events.length} entries`);
  const ev2 = await j(`${BASE}/api/events/${ev.events[ev.events.length - 1].id}`, { method: 'DELETE' });
  console.log(`EVENTS after delete: ${ev2.events.length}`);
  console.log(`\nTOTAL: ${s(Date.now() - t0)}`);
}

main().catch((e) => { console.error('SMOKE FAIL:', e.message); process.exit(1); });
