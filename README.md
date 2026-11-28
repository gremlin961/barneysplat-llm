# BARNEYSPLAT!

A faithful web remake of the infamous **1993 BBS door game** by "ASCII Express" of Bong Software — rebuilt with an LLM as the game engine, so every scene is invented fresh and you can always **type your own scheme** instead of picking from the menu.

> The object of the game is simple: by Friday, get the entire cast of *Barney & Friends* — Barney, Baby Bop, and four kids — too drunk, too high, or too dead to perform. Then corner Barney at the shopping mall and finish the job.

## How it works

- **The server owns the state, the LLM owns the storytelling.** The original skeleton is enforced in code: Mon–Fri × 3 turns/day (random event, field trip, closing scene), then the mall finale. The LLM invents every scene, outcome, and score.
- **Two LLM calls per turn** (scene generation + adjudication), both returning strict JSON. Malformed or refused replies become *"CENSORED BY THE NETWORK"* — an FCC fine and a chance to pick a different scheme.
- **Barney is indestructible during the week** (enforced server-side, not just prompted). He is only mortal at the mall — 3 attempts, then one last chance in **Rogue Mode**, a text dungeon where you type any command.
- **Custom events** you write in the Event Writer get woven into future games — the modern answer to the original's 1994 scripting language.
- **High scores** persist in `data/scores.json` with 3-letter arcade initials.

## Setup

```bash
npm install
cp .env.example .env    # fill in your LLM endpoint + key
npm run build           # build the frontend
npm start               # serve everything on http://localhost:3001
```

Or for development (server on :3001, Vite dev server on :5173 with proxy):

```bash
npm run dev
```

### .env

```
LLM_BASE_URL=http://localhost:8080/api          # any OpenAI-compatible base URL
LLM_API_KEY=sk-...                             # your key (kept server-side only)
LLM_MODEL=local-think
PORT=3001
```

Any OpenAI-compatible `/chat/completions` endpoint works.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Server + Vite dev server with hot reload |
| `npm run build` | Build the frontend to `web/dist` |
| `npm start` | Production server (serves API + built frontend) |
| `npm run typecheck` | Typecheck server and web |
| `node scripts/smoke.mjs` | Headless API smoke test (plays a few turns) |
| `npx tsx scripts/endgame-test.ts` | Exercises the mall finale → ending path |

## Docker

```bash
docker build -t barneysplat .
docker run -d --name barneysplat -p 3001:3001 \
  --env-file .env \
  -v barneysplat-data:/app/data \
  barneysplat
```

- Multi-stage build: stage 1 compiles the frontend with full deps, stage 2 runs
  production deps only (`node --import tsx`) as a non-root user.
- Pass `LLM_BASE_URL`, `LLM_API_KEY`, `LLM_MODEL` via `--env-file .env` or `-e` —
  the image contains no secrets.
- Mount a volume at `/app/data` to keep high scores and custom events between
  container replacements.
- Health check hits `/api/scores` every 30s.

## Structure

```
server/          Express API + game engine
  game.ts        Authoritative state machine (cast, week, phases, scoring)
  prompts.ts     Game-master persona + scene/resolution prompt builders
  llm.ts         LLM client: JSON extraction, retries, refusal detection
  store.ts       JSON-file persistence (scores, custom events)
web/             React + Vite frontend (CRT terminal UI)
data/            scores.json + events.json (gitignored)
```

## Development (Spec-Driven)

This project follows spec-driven development with [OpenSpec](https://github.com/Fission-AI/OpenSpec):

- `openspec/specs/` — the current truth: one spec per capability (game engine, LLM storytelling, streaming API, player identity, high scores, custom events, terminal UI, deployment), each with testable requirements and WHEN/THEN scenarios.
- `openspec/changes/` — in-flight work; each change gets a proposal, design, spec deltas, and tasks before implementation, and is archived back into the specs when complete.

Workflow for any new feature or fix:

```bash
openspec propose "describe the change"    # generates the full change proposal
# ... implement the tasks ...
openspec archive <change-id>              # folds the deltas into specs/
```

Validate specs any time with `openspec validate --specs --strict`.

## Notes

- Tone is faithful 1993 dark satire with cartoon logic — no realistic gore, no real drug recipes; the kids squeal "EEEEE!" like the original.
- Turn latency is whatever your LLM endpoint takes (~15–30s here); the UI masks it with retro dial-up messages and a typewriter reveal.
- Rotate your API key if it has ever been shared in plain text.
