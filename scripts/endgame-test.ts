/* Endgame path test: bonus round → rogue mode → ending, driven directly against the engine. */
import { GameStore, generateScene, resolveAction } from '../server/game.js';

const store = new GameStore();
const state = store.create();
console.log('cast:', state.cast.map((c) => c.name).join(', '));

// Fast-forward: whole supporting cast unfit → week skipped, straight to the mall.
for (const c of state.cast) if (c.role !== 'barney') c.status = 'dead';
state.phase = 'bonus';
state.bonusAttempt = 0;

for (let attempt = 1; attempt <= 3; attempt++) {
  const scene = await generateScene(state, []);
  console.log(`\n=== MALL ATTEMPT ${attempt}: ${scene.title}`);
  console.log(scene.narration.slice(0, 180) + '...');
  scene.options.forEach((o, i) => console.log(`   ${i + 1}. ${o.label}`));
  // Deliberately pick a WEAK option so Barney survives all 3 attempts → rogue mode.
  const weak = scene.options.findIndex((o) => /wave|yell|sing|ask|hug|compliment|shake/i.test(o.label));
  const result = await resolveAction(state, { type: 'option', index: weak === -1 ? 0 : weak });
  if ('censored' in result) { console.log('   CENSORED'); continue; }
  console.log(`   → ${result.outcome.verdict} ${result.outcome.score_delta} pts | phase: ${state.phase} attempts: ${state.bonusAttempt}`);
  const barney = state.cast.find((c) => c.role === 'barney');
  console.log(`   barney: ${barney?.status}`);
  if (state.phase === 'over') break;
}

if (state.phase === 'rogue') {
  console.log('\n=== ROGUE MODE ===');
  const scene = await generateScene(state, []);
  console.log(scene.title);
  console.log(scene.narration.slice(0, 250) + '...');
  const result = await resolveAction(state, {
    type: 'custom',
    text: 'I pour a Cinnabon on the floor to lure Barney onto a pressure plate wired to the mall anvil display',
  });
  if ('censored' in result) console.log('CENSORED');
  else {
    console.log(`→ ${result.outcome.verdict} ${result.outcome.score_delta} pts`);
    console.log(result.outcome.outcome.slice(0, 250) + '...');
  }
}

console.log('\n=== FINAL ===');
console.log('phase:', state.phase, '| score:', state.score);
const barney = state.cast.find((c) => c.role === 'barney');
console.log('barney:', barney?.status);
console.log('ENDING:', state.ending?.slice(0, 300));
