# high-scores Specification

## Purpose
Persistent arcade-style high score table with 3-letter initials, stored server-side.

## Requirements

### Requirement: Score submission
The game-over screen SHALL let the player submit a score with 1–3 alphanumeric initials (uppercased, non-alphanumerics stripped) and an auto-generated summary noting whether Barney was splatted and the FCC fine total.

#### Scenario: Initials cleaned
- **WHEN** the player enters "m@tt!" as initials
- **THEN** the submitted initials are "MTT"

### Requirement: Persistence
Scores SHALL persist to data/scores.json across server restarts. The data directory SHALL be created on demand.

#### Scenario: Restart keeps scores
- **WHEN** the server restarts after scores were submitted
- **THEN** the score table still contains them

### Requirement: Score table
The scores API SHALL return entries sorted by score (highest first), and the game-over screen SHALL display the table and highlight the just-submitted entry.

#### Scenario: Sorted table
- **WHEN** scores exist with different values
- **THEN** the API returns them highest score first

### Requirement: Custom event persistence
Player-authored custom events SHALL persist to data/events.json across server restarts.

#### Scenario: Restart keeps events
- **WHEN** the server restarts after custom events were authored
- **THEN** the event writer still lists them
