import { randomUUID } from 'node:crypto';
import type {
  Action,
  CastMember,
  CustomEventDef,
  GameState,
  Outcome,
  Scene,
  SceneOption,
  Status,
  StatusChange,
  TurnKind,
} from './types.js';
import { chatJSON, extractJSON, streamChat, REFUSAL_RE } from './llm.js';
import {
  DAYS,
  KIND_LABEL,
  PERSONA,
  bonusScenePrompt,
  endingPrompt,
  resolvePrompt,
  rogueScenePrompt,
  scenePrompt,
  stateBlock,
  turnKind,
} from './prompts.js';

export class CensoredError extends Error {}

/** Pool of kid co-star names; each game draws four at random. */
const KID_NAMES = [
  'Ashley', 'Tyler', 'Kayla', 'Cody', 'Brittany', 'Brandon', 'Madison', 'Kyle',
  'Jessica', 'Dylan', 'Taylor', 'Megan', 'Jordan', 'Caitlin', 'Ryan', 'Amber',
  'Austin', 'Hilary', 'Jason', 'Lauren', 'Richard', 'Matt', 'Jeremy', 'Will',
  'Luci', 'Leah',
];

const STATUSES: readonly Status[] = ['sober', 'tipsy', 'drunk', 'high', 'injured', 'dead'];
/** Unfit to perform = the original game's win condition. */
const UNFIT: readonly Status[] = ['drunk', 'high', 'injured', 'dead'];

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function norm(name: string): string {
  return name.toLowerCase().replace(/[^a-z]/g, '');
}

/** Clean up a player-supplied name: strip odd chars, collapse spaces, cap length. */
function sanitizeName(input: unknown): string {
  if (typeof input !== 'string') return '';
  return input
    .replace(/[^\p{L}\p{N} '’.-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 20);
}

export class GameStore {
  private games = new Map<string, GameState>();

  create(playerName = ''): GameState {
    const name = sanitizeName(playerName);
    // The player joins the cast as one of the kids — never draw their name
    // from the pool again, or there would be two of them on set.
    const pool = name ? KID_NAMES.filter((n) => norm(n) !== norm(name)) : KID_NAMES;
    const kids = shuffle(pool).slice(0, name ? 3 : 4);
    const cast: CastMember[] = [
      { name: 'Barney', role: 'barney', status: 'sober' },
      { name: 'Baby Bop', role: 'babybop', status: 'sober' },
      ...(name ? [{ name, role: 'kid' as const, status: 'sober' as Status }] : []),
      ...kids.map((k) => ({ name: k, role: 'kid' as const, status: 'sober' as Status })),
    ];
    const state: GameState = {
      id: randomUUID(),
      playerName: name,
      day: 1,
      turn: 1,
      phase: 'week',
      cast,
      score: 0,
      history: [],
      scene: null,
      bonusAttempt: 0,
      fines: 0,
      ending: null,
    };
    this.games.set(state.id, state);
    return state;
  }

  get(id: string): GameState | null {
    return this.games.get(id) ?? null;
  }
}

function sanitizeScene(data: unknown): Scene {
  const d = (data ?? {}) as Record<string, unknown>;
  const title =
    typeof d.title === 'string' && d.title.trim() ? d.title.trim().slice(0, 120) : 'Untitled Scene';
  const narration =
    typeof d.narration === 'string' && d.narration.trim()
      ? d.narration.trim()
      : 'Something inexplicable happens on set.';
  const options: SceneOption[] = [];
  if (Array.isArray(d.options)) {
    for (const raw of d.options) {
      const o = (raw ?? {}) as Record<string, unknown>;
      const label = typeof o.label === 'string' ? o.label.trim().slice(0, 140) : '';
      if (!label) continue;
      options.push({ label, hint: typeof o.hint === 'string' ? o.hint.trim().slice(0, 140) : '' });
      if (options.length >= 6) break;
    }
  }
  if (options.length < 2) {
    options.push(
      { label: 'Rig a prop for maximum cartoon carnage', hint: 'Classic. Reliable. Loud.' },
      { label: 'Befriend the craft-services lady', hint: 'Every scheme needs an inside man.' },
      { label: 'Improvise something worse', hint: 'Type your own scheme below.' },
    );
  }
  return { title, narration, options };
}

function sanitizeOutcome(data: unknown, state: GameState): Outcome {
  const d = (data ?? {}) as Record<string, unknown>;
  const verdict = (['success', 'partial', 'fail', 'backfire'] as const).includes(
    d.verdict as Outcome['verdict'],
  )
    ? (d.verdict as Outcome['verdict'])
    : 'partial';
  let delta = Math.round(Number(d.score_delta));
  if (!Number.isFinite(delta)) delta = 0;
  delta = Math.max(-500, Math.min(3000, delta));
  const outcomeText =
    typeof d.outcome === 'string' && d.outcome.trim()
      ? d.outcome.trim()
      : 'Nothing much happens. The cameras keep rolling.';

  // Last change per cast member wins; unknown names are dropped.
  const dedup = new Map<string, StatusChange>();
  if (Array.isArray(d.status_changes)) {
    for (const raw of d.status_changes) {
      const c = (raw ?? {}) as Record<string, unknown>;
      const member = state.cast.find((m) => norm(m.name) === norm(String(c.name ?? '')));
      if (!member) continue;
      const status = String(c.status ?? '').toLowerCase() as Status;
      if (!STATUSES.includes(status)) continue;
      if (member.role === 'barney' && state.phase === 'week' && status === 'dead') {
        // Server-side enforcement of the "Barney is indestructible during the week" rule.
        dedup.set(member.name, {
          name: member.name,
          status: 'injured',
          note: 'Barney shrugged it off — he is indestructible until the mall finale.',
        });
      } else {
        dedup.set(member.name, {
          name: member.name,
          status,
          note: typeof c.note === 'string' ? c.note.slice(0, 200) : undefined,
        });
      }
    }
  }
  return { outcome: outcomeText, verdict, score_delta: delta, status_changes: [...dedup.values()] };
}

function applyOutcome(state: GameState, scene: Scene, actionText: string, outcome: Outcome): void {
  for (const ch of outcome.status_changes) {
    const member = state.cast.find((m) => norm(m.name) === norm(ch.name));
    if (member) member.status = ch.status;
  }
  state.score = Math.max(0, state.score + outcome.score_delta);
  const record = {
    day: state.day,
    turn: state.turn,
    kind: turnKind(state),
    title: scene.title,
    action: actionText.slice(0, 200),
    outcome: outcome.outcome.slice(0, 600),
    verdict: outcome.verdict,
  };
  state.history.push(record);
  if (state.history.length > 12) state.history.shift();
}

function advance(state: GameState): void {
  if (state.phase === 'week') {
    const others = state.cast.filter((c) => c.role !== 'barney');
    if (others.every((c) => UNFIT.includes(c.status))) {
      // Whole supporting cast unfit — skip straight to the mall finale.
      state.phase = 'bonus';
      state.bonusAttempt = 0;
      return;
    }
    if (state.turn < 3) {
      state.turn++;
      return;
    }
    if (state.day < 5) {
      state.day++;
      state.turn = 1;
      return;
    }
    state.phase = 'bonus';
    state.bonusAttempt = 0;
    return;
  }
  if (state.phase === 'bonus') {
    const barney = state.cast.find((c) => c.role === 'barney');
    state.bonusAttempt++;
    if (barney && barney.status === 'dead') {
      state.phase = 'over';
      return;
    }
    if (state.bonusAttempt >= 3) {
      state.phase = 'rogue';
    }
    return;
  }
  if (state.phase === 'rogue') {
    state.phase = 'over';
  }
}

function pickCustomEvents(customEvents: CustomEventDef[], kind: TurnKind): CustomEventDef[] {
  return customEvents
    .filter((e) => e.turnType === 'any' || e.turnType === kind)
    .sort(() => Math.random() - 0.5)
    .slice(0, 2);
}

export async function generateScene(state: GameState, customEvents: CustomEventDef[]): Promise<Scene> {
  const user =
    state.phase === 'bonus'
      ? bonusScenePrompt(state)
      : state.phase === 'rogue'
        ? rogueScenePrompt(state)
        : scenePrompt(state, pickCustomEvents(customEvents, turnKind(state)));
  const res = await chatJSON(
    [
      { role: 'system', content: PERSONA },
      { role: 'user', content: user },
    ],
    { maxTokens: 1100 },
  );
  if (!res.ok) throw new CensoredError(res.raw.slice(0, 200));
  const scene = sanitizeScene(res.data);
  state.scene = scene;
  return scene;
}

// --- Streaming scene generation ---
// The model emits JSON like {"title": "...", "narration": "...", "options": [...]}.
// The extractor below incrementally decodes the title and narration string
// values out of the growing content buffer so they can be streamed to the
// browser while the model is still generating.

const LT = String.fromCharCode(60);
const GT = String.fromCharCode(62);
const THINK_OPEN = LT + 'think' + GT;
const THINK_CLOSE = LT + '/think' + GT;

const ESCAPES: Record<string, string> = {
  n: '\n',
  t: '\t',
  r: '',
  b: '',
  f: '',
  '"': '"',
  '\\': '\\',
  '/': '/',
};

/** Position of the opening quote of the value for `"key": "..."`, or null. */
function findKeyValueStart(buffer: string, key: string, from: number): number | null {
  const re = new RegExp('"' + key + '"\\s*:\\s*"', 'g');
  re.lastIndex = from;
  const m = re.exec(buffer);
  return m ? m.index + m[0].length - 1 : null;
}

/** Decodes a JSON string body starting at the opening quote. Partial ok. */
function scanString(buffer: string, start: number): { done: boolean; value: string; pos: number } {
  let out = '';
  let i = start + 1;
  while (i < buffer.length) {
    const c = buffer[i];
    if (c === '\\') {
      if (i + 1 >= buffer.length) return { done: false, value: out, pos: i };
      const e = buffer[i + 1];
      if (e === 'u') {
        if (i + 6 > buffer.length) return { done: false, value: out, pos: i };
        const code = Number.parseInt(buffer.slice(i + 2, i + 6), 16);
        if (Number.isFinite(code)) out += String.fromCharCode(code);
        i += 6;
        continue;
      }
      out += ESCAPES[e] ?? e;
      i += 2;
      continue;
    }
    if (c === '"') return { done: true, value: out, pos: i + 1 };
    out += c;
    i++;
  }
  return { done: false, value: out, pos: i };
}

export interface ExtractSpec {
  key: string;
  /** true = the key may occur many times (e.g. option labels) */
  repeat: boolean;
}

export interface ExtractedChunk {
  key: string;
  text: string;
}

export interface ExtractedValue {
  key: string;
  value: string;
  /** occurrence index for this key (0, 1, 2, ...) */
  index: number;
}

/**
 * Incrementally decodes string values out of a growing JSON buffer as the
 * model generates. Streams chunks for in-progress strings and reports each
 * completed value. Handles any key order and repeated keys.
 */
export function createStringStreamExtractor(specs: ExtractSpec[]) {
  let phase: 'seek' | 'read' | 'complete' = 'seek';
  let reading: ExtractSpec | null = null;
  let strStart = 0;
  let searchFrom = 0;
  let emitted = 0;
  const finishedKeys = new Set<string>();
  const values = new Map<string, string[]>();
  let thinkChecked = false;

  function stripThink(buffer: string): string {
    if (thinkChecked) return buffer;
    const trimmed = buffer.trimStart();
    if (!trimmed) return ''; // nothing decidable yet
    if (!trimmed.startsWith(THINK_OPEN)) {
      thinkChecked = true;
      return buffer;
    }
    const close = buffer.indexOf(THINK_CLOSE);
    if (close === -1) return ''; // still inside the think block
    thinkChecked = true;
    return buffer.slice(close + THINK_CLOSE.length);
  }

  function feed(buffer: string): { chunks: ExtractedChunk[]; completed: ExtractedValue[] } {
    const buf = stripThink(buffer);
    const chunks: ExtractedChunk[] = [];
    const completed: ExtractedValue[] = [];
    for (;;) {
      if (phase === 'seek') {
        let best: { spec: ExtractSpec; q: number } | null = null;
        for (const spec of specs) {
          if (!spec.repeat && finishedKeys.has(spec.key)) continue;
          const q = findKeyValueStart(buf, spec.key, searchFrom);
          if (q !== null && (best === null || q < best.q)) best = { spec, q };
        }
        if (!best) break;
        reading = best.spec;
        strStart = best.q;
        emitted = 0;
        phase = 'read';
        continue;
      }
      if (phase === 'read' && reading) {
        const r = scanString(buf, strStart);
        if (r.value.length > emitted) {
          chunks.push({ key: reading.key, text: r.value.slice(emitted) });
          emitted = r.value.length;
        }
        if (r.done) {
          const arr = values.get(reading.key) ?? [];
          const index = arr.length;
          arr.push(r.value);
          values.set(reading.key, arr);
          completed.push({ key: reading.key, value: r.value, index });
          if (!reading.repeat) finishedKeys.add(reading.key);
          searchFrom = r.pos;
          reading = null;
          phase = 'seek';
          continue;
        }
        break;
      }
      break; // complete
    }
    return { chunks, completed };
  }

  function finalize(): Map<string, string[]> {
    return values;
  }

  return { feed, finalize };
}

export type SceneStreamEvent =
  | { type: 'title'; title: string }
  | { type: 'narration'; text: string }
  | { type: 'narration_done' };
export type SceneStreamResult = { scene: Scene } | { censored: true } | { error: string };

/**
 * Streaming version of generateScene: emits title, narration chunks, a
 * narration_done marker, and each option label as the model generates them,
 * then returns the authoritative sanitized scene.
 */
export async function generateSceneStream(
  state: GameState,
  customEvents: CustomEventDef[],
  onEvent: (e: SceneStreamEvent) => void,
  signal?: AbortSignal,
): Promise<SceneStreamResult> {
  const user =
    state.phase === 'bonus'
      ? bonusScenePrompt(state)
      : state.phase === 'rogue'
        ? rogueScenePrompt(state)
        : scenePrompt(state, pickCustomEvents(customEvents, turnKind(state)));

  const extractor = createStringStreamExtractor([
    { key: 'title', repeat: false },
    { key: 'narration', repeat: false },
  ]);
  let refusalChecked = false;

  const content = await streamChat(
    [
      { role: 'system', content: PERSONA },
      { role: 'user', content: user },
    ],
    { maxTokens: 1100 },
    (buffer) => {
      // Early refusal detection: only while the output is still prose
      // (a refusal never contains a JSON brace).
      if (!refusalChecked && buffer.length >= 60 && !buffer.includes('{')) {
        refusalChecked = true;
        if (REFUSAL_RE.test(buffer)) throw new CensoredError('model refused');
      }
      const e = extractor.feed(buffer);
      for (const c of e.completed) {
        if (c.key === 'title') onEvent({ type: 'title', title: c.value });
        else if (c.key === 'narration') onEvent({ type: 'narration_done' });
      }
      for (const c of e.chunks) {
        if (c.key === 'narration') onEvent({ type: 'narration', text: c.text });
      }
    },
    signal,
  );

  const parsed = extractJSON(content);
  if (parsed !== undefined) {
    const scene = sanitizeScene(parsed);
    state.scene = scene;
    return { scene };
  }
  // Salvage: narration may have streamed even if the tail of the JSON broke.
  const vals = extractor.finalize();
  const narration = vals.get('narration')?.[0];
  if (narration && narration.trim()) {
    const scene = sanitizeScene({
      title: vals.get('title')?.[0] ?? 'Untitled Scene',
      narration,
      options: [],
    });
    state.scene = scene;
    return { scene };
  }
  return { censored: true };
}

export async function resolveAction(
  state: GameState,
  action: Action,
): Promise<{ outcome: Outcome } | { censored: true }> {
  const scene = state.scene;
  if (!scene) throw new Error('No scene to resolve');
  const user = resolvePrompt(state, scene, describeAction(scene, action));
  const res = await chatJSON(
    [
      { role: 'system', content: PERSONA },
      { role: 'user', content: user },
    ],
    { maxTokens: 1000 },
  );
  if (!res.ok) return { censored: true };
  const outcome = sanitizeOutcome(res.data, state);
  await finishResolve(state, scene, action, outcome);
  return { outcome };
}

function describeAction(scene: Scene, action: Action): string {
  return action.type === 'option'
    ? `Option ${action.index + 1}: "${scene.options[action.index]?.label ?? '???'}"`
    : `The player freestyled their own scheme: "${action.text.slice(0, 500)}"`;
}

async function finishResolve(state: GameState, scene: Scene, action: Action, outcome: Outcome): Promise<void> {
  applyOutcome(
    state,
    scene,
    action.type === 'option' ? (scene.options[action.index]?.label ?? 'an option') : action.text,
    outcome,
  );
  advance(state);
  if (state.phase === 'over' && !state.ending) {
    state.ending = await generateEnding(state);
  }
}

export type OutcomeStreamEvent = { type: 'outcome'; text: string };
export type OutcomeStreamResult =
  | { outcome: Outcome }
  | { censored: true }
  | { error: string };

/**
 * Streaming version of resolveAction: emits outcome text chunks as the model
 * generates, then returns the authoritative outcome after applying it to the
 * game state (score, status changes, phase advancement, ending).
 */
export async function resolveActionStream(
  state: GameState,
  action: Action,
  onEvent: (e: OutcomeStreamEvent) => void,
  signal?: AbortSignal,
): Promise<OutcomeStreamResult> {
  const scene = state.scene;
  if (!scene) return { error: 'No scene to resolve' };
  const user = resolvePrompt(state, scene, describeAction(scene, action));

  const extractor = createStringStreamExtractor([{ key: 'outcome', repeat: false }]);
  let refusalChecked = false;

  const content = await streamChat(
    [
      { role: 'system', content: PERSONA },
      { role: 'user', content: user },
    ],
    { maxTokens: 1000 },
    (buffer) => {
      if (!refusalChecked && buffer.length >= 60 && !buffer.includes('{')) {
        refusalChecked = true;
        if (REFUSAL_RE.test(buffer)) throw new CensoredError('model refused');
      }
      const e = extractor.feed(buffer);
      for (const c of e.chunks) {
        if (c.key === 'outcome') onEvent({ type: 'outcome', text: c.text });
      }
    },
    signal,
  );

  const parsed = extractJSON(content);
  if (parsed !== undefined) {
    const outcome = sanitizeOutcome(parsed, state);
    await finishResolve(state, scene, action, outcome);
    return { outcome };
  }
  // Salvage: the outcome text may have streamed even if the JSON tail broke.
  const outcomeText = extractor.finalize().get('outcome')?.[0];
  if (outcomeText && outcomeText.trim()) {
    const outcome = sanitizeOutcome(
      { outcome: outcomeText, verdict: 'partial', score_delta: 0, status_changes: [] },
      state,
    );
    await finishResolve(state, scene, action, outcome);
    return { outcome };
  }
  return { censored: true };
}

async function generateEnding(state: GameState): Promise<string> {
  const barney = state.cast.find((c) => c.role === 'barney');
  const victory = barney?.status === 'dead';
  const res = await chatJSON(
    [
      { role: 'system', content: PERSONA },
      { role: 'user', content: endingPrompt(state, victory) },
    ],
    { maxTokens: 800, temperature: 0.9 },
  );
  if (res.ok) {
    const d = res.data as Record<string, unknown>;
    if (typeof d.ending === 'string' && d.ending.trim()) return d.ending.trim();
  }
  return victory
    ? 'The show is ruined. The network shreds the tapes, the parents cheer, and somewhere a purple suit is quietly auctioned off as scrap. You take Barney\'s place. The show must go on — and you have never been happier.'
    : 'Barney waddles away unscathed. The show is renewed for three more seasons, and you are sentenced to 400 hours of community service — watching every episode. He waves at you through the studio glass. He knows.';
}

/** Headless smoke test: node --import tsx server/game.ts */
if (process.argv[1] && process.argv[1].endsWith('game.ts')) {
  (async () => {
    const store = new GameStore();
    const state = store.create();
    console.log(`Cast: ${state.cast.map((c) => c.name).join(', ')}`);
    const scene = await generateScene(state, []);
    console.log(`\n[${KIND_LABEL[turnKind(state)]}] ${scene.title}\n\n${scene.narration}`);
    scene.options.forEach((o, i) => console.log(`  ${i + 1}. ${o.label}  (${o.hint})`));
    const result = await resolveAction(state, { type: 'option', index: 0 });
    if ('outcome' in result) {
      console.log(`\n→ ${result.outcome.verdict} (${result.outcome.score_delta >= 0 ? '+' : ''}${result.outcome.score_delta})`);
      console.log(result.outcome.outcome);
      console.log(`\nScore: ${state.score} | Day ${state.day} Turn ${state.turn} Phase ${state.phase}`);
      for (const c of state.cast) console.log(`  ${c.name}: ${c.status}`);
    } else {
      console.log('\nCENSORED');
    }
  })();
}
