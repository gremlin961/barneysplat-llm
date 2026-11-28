# player-identity Specification

## Purpose
Optional player personalization: the player supplies a name on the title screen, joins the cast as one of the kid co-stars, and is addressed by name in narration.

## Requirements

### Requirement: Optional name entry
The title screen SHALL offer an optional name input (max 20 chars). Starting a game without a name SHALL produce the classic anonymous game.

#### Scenario: Blank name
- **WHEN** the player starts a game with an empty name field
- **THEN** the game state has an empty player name and the classic intro is shown

### Requirement: Name sanitization
The server SHALL sanitize player-supplied names: strip characters outside letters, digits, spaces, apostrophes, periods, and hyphens; collapse whitespace; cap at 20 chars. Empty results SHALL be treated as no name.

#### Scenario: Messy input
- **WHEN** a player submits the name "  <Matt>  "
- **THEN** the stored player name is "Matt"

### Requirement: Pool deduplication
When a player name is provided, the server SHALL exclude any kid-pool name matching the player's name case-insensitively (letters only) from the random draw, and SHALL draw 3 pool kids so the player fills the 4th kid slot. The cast SHALL never contain two members with the same name.

#### Scenario: Player named Matt
- **WHEN** a new game is created with player name "Matt"
- **THEN** the cast contains exactly one Matt (the player) and no pool-drawn Matt

#### Scenario: Case-insensitive match
- **WHEN** a new game is created with player name "richard"
- **THEN** the pool draw excludes "Richard"

### Requirement: Cast and prompt integration
The player SHALL appear in the cast list as a kid co-star and the LLM prompts SHALL identify them as the player and instruct the model to address them by name.

#### Scenario: Prompt identifies the player
- **WHEN** a prompt is built for a game with a player name
- **THEN** the state block marks the player's cast entry as THE PLAYER

### Requirement: Personalized intro
With a name provided, the intro text SHALL address the player, note they are one of the four children, and show their name on a backstage pass; without a name, the classic intro SHALL be used.

#### Scenario: Named intro
- **WHEN** a game starts with player name "Matt"
- **THEN** the intro shows the backstage pass with MATT and the "one of them is you" line

### Requirement: Player highlighting
The status panel SHALL mark the player's cast row distinctly (marker and "(YOU)" label).

#### Scenario: Cast panel marker
- **WHEN** the status panel renders a game with a player name
- **THEN** the player's row shows the player marker and "(YOU)"
