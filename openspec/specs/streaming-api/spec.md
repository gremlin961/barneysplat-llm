# streaming-api Specification

## Purpose
Server-sent-events endpoints that stream LLM output to the browser as it is generated, so the CRT terminal fills in live instead of waiting for full responses.

## Requirements

### Requirement: Scene streaming endpoint
POST /api/game/:id/scene/stream SHALL emit SSE events in this order as content arrives: `title` (scene title), `narration` (incremental text chunks), `narration_done` (when the narration string completes), then a terminal event: `done` (authoritative sanitized scene + state), `censored`, or `error`.

#### Scenario: Happy path scene stream
- **WHEN** a scene stream completes normally
- **THEN** the client received title, narration chunks, narration_done, and done — in that order

### Requirement: Resolution streaming endpoint
POST /api/game/:id/resolve/stream SHALL accept an action (option index or custom text) and emit `outcome` chunks as the resolution text is generated, then a terminal event: `done` (authoritative outcome with score/status changes applied + game state), `censored` (with state and fine), or `error`. Score and status changes SHALL only be applied server-side at resolution completion, never from streamed text.

#### Scenario: Happy path resolution stream
- **WHEN** a resolution stream completes normally
- **THEN** the client received outcome chunks followed by done, and the done event carries the updated score and status

### Requirement: Incremental JSON extraction
The server SHALL decode string values (title, narration, outcome) out of the growing JSON buffer as the model generates, handling escaped characters, arbitrary key order, and leading reasoning blocks, so streaming works without waiting for valid JSON.

#### Scenario: Escaped characters mid-string
- **WHEN** the model's JSON contains escaped quotes or newlines inside a streamed string
- **THEN** the extracted chunks decode them correctly

#### Scenario: Reasoning block before JSON
- **WHEN** the model emits a reasoning block before the JSON
- **THEN** the extractor ignores it and streams only the JSON string values

### Requirement: Early refusal detection
While a streamed reply is still prose (no JSON brace after ~60 chars), the server SHALL check it against refusal patterns and abort the upstream request immediately rather than streaming a refusal to the player.

#### Scenario: Refusal mid-stream
- **WHEN** the first 60+ streamed characters are prose matching refusal patterns
- **THEN** the upstream request is aborted and the client receives a censored event

### Requirement: Salvage path
If the JSON tail is malformed but the narration or outcome text streamed completely, the server SHALL build the scene/outcome from the extracted strings with default metadata instead of failing the turn.

#### Scenario: Broken JSON tail
- **WHEN** the model's JSON is truncated after the narration/outcome string completed
- **THEN** the turn resolves using the streamed text with default verdict metadata

### Requirement: Client disconnect handling
If the browser disconnects mid-stream, the server SHALL abort the upstream LLM request and stop writing events.

#### Scenario: Browser closes mid-stream
- **WHEN** the SSE connection closes before the terminal event
- **THEN** the upstream LLM request is aborted

### Requirement: Non-streaming fallbacks
Non-streaming POST /api/game/:id/scene and /api/game/:id/resolve routes SHALL remain available with identical game-state effects for headless testing and clients that do not stream.

#### Scenario: Headless smoke test
- **WHEN** the non-streaming routes are called in sequence
- **THEN** they produce the same state transitions as the streaming routes
