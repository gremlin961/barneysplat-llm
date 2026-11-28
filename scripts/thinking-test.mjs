/* Compare thinking-control params for latency on the hosted endpoint. */
import 'dotenv/config';

const BASE = `${(process.env.LLM_BASE_URL ?? '').replace(/\/+$/, '')}/chat/completions`;
const KEY = process.env.LLM_API_KEY ?? '';
const MODEL = process.env.LLM_MODEL ?? 'local-think';

if (!KEY) {
  console.error('LLM_API_KEY is not set — copy .env.example to .env and fill it in first.');
  process.exit(1);
}

const messages = [
  {
    role: 'system',
    content:
      'You are the game master of a satirical 1993 BBS door game. Output ONLY JSON: {"title": string, "narration": string (2 short paragraphs), "options": [5 x {"label": string, "hint": string}]}',
  },
  {
    role: 'user',
    content:
      'Day Monday, Turn 1 RANDOM EVENT. Score 0. Cast: Barney (sober), Baby Bop (sober), kids Matt/Richard/Jeremy/Luci (all sober). Scene: snack time during taping. Generate the scene JSON.',
  },
];

const variants = [
  { name: 'baseline (chat_template_kwargs thinking:false)', extra: { chat_template_kwargs: { thinking: false } } },
  { name: 'reasoning_effort: low', extra: { reasoning_effort: 'low' } },
  { name: 'enable_thinking: false', extra: { enable_thinking: false } },
  { name: 'thinking budget low', extra: { thinking: { type: 'enabled', budget_tokens: 256 } } },
  { name: '/no_think in user msg', extra: {}, suffix: ' /no_think' },
];

for (const v of variants) {
  const msgs = structuredClone(messages);
  if (v.suffix) msgs[1].content += v.suffix;
  const t0 = Date.now();
  try {
    const res = await fetch(BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${KEY}` },
      body: JSON.stringify({ model: MODEL, messages: msgs, max_tokens: 1100, ...v.extra }),
    });
    const ms = Date.now() - t0;
    if (!res.ok) {
      console.log(`${v.name}: HTTP ${res.status} — ${(await res.text()).slice(0, 120)}`);
      continue;
    }
    const j = await res.json();
    const m = j.choices?.[0]?.message ?? {};
    const rt = j.usage?.completion_tokens_details?.reasoning_tokens ?? '?';
    console.log(
      `${v.name}: ${ms}ms | reasoning_tokens=${rt} completion=${j.usage?.completion_tokens} | reasoning_len=${(m.reasoning ?? '').length}`,
    );
  } catch (e) {
    console.log(`${v.name}: FAILED ${e.message}`);
  }
}
