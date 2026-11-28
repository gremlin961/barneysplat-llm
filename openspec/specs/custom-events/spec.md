# custom-events Specification

## Purpose
The modern answer to the original game's 1994 scripting language: players write their own event ideas that the LLM may weave into future games.

## Requirements

### Requirement: Event authoring
The Event Writer screen SHALL let the player create a custom event with a title, a setting description, suggested options, and a turn type (random, field trip, closing, or any), and SHALL list existing events with delete controls.

#### Scenario: Author and delete
- **WHEN** the player creates an event and then deletes it
- **THEN** the event list reflects both changes

### Requirement: Event validation
The server SHALL require a non-empty title and setting, and SHALL cap stored text lengths to keep prompts bounded.

#### Scenario: Missing setting
- **WHEN** an event is submitted without a setting
- **THEN** the server rejects it with a validation error

### Requirement: Weaving into scenes
When generating a week scene, the server SHALL pick up to 2 custom events matching the current turn type (or "any"), shuffle them, and instruct the LLM to weave at most one in if it fits naturally — never forcing it.

#### Scenario: Matching custom event
- **WHEN** a field-trip scene is generated and a custom event targets field trips
- **THEN** the scene prompt includes that event as optional material

#### Scenario: No matching events
- **WHEN** no custom events match the current turn type
- **THEN** the scene prompt contains no custom event section

### Requirement: Isolation from game state
Custom events SHALL be purely prompt material: they SHALL NOT alter game state, scoring, or the turn skeleton.

#### Scenario: Event never mutates state
- **WHEN** a scene is generated that wove in a custom event
- **THEN** the game state changes only through the normal resolution path
