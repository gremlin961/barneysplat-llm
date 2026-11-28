# terminal-ui Specification

## Purpose
The React + Vite frontend: a 1993 CRT terminal aesthetic with live-streamed narration, a command-line interaction model, and retro sound effects.

## Requirements

### Requirement: CRT aesthetic
The UI SHALL present a phosphor-green-on-black terminal look with scanline/vignette/flicker overlays, an ANSI-shadow figlet banner, and monospace typography.

#### Scenario: Title screen
- **WHEN** the app loads
- **THEN** the CRT-styled title screen shows the banner, dedication tagline, name entry, and menu

### Requirement: Streaming transcript
The narration panel SHALL render transcript blocks (intro, scene, outcome). Scene and outcome blocks SHALL grow live as SSE chunks arrive with a blinking cursor, while the intro block uses a typewriter reveal. Any key press or click SHALL skip an in-progress typewriter.

#### Scenario: Live scene growth
- **WHEN** narration chunks arrive over SSE
- **THEN** the scene block text grows with a cursor and no typewriter delay

#### Scenario: Skip typewriter
- **WHEN** a key is pressed during the intro typewriter
- **THEN** the intro text completes instantly

### Requirement: Options menu
When a scene is ready the UI SHALL show a "CHOOSE YOUR SCHEME:" menu with numbered clickable options and hints, plus a command line accepting an option number or free text. While options generate, the UI SHALL show only a loading spinner with rotating BBS-flavored messages — the menu appears only once fully generated.

#### Scenario: Menu appears fully formed
- **WHEN** the scene stream completes
- **THEN** the full options menu renders at once with no partial options shown earlier

### Requirement: Outcome meta after streaming
Verdict (SUCCESS/PARTIAL/FAIL/BACKFIRE), point delta, and cast status changes SHALL render below the outcome text only after the outcome stream completes.

#### Scenario: Meta withheld during streaming
- **WHEN** outcome chunks are still arriving
- **THEN** no verdict or score is displayed yet

### Requirement: Scroll pinning
The narration panel SHALL stay pinned to the bottom whenever transcript content grows — streaming chunks, the options menu appearing, loading boxes, or outcome meta — using a ResizeObserver on the content rather than render-cycle effects.

#### Scenario: Menu appears after generation
- **WHEN** the fully generated options menu is added to the transcript
- **THEN** the panel scrolls so the "...or type your own scheme" line is fully visible

### Requirement: Command line
The command line SHALL accept an option number (1–9) to pick an option, or any free text as a custom scheme. It SHALL be disabled while the game is busy (loading, streaming, or animating).

#### Scenario: Number picks an option
- **WHEN** the player types "2" and hits Enter while the menu is open
- **THEN** option 2 is chosen

### Requirement: Status panel
A side panel SHALL show the current day/turn/phase header, the animated count-up score, FCC fines when present, and the cast list with per-member status chips.

#### Scenario: Score counts up
- **WHEN** the score changes after a resolution
- **THEN** the displayed score animates to the new value rather than jumping

### Requirement: Sound effects
The UI SHALL play retro sounds (modem handshake on game start, ticks while text streams, select/censor cues, splat and fanfare/defeat stingers) via WebAudio, with a sound toggle persisted per session.

#### Scenario: Toggle sound
- **WHEN** the player toggles sound off on the title screen
- **THEN** no further sounds play for the session

### Requirement: Screens
The UI SHALL provide title (with name entry, high scores, event writer, sound toggle), game, high-score table, event writer, and game-over screens, with a floating error box offering RETRY/TITLE on failures.

#### Scenario: Error recovery
- **WHEN** a scene stream fails with an error
- **THEN** an error box appears with RETRY and TITLE actions
