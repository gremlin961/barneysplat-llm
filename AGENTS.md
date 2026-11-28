# AGENTS.md — BARNEYSPLAT!

LLM-powered remake of the 1993 BBS door game "Barneysplat!". Express + TypeScript server owns all game state; React/Vite CRT-terminal frontend. Specs live in `openspec/` — read `openspec/config.yaml` (project context + constraints) before designing changes.

## Environment

- `node`/`npm` are ONLY on PATH via nvm. Prefix every shell command:
  `export PATH="$HOME/.nvm/versions/node/v24.16.0/bin:$PATH"`
- Run all commands from the repo root: `server/index.ts` and `server/store.ts` resolve `web/dist` and `data/` via `process.cwd()`.
- zsh reserves `GID` — never use it as a shell variable name.

## Commands

- `npm run typecheck` — checks server AND web tsconfigs; run before every commit.
- `npm run build` — frontend only (vite → `web/dist`). There is no server compile step.
- `npm start` — tsx runs `server/index.ts`; serves API + `web/dist` on :3001.
- Frontend changes: `npm run build` only, no restart. Server changes: `lsof -ti :3001 | xargs kill`, then background `npm start` (no watch in `start`).
- `npm run dev` — tsx watch + Vite dev server on :5173 (proxies `/api` → :3001).

## Architecture invariants (do not break)

- The server owns ALL game state; the LLM only narrates via strict-JSON prompts. Every response passes `sanitizeScene`/`sanitizeOutcome` before touching state. Never apply score/status from streamed text — only from the terminal `done` event computed server-side.
- Two LLM calls per turn (scene generation + adjudication), both `reasoning_effort: 'low'` (GLM 5.3 Flash always thinks; this caps it).
- Turn skeleton is code-enforced: Mon–Fri × 3 turns (random event, field trip, closing scene) → mall finale (3 attempts) → Rogue Mode (one free-text command). The LLM never picks the structure.
- Barney is indestructible during the week (server-enforced `dead` → `injured` downgrade); mortal only at the mall.
- Model refusals become the "CENSORED BY THE NETWORK" easter egg: −$25 FCC fine; score clamped at 0.

## Streaming (SSE)

- Endpoints: `POST /api/game/:id/scene/stream`, `POST /api/game/:id/resolve/stream`. Event contracts: `openspec/specs/streaming-api/spec.md`.
- `streamChat` (server/llm.ts) calls `onDelta` with the FULL accumulated content buffer, not the delta; `createStringStreamExtractor` (server/game.ts) decodes string values from that growing buffer.
- LLM SSE deltas carry reasoning in `delta.reasoning` (ignore) and content in `delta.content` (starts with a json code fence — the extractor strips it).
- Build tag-like strings (think-block markers) via `String.fromCharCode` — literal angle-bracket tags in source get eaten by tooling.
- Early refusal detection aborts upstream mid-stream; a salvage path builds scenes/outcomes from streamed strings when the JSON tail breaks.

## Testing (all hit the REAL LLM endpoint — each turn takes ~10–15s)

- `node scripts/smoke.mjs` — headless API test via the non-streaming fallback routes. Writes a test row to `data/scores.json` (reset to `[]` after if you care).
- `node scripts/stream-test.mjs` — validates both SSE contracts end-to-end (~30s).
- `npx tsx scripts/endgame-test.ts` / `scripts/rogue-test.ts` — mall finale / Rogue Mode paths (minutes, many LLM calls).
- `node scripts/thinking-test.mjs` — needs `.env`; benchmarks reasoning-effort params against the live endpoint.
- `scripts/visual-test*.mjs`, `scroll-debug.mjs` — drive headless Chrome over CDP (ports 9223–9225; requires Google Chrome), play full turns, screenshot to the opencode temp dir. `scroll-debug.mjs` asserts the narration panel stays pinned to the bottom (ResizeObserver on content — not effect deps).

## Data & secrets

- `data/` (gitignored): `scores.json` + `events.json`, created on demand. Games are in-memory only — lost on restart.
- `.env` (gitignored): `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL`, `PORT`. The API key must never appear in tracked files or reach the browser.

## OpenSpec workflow (SDD)

- `openspec/specs/` is the contract — one spec per capability, strict-validated (`openspec validate --specs --strict`).
- New work: `openspec propose "<change>"` → implement its tasks → `openspec archive <change-id>` (folds spec deltas into `specs/`).

## Deployment

- Publish: `docker build -t gremlin961/barney-splat:<ver> -t gremlin961/barney-splat:latest . && docker push -a gremlin961/barney-splat` — linux/arm64, matching the pi5. Docker's credential helper may need `export PATH="/Applications/Docker.app/Contents/Resources/bin:$PATH"`.
- Runs as a service in the pi5 compose stack; cloudflared reaches it by container name (`barneysplat:3001`); the LLM endpoint is the internal `http://open-webui:8080/api`. Never bake URLs or keys into the image — env only.
