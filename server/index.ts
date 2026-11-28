import express from 'express';
import path from 'node:path';
import { ENV } from './env.js';
import { CensoredError, GameStore, generateScene, generateSceneStream, resolveAction, resolveActionStream } from './game.js';
import { eventStore, scoreStore } from './store.js';
import type { Action, TurnType } from './types.js';

const app = express();
app.use(express.json({ limit: '1mb' }));

const games = new GameStore();

/** Switch a response to SSE mode; returns a send() helper. */
function startSSE(res: express.Response): (payload: unknown) => void {
  res.writeHead(200, {
    'Content-Type': 'text/event-stream; charset=utf-8',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  return (payload: unknown) => {
    if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`);
  };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, game: 'BARNEYSPLAT!', version: '0.42' });
});

// --- Game ---

app.post('/api/game', (req, res) => {
  res.json({ state: games.create(req.body?.name) });
});

app.post('/api/game/:id/scene', async (req, res) => {
  const state = games.get(req.params.id);
  if (!state) return res.status(404).json({ error: 'Game not found' });
  if (state.phase === 'over') return res.status(409).json({ error: 'Game over' });
  try {
    const events = await eventStore.list();
    const scene = await generateScene(state, events);
    res.json({ state, scene });
  } catch (err) {
    if (err instanceof CensoredError) {
      return res.json({ state, censored: true });
    }
    console.error('[scene]', err);
    res.status(502).json({ error: 'The game master is unreachable (LLM error).' });
  }
});

app.post('/api/game/:id/scene/stream', async (req, res) => {
  const state = games.get(req.params.id);
  if (!state) return res.status(404).json({ error: 'Game not found' });
  if (state.phase === 'over') return res.status(409).json({ error: 'Game over' });

  const send = startSSE(res);

  // If the browser goes away mid-stream, stop generating upstream.
  const upstream = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) upstream.abort();
  });

  try {
    const events = await eventStore.list();
    const result = await generateSceneStream(state, events, send, upstream.signal);
    if ('scene' in result) send({ type: 'done', state, scene: result.scene });
    else if ('censored' in result) send({ type: 'censored' });
    else send({ type: 'error', message: result.error });
  } catch (err) {
    if (err instanceof CensoredError) {
      send({ type: 'censored' });
    } else if (!upstream.signal.aborted) {
      console.error('[scene-stream]', err);
      send({ type: 'error', message: 'The game master is unreachable (LLM error).' });
    }
  } finally {
    res.end();
  }
});

app.post('/api/game/:id/resolve/stream', async (req, res) => {
  const state = games.get(req.params.id);
  if (!state) return res.status(404).json({ error: 'Game not found' });
  if (state.phase === 'over') return res.status(409).json({ error: 'Game over' });
  const action = req.body?.action as Action | undefined;
  if (!action || (action.type !== 'option' && action.type !== 'custom')) {
    return res.status(400).json({ error: 'Bad action' });
  }
  if (action.type === 'option' && (typeof action.index !== 'number' || action.index < 0)) {
    return res.status(400).json({ error: 'Bad option index' });
  }
  if (action.type === 'custom' && (typeof action.text !== 'string' || !action.text.trim())) {
    return res.status(400).json({ error: 'Empty scheme' });
  }

  const send = startSSE(res);
  const upstream = new AbortController();
  res.on('close', () => {
    if (!res.writableEnded) upstream.abort();
  });

  const censor = () => {
    state.fines += 25;
    state.score = Math.max(0, state.score - 25);
    send({ type: 'censored', state, fine: 25 });
  };

  try {
    const result = await resolveActionStream(state, action, send, upstream.signal);
    if ('outcome' in result) send({ type: 'done', state, outcome: result.outcome });
    else if ('censored' in result) censor();
    else send({ type: 'error', message: result.error });
  } catch (err) {
    if (err instanceof CensoredError) censor();
    else if (!upstream.signal.aborted) {
      console.error('[resolve-stream]', err);
      send({ type: 'error', message: 'The game master is unreachable (LLM error).' });
    }
  } finally {
    res.end();
  }
});

app.post('/api/game/:id/resolve', async (req, res) => {
  const state = games.get(req.params.id);
  if (!state) return res.status(404).json({ error: 'Game not found' });
  if (state.phase === 'over') return res.status(409).json({ error: 'Game over' });
  const action = req.body?.action as Action | undefined;
  if (!action || (action.type !== 'option' && action.type !== 'custom')) {
    return res.status(400).json({ error: 'Bad action' });
  }
  if (action.type === 'option' && (typeof action.index !== 'number' || action.index < 0)) {
    return res.status(400).json({ error: 'Bad option index' });
  }
  if (action.type === 'custom' && (typeof action.text !== 'string' || !action.text.trim())) {
    return res.status(400).json({ error: 'Empty scheme' });
  }
  try {
    const result = await resolveAction(state, action);
    if ('censored' in result) {
      state.fines += 25;
      state.score = Math.max(0, state.score - 25);
      return res.json({ state, censored: true, fine: 25 });
    }
    res.json({ state, outcome: result.outcome });
  } catch (err) {
    console.error('[resolve]', err);
    res.status(502).json({ error: 'The game master is unreachable (LLM error).' });
  }
});

// --- High scores ---

app.get('/api/scores', async (_req, res) => {
  res.json({ scores: await scoreStore.list() });
});

app.post('/api/scores', async (req, res) => {
  const initials = String(req.body?.initials ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 3);
  const score = Math.round(Number(req.body?.score));
  const summary = String(req.body?.summary ?? '').slice(0, 200);
  if (!initials || !Number.isFinite(score)) {
    return res.status(400).json({ error: 'Need initials (1-3 chars) and a numeric score' });
  }
  res.json({ scores: await scoreStore.add({ initials, score, summary }) });
});

// --- Custom events ---

const TURN_TYPES: readonly TurnType[] = ['random', 'fieldtrip', 'closing', 'any'];

app.get('/api/events', async (_req, res) => {
  res.json({ events: await eventStore.list() });
});

app.post('/api/events', async (req, res) => {
  const title = String(req.body?.title ?? '').trim().slice(0, 120);
  const setting = String(req.body?.setting ?? '').trim().slice(0, 2000);
  const turnType = String(req.body?.turnType ?? 'any') as TurnType;
  const options = Array.isArray(req.body?.options)
    ? req.body.options.map((o: unknown) => String(o).trim().slice(0, 140)).filter(Boolean).slice(0, 8)
    : [];
  if (!title || !setting) {
    return res.status(400).json({ error: 'Title and setting are required' });
  }
  if (!TURN_TYPES.includes(turnType)) {
    return res.status(400).json({ error: 'Bad turn type' });
  }
  res.json({ events: await eventStore.add({ title, setting, options, turnType }) });
});

app.delete('/api/events/:id', async (req, res) => {
  res.json({ events: await eventStore.remove(req.params.id) });
});

// --- Static frontend ---

const webDist = path.join(process.cwd(), 'web', 'dist');
app.use(express.static(webDist));
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api')) {
    return res.sendFile(path.join(webDist, 'index.html'));
  }
  next();
});

app.listen(ENV.port, () => {
  console.log(`\n  BARNEYSPLAT! door server running at http://localhost:${ENV.port}\n`);
});
