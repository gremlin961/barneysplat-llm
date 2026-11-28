import { ENV } from './env.js';

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export type ChatJSONResult =
  | { ok: true; data: unknown }
  | { ok: false; censored: boolean; raw: string };

/** Heuristics for "the model refused" — only consulted when no valid JSON came back. */
export const REFUSAL_RE =
  /\b(i can'?t|i cannot|i'?m unable|i am unable|i won'?t|i will not|cannot assist|can'?t assist|unable to (help|assist|comply|fulfill)|against my (guidelines|principles|values)|not appropriate for me)\b/i;

const REQUEST_TIMEOUT_MS = 180_000;

export async function chatJSON(
  messages: ChatMessage[],
  opts: { maxTokens?: number; temperature?: number } = {},
): Promise<ChatJSONResult> {
  const maxAttempts = 3;
  let lastRaw = '';
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const msgs: ChatMessage[] =
      attempt === 0
        ? messages
        : [
            ...messages,
            {
              role: 'user',
              content:
                'Your previous reply was not valid JSON. Reply again with ONLY the JSON object. No prose, no markdown fences.',
            },
          ];
    try {
      const content = await chat(msgs, opts);
      lastRaw = content;
      const parsed = extractJSON(content);
      if (parsed !== undefined) return { ok: true, data: parsed };
      if (REFUSAL_RE.test(content)) return { ok: false, censored: true, raw: content };
    } catch {
      // network / HTTP error — fall through and retry
    }
  }
  return { ok: false, censored: REFUSAL_RE.test(lastRaw), raw: lastRaw };
}

async function chat(messages: ChatMessage[], opts: { maxTokens?: number; temperature?: number }): Promise<string> {
  const res = await fetch(`${ENV.llmBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ENV.llmApiKey}`,
    },
    body: JSON.stringify({
      model: ENV.llmModel,
      messages,
      max_tokens: opts.maxTokens ?? 1500,
      temperature: opts.temperature ?? 0.85,
      response_format: { type: 'json_object' },
      // GLM 5.3 Flash always thinks; cap the effort for faster turns.
      reasoning_effort: 'low',
    }),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });
  if (!res.ok) {
    throw new Error(`LLM HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  const json = (await res.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = json?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new Error('LLM returned empty content');
  }
  return content;
}

/**
 * Streaming variant: requests `stream: true`, parses the SSE wire format,
 * accumulates `delta.content` (ignoring `delta.reasoning`), and invokes
 * `onDelta` with the full content buffer after each delta. Throws if the
 * `onDelta` callback throws (used to abort early, e.g. on refusals).
 */
export async function streamChat(
  messages: ChatMessage[],
  opts: { maxTokens?: number; temperature?: number } = {},
  onDelta: (fullContent: string) => void,
  signal?: AbortSignal,
): Promise<string> {
  const timeout = AbortSignal.timeout(REQUEST_TIMEOUT_MS);
  const abort = signal ? AbortSignal.any([signal, timeout]) : timeout;
  const res = await fetch(`${ENV.llmBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${ENV.llmApiKey}`,
    },
    body: JSON.stringify({
      model: ENV.llmModel,
      messages,
      max_tokens: opts.maxTokens ?? 1500,
      temperature: opts.temperature ?? 0.85,
      response_format: { type: 'json_object' },
      reasoning_effort: 'low',
      stream: true,
    }),
    signal: abort,
  });
  if (!res.ok) {
    throw new Error(`LLM HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  if (!res.body) throw new Error('LLM returned no body');

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let sse = '';
  let content = '';
  let callbackError: unknown = null;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    sse += decoder.decode(value, { stream: true });
    for (;;) {
      const nl = sse.indexOf('\n');
      if (nl === -1) break;
      const line = sse.slice(0, nl).trim();
      sse = sse.slice(nl + 1);
      if (!line.startsWith('data:')) continue;
      const data = line.slice(5).trim();
      if (!data || data === '[DONE]') continue;
      try {
        const chunk = JSON.parse(data) as { choices?: Array<{ delta?: { content?: string } }> };
        const delta = chunk.choices?.[0]?.delta?.content;
        if (typeof delta === 'string' && delta) {
          content += delta;
          if (callbackError === null) {
            try {
              onDelta(content);
            } catch (e) {
              callbackError = e;
            }
          }
        }
      } catch {
        // not a complete JSON line yet — ignore
      }
    }
    if (callbackError !== null) {
      await reader.cancel().catch(() => {});
      break;
    }
  }
  if (callbackError !== null) throw callbackError;
  return content;
}

/**
 * Robust JSON extraction: strips <think> blocks and code fences, tries a direct
 * parse, then falls back to a balanced-brace scan for the first JSON object.
 */
export function extractJSON(text: string): unknown {
  let t = text.trim();
  t = t.replace(new RegExp("<think>" + "[\\s\\S]*?" + "</think>", 'gi'), '').trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fence) t = fence[1].trim();
  try {
    return JSON.parse(t);
  } catch {
    // fall through to brace scan
  }
  const start = t.indexOf('{');
  if (start === -1) return undefined;
  let depth = 0;
  let inStr = false;
  let esc = false;
  for (let i = start; i < t.length; i++) {
    const c = t[i];
    if (esc) {
      esc = false;
      continue;
    }
    if (c === '\\') {
      esc = true;
      continue;
    }
    if (c === '"') {
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (c === '{') depth++;
    else if (c === '}') {
      depth--;
      if (depth === 0) {
        try {
          return JSON.parse(t.slice(start, i + 1));
        } catch {
          return undefined;
        }
      }
    }
  }
  return undefined;
}
