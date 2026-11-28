# game-engine Specification

## Purpose
Authoritative game state for the week-long Barney sabotage campaign: turn structure, phases, cast conditions, scoring, and end-game transitions. The server owns all state; the LLM only narrates and proposes.

## Requirements

### Requirement: Week skeleton
The game SHALL structure play as Monday–Friday with exactly 3 turns per day in a fixed order: random event, field trip, closing scene.

#### Scenario: First turn of a new game
- **WHEN** the first scene is requested
- **THEN** it is Monday, turn 1 of 3, kind "random event"

#### Scenario: Turn order within a day
- **WHEN** turns 1 and 2 of a day have resolved
- **THEN** the next turn is the closing scene, and after it the day advances

### Requirement: Phase progression
The system SHALL progress phases in the order week → bonus (mall finale) → rogue (only if the finale fails) → over, and SHALL mark the game over once Barney is destroyed or all final chances are spent.

#### Scenario: Week completes
- **WHEN** the Friday closing scene is resolved
- **THEN** the phase becomes bonus and the next scene is the mall finale

#### Scenario: Finale fails all attempts
- **WHEN** the third mall attempt ends without Barney destroyed
- **THEN** the phase becomes rogue and the player gets one final free-text chance

### Requirement: Barney indestructible during the week
During the week phase the server SHALL downgrade any Barney status of dead to injured, so Barney can never die before the mall finale.

#### Scenario: Week scheme would kill Barney
- **WHEN** a resolved outcome sets Barney to dead during the week phase
- **THEN** the stored status becomes injured and play continues

### Requirement: Mall finale attempts
The bonus phase SHALL allow exactly 3 attempts at the mall, tracked by a per-game attempt counter.

#### Scenario: Attempt counter increments
- **WHEN** a mall attempt resolves without destroying Barney and attempts remain
- **THEN** the attempt counter increments and the next scene is another mall attempt

### Requirement: Rogue Mode fallback
Rogue Mode SHALL present a text-dungeon scene and accept a free-text command as the final chance to destroy Barney, adjudicated with dungeon-master logic.

#### Scenario: Rogue command succeeds
- **WHEN** a Rogue Mode command plausibly destroys a cartoon dinosaur
- **THEN** Barney is set to dead and the game ends in victory

### Requirement: Cast conditions
The cast SHALL contain Barney, Baby Bop, and four kid co-stars drawn at random per game, each holding one of the statuses: sober, tipsy, drunk, high, injured, dead. The stated win condition SHALL be the entire cast unfit to perform (drunk, high, injured, or dead) before the finale.

#### Scenario: Fresh game cast
- **WHEN** a new game is created
- **THEN** the cast holds Barney, Baby Bop, and four distinct kid names, all sober

### Requirement: Scoring
The server SHALL apply the LLM-proposed score delta to a single running score clamped at zero or above, and SHALL track FCC fines (deducted from the score) separately as a cumulative total.

#### Scenario: Negative delta larger than score
- **WHEN** an outcome applies a delta that would take the score below zero
- **THEN** the score is clamped to zero

### Requirement: Turn history
The server SHALL append a record for every resolved turn containing day, turn number, turn kind, scene title, the action taken (capped at 200 chars), the outcome (capped at 600 chars), and the verdict. History SHALL be unbounded in the game state and the LLM prompt SHALL receive only the most recent 12 records, each summarized to its first 3 sentences.

#### Scenario: Prompt memory window
- **WHEN** more than 12 turns have resolved and a new prompt is built
- **THEN** the prompt contains only the 12 most recent records

### Requirement: Ending narration
When the game reaches the over phase, the server SHALL generate exactly one ending narration via the LLM and store it for the game-over screen.

#### Scenario: Game over
- **WHEN** a resolution advances the phase to over and no ending exists
- **THEN** an ending is generated before the resolution response completes
