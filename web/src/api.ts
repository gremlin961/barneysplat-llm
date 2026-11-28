import type { Action, CustomEventDef, GameState, Outcome, ResolveResponse, Scene, SceneResponse, ScoreEntry } from './types.js';

async function j<T>(url: string, opts: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...opts,
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? res.statusText);
  return data;
}

/** Reads a server-sent-events body, invoking onEvent per complete data line. */
async function readSSE(res: Response, onEvent: (payload: Record<string, unknown>) => void): Promise<void> {
  const reader = res.body!.getReader();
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
        onEvent(JSON.parse(line.slice(5)) as Record<string, unknown>);
      } catch {
        // incomplete line — ignore
      }
    }
  }
}

async function openStream(url: string, init: RequestInit): Promise<Response> {
  const res = await fetch(url, init);
  if (!res.ok || !res.body) {
    const d = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(d.error ?? res.statusText);
  }
  return res;
}

export interface SceneStreamHandlers {
  onTitle: (title: string) => void;
  onNarration: (chunk: string) => void;
  onNarrationDone: () => void;
}

/**
 * Streaming scene generation: consumes the server's SSE events and invokes
 * handlers as the title, narration chunks, and option labels arrive.
 */
export async function streamScene(
  id: string,
  signal: AbortSignal,
  handlers: SceneStreamHandlers,
): Promise<{ state: GameState; scene: Scene } | { censored: true } | { error: string }> {
  const res = await openStream(`/api/game/${id}/scene/stream`, { method: 'POST', signal });
  let final: { state: GameState; scene: Scene } | { censored: true } | { error: string } | null = null;
  await readSSE(res, (p) => {
    if (p.type === 'title') handlers.onTitle(String(p.title));
    else if (p.type === 'narration') handlers.onNarration(String(p.text));
    else if (p.type === 'narration_done') handlers.onNarrationDone();
    else if (p.type === 'done') final = { state: p.state as GameState, scene: p.scene as Scene };
    else if (p.type === 'censored') final = { censored: true };
    else if (p.type === 'error') final = { error: String(p.message) };
  });
  if (!final) throw new Error('The scene stream ended without a result.');
  return final;
}

/**
 * Streaming resolution: consumes outcome text chunks, resolves with the
 * authoritative outcome (score / status changes applied server-side).
 */
export async function streamResolve(
  id: string,
  action: Action,
  signal: AbortSignal,
  handlers: { onOutcome: (chunk: string) => void },
): Promise<
  | { state: GameState; outcome: Outcome }
  | { censored: true; state: GameState; fine: number }
  | { error: string }
> {
  const res = await openStream(`/api/game/${id}/resolve/stream`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
    signal,
  });
  let final:
    | { state: GameState; outcome: Outcome }
    | { censored: true; state: GameState; fine: number }
    | { error: string }
    | null = null;
  await readSSE(res, (p) => {
    if (p.type === 'outcome') handlers.onOutcome(String(p.text));
    else if (p.type === 'done') final = { state: p.state as GameState, outcome: p.outcome as Outcome };
    else if (p.type === 'censored')
      final = { censored: true, state: p.state as GameState, fine: Number(p.fine ?? 25) };
    else if (p.type === 'error') final = { error: String(p.message) };
  });
  if (!final) throw new Error('The resolution stream ended without a result.');
  return final;
}

export const api = {
  newGame: (name?: string) =>
    j<{ state: GameState }>('/api/game', { method: 'POST', body: JSON.stringify({ name: name ?? '' }) }),
  scene: (id: string) => j<SceneResponse>(`/api/game/${id}/scene`, { method: 'POST' }),
  resolve: (id: string, action: Action) =>
    j<ResolveResponse>(`/api/game/${id}/resolve`, { method: 'POST', body: JSON.stringify({ action }) }),
  streamScene,
  streamResolve,
  scores: () => j<{ scores: ScoreEntry[] }>('/api/scores'),
  submitScore: (entry: { initials: string; score: number; summary: string }) =>
    j<{ scores: ScoreEntry[] }>('/api/scores', { method: 'POST', body: JSON.stringify(entry) }),
  events: () => j<{ events: CustomEventDef[] }>('/api/events'),
  addEvent: (e: { title: string; setting: string; options: string[]; turnType: string }) =>
    j<{ events: CustomEventDef[] }>('/api/events', { method: 'POST', body: JSON.stringify(e) }),
  removeEvent: (id: string) => j<{ events: CustomEventDef[] }>(`/api/events/${id}`, { method: 'DELETE' }),
};
