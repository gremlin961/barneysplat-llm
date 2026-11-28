import { GameStore, generateScene } from '../server/game.js';

const store = new GameStore();
const state = store.create();
for (const c of state.cast) if (c.role !== 'barney') c.status = 'dead';
state.phase = 'rogue';
const scene = await generateScene(state, []);
console.log('ROGUE SCENE:', scene.title);
console.log(scene.narration.slice(0, 300));
scene.options.forEach((o, i) => console.log(`  ${i + 1}. ${o.label}`));
