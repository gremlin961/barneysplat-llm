# llm-storytelling Specification

## Purpose
All LLM interaction: strict-JSON contracts for scenes, resolutions, and endings; refusal detection; response sanitization; and request configuration for the user's OpenAI-compatible endpoint.

## Requirements

### Requirement: Strict JSON outputs
Every LLM call SHALL request a single JSON object matching a documented shape (scene: title, narration, options with label+hint; resolution: outcome, verdict, score_delta, status_changes; ending: ending) and SHALL parse only complete JSON extracted from the reply, tolerating markdown fences and stray reasoning content.

#### Scenario: Fenced JSON reply
- **WHEN** the model wraps its JSON in markdown fences or emits reasoning before it
- **THEN** the server extracts and parses the JSON object successfully

### Requirement: Response sanitization
The server SHALL sanitize every LLM response before it touches game state: titles capped at 120 chars, option labels and hints at 140 chars, outcome text at 600 chars, status-change notes at 200 chars, verdicts restricted to success/partial/fail/backfire, and status values restricted to the known status set. Missing or invalid fields SHALL fall back to safe defaults rather than errors.

#### Scenario: Oversized model output
- **WHEN** the model returns a narration or option label exceeding its cap
- **THEN** the stored value is truncated to the cap

#### Scenario: Invalid verdict
- **WHEN** the model returns a verdict outside the allowed set
- **THEN** the verdict falls back to a safe default

### Requirement: Refusal handling
The server SHALL detect LLM refusals (prose replies matching refusal patterns, or failed JSON extraction) and surface them as a "CENSORED BY THE NETWORK" game event that deducts 25 points as an FCC fine and lets the player try a different scheme.

#### Scenario: Model refuses a scene
- **WHEN** the model returns prose instead of scene JSON and the prose matches refusal patterns
- **THEN** the API responds with a censored result, the player's score drops by 25, and the fines total increases by 25

### Requirement: Reasoning effort
All LLM calls SHALL request reasoning_effort "low" to keep latency acceptable on the hosted model.

#### Scenario: Every request carries the effort hint
- **WHEN** any chat or streaming chat request is built
- **THEN** it includes reasoning_effort "low"

### Requirement: Conversation memory
LLM prompts SHALL carry the game-master persona, a state block (current day/turn/phase, score, full cast with statuses, and the last 12 history records summarized), and the player's chosen action. The server SHALL NOT send the full transcript.

#### Scenario: Prompt contents
- **WHEN** a scene or resolution prompt is built
- **THEN** it contains the persona, the state block, and no full transcript

### Requirement: Endpoint configuration
The LLM base URL, API key, and model SHALL come from environment variables (LLM_BASE_URL, LLM_API_KEY, LLM_MODEL) loaded from the process environment or a .env file. The API key SHALL never be sent to the browser or written to any tracked file.

#### Scenario: Missing API key
- **WHEN** the server starts without LLM_API_KEY set
- **THEN** it warns at startup and LLM calls fail rather than leaking secrets
