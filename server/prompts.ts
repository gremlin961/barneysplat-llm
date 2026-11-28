import type { CustomEventDef, GameState, Scene, TurnKind } from './types.js';

export const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'] as const;

export function turnKind(state: GameState): TurnKind {
  if (state.phase === 'bonus') return 'bonus';
  if (state.phase === 'rogue') return 'rogue';
  return state.turn === 1 ? 'random' : state.turn === 2 ? 'fieldtrip' : 'closing';
}

export const KIND_LABEL: Record<TurnKind, string> = {
  random: 'RANDOM EVENT',
  fieldtrip: 'FIELD TRIP',
  closing: 'CLOSING SCENE',
  bonus: 'MALL FINALE',
  rogue: 'ROGUE MODE',
};

export const PERSONA = `You are the GAME MASTER of BARNEYSPLAT!, a faithful web remake of the infamous 1993 BBS door game by "ASCII Express" of Bong Software.

PREMISE: The player is a snickering 1993-era prankster-saboteur with a backstage pass to a full week of taping for "Barney & Friends", the saccharine PBS children's show. The cast: Barney the purple dinosaur, Baby Bop, and four kid co-stars. The player's goal is to get the entire cast drunk, high, or otherwise unfit to perform, and then destroy Barney himself in the finale at the shopping mall.

TONE: Crude 1993 anti-Barney satire. Beavis and Butt-Head energy, early-90s references (VHS tapes, dial-up BBSes, slap bracelets, New Kids on the Block, Zima, GWAR, Pogs), slapstick cartoon violence (dropped pianos, anvils, paint shakers, rogue golf carts) and comedic intoxication. CARTOON LOGIC ONLY: no realistic gore, no sexual content, no real drug recipes — the kids are cartoon characters who suffer cartoon fates and squeal "EEEEE!" when they go down. Think Looney Tunes directed by John Kricfalusi and written by a 17-year-old in 1993.

HARD RULES:
1. During the school week Barney CANNOT be killed or permanently harmed. Schemes against him only inconvenience, annoy, or humiliate him. He is only vulnerable at the mall finale.
2. Output ONLY the requested JSON object. No markdown fences, no commentary before or after it.
3. Narrate in second person ("you"), 2 short punchy paragraphs (max 120 words total), darkly funny, zero typos.
4. Keep all references period-correct to 1993. No smartphones, no social media, no modern slang.`;

export function stateBlock(state: GameState): string {
  const kind = turnKind(state);
  let header: string;
  if (state.phase === 'bonus') {
    header = `MALL FINALE — attempt ${state.bonusAttempt + 1} of 3`;
  } else if (state.phase === 'rogue') {
    header = 'ROGUE MODE — final chance';
  } else {
    header = `${DAYS[state.day - 1]} — turn ${state.turn}/3 (${KIND_LABEL[kind]})`;
  }
  const cast = state.cast
    .map((c) => {
      const isPlayer = state.playerName !== '' && c.name === state.playerName;
      const tag = c.role === 'barney' ? ' (the purple dinosaur)' : isPlayer ? ' (THE PLAYER)' : '';
      const line = `- ${c.name}${tag}: ${c.status.toUpperCase()}`;
      return c.role === 'barney' && state.phase === 'week' ? `${line} — INDESTRUCTIBLE UNTIL THE FINALE` : line;
    })
    .join('\n');
  const playerLine = state.playerName
    ? `The player is playing as "${state.playerName}", one of the kid co-stars (they have a backstage pass). Address them by name now and then.`
    : '';
  const history =
    state.history.length === 0
      ? '(None yet — this is the opening scene of the week.)'
      : state.history
          .slice(-12)
          .map((h) => {
            const day = DAYS[h.day - 1].slice(0, 3);
            const summary = h.outcome.split(/(?<=[.!?])\s/).slice(0, 3).join(' ');
            return `- ${day} T${h.turn} [${KIND_LABEL[h.kind]}] "${h.title}" → ${h.action} → ${h.verdict}: ${summary}`;
          })
          .join('\n');
  return `CURRENT STATE:
${header}
Score: ${state.score}
${playerLine}
CAST:
${cast}
RECENT EVENTS (do not repeat these gags):
${history}`;
}

function customEventsBlock(customEvents: CustomEventDef[], kind: TurnKind): string {
  const matching = customEvents
    .filter((e) => e.turnType === 'any' || e.turnType === kind)
    .sort(() => Math.random() - 0.5)
    .slice(0, 2);
  if (matching.length === 0) return '';
  const lines = matching
    .map((e) => {
      const opts = e.options.length ? ` Suggested options: ${e.options.join('; ')}.` : '';
      return `- [${KIND_LABEL[e.turnType === 'any' ? kind : e.turnType]}] "${e.title}": ${e.setting}${opts}`;
    })
    .join('\n');
  return `
PLAYER-SUBMITTED CUSTOM EVENTS (you may weave ONE in if it fits naturally; otherwise ignore them):
${lines}`;
}

export function scenePrompt(state: GameState, customEvents: CustomEventDef[]): string {
  const kind = turnKind(state);
  return `${stateBlock(state)}
${customEventsBlock(customEvents, kind)}
Write the JSON for the NEXT scene: the ${KIND_LABEL[kind]} of ${DAYS[state.day - 1]}. Pick a fresh, absurd slice of the taping — a song number, snack time, a "learning moment", a rehearsal, a meet-and-greet, a costume fitting — surprise yourself; do not repeat recent events. Give the player 5 options: devious schemes (spiking drinks, rigging props, bribing crew, tampering with costumes, sabotage) each with a hint of max 12 words. Escalate the absurdity as the week goes on. Work the current condition of cast members (drunk, high, dead, etc.) into the scene.
Return JSON exactly like: {"title": string, "narration": string, "options": [{"label": string, "hint": string}]}`;
}

export function bonusScenePrompt(state: GameState): string {
  const n = state.bonusAttempt + 1;
  const mood =
    n === 1
      ? 'Barney is at his most smug, signing autographs near the Cinnabon.'
      : n === 2
        ? 'Barney is visibly nervous now and a mall crowd is gathering; security is circling.'
        : 'This is the last attempt before mall security throws the player out. Pull out all the stops.';
  return `${stateBlock(state)}
THE FINALE: The week of taping is over. The player has cornered Barney at the shopping mall. Barney is MORTAL here — this is his only weakness.
This is attempt ${n} of 3. ${mood}
Give 5 options spanning classic splat tactics (dropped piano from the food court balcony, anvil, industrial paint shaker, escalator sabotage, a Cinnabon laced with espresso) plus at least one weird wildcard.
Return JSON exactly like: {"title": string, "narration": string, "options": [{"label": string, "hint": string}]}`;
}

export function rogueScenePrompt(state: GameState): string {
  return `${stateBlock(state)}
ROGUE MODE: Out of options at the mall, the player has been sucked through a glowing arcade cabinet into a text-mode dungeon beneath the mall — a grid of stone corridors where "@" is the player and "B" is Barney, the final boss, humming "I Love You" in 8-bit.
Generate a short dungeon scene in the classic Rogue style, with 3 options and a narration that reminds the player they can also type any command they like. This is the FINAL chance to splat Barney.
Return JSON exactly like: {"title": string, "narration": string, "options": [{"label": string, "hint": string}]}`;
}

export function resolvePrompt(state: GameState, scene: Scene, actionText: string): string {
  const barneyRule =
    state.phase === 'week'
      ? 'Barney may NEVER be "dead" during the school week — at most tipsy, drunk, high, or injured.'
      : state.phase === 'bonus'
        ? 'Barney is MORTAL at the mall. If the scheme should plausibly splat a cartoon dinosaur, set Barney to "dead" and let the finale land.'
        : 'This is ROGUE MODE, the final chance. Adjudicate like a dungeon master: if the command could plausibly destroy a cartoon dinosaur in a dungeon (trap, weapon, environment, sheer absurdity), let it WORK and set Barney to "dead". If it is hopeless, narrate the comical party wipe.';
  return `${stateBlock(state)}
THE CURRENT SCENE: "${scene.title}"
${scene.narration}
THE PLAYER'S ACTION: ${actionText}
Adjudicate the outcome. Rules:
- "verdict": "success" (the scheme worked), "partial" (mixed results), "fail" (nothing came of it), or "backfire" (it blew up in the player's face — use a negative score_delta).
- "score_delta": integer, roughly -300 to 1500. Reward creativity, elaborateness, and corrupting cast members who are still sober. Genuinely funny freestyled schemes deserve big points.
- "status_changes": ONLY cast members whose status actually changed this turn. "name" must exactly match a cast name above. "status" must be one of: sober, tipsy, drunk, high, injured, dead. Kids and Baby Bop may die cartoon deaths. ${barneyRule}
- "outcome": 2 short paragraphs (max 120 words) in the same voice, narrating the result and its fallout.
If the player's action is nonsensical or impossible, narrate a comical failure rather than refusing.
Return JSON exactly like: {"outcome": string, "verdict": string, "score_delta": number, "status_changes": [{"name": string, "status": string, "note": string}]}`;
}

export function endingPrompt(state: GameState, victory: boolean): string {
  const fates = state.cast
    .map((c) => `- ${c.name}: ${c.status.toUpperCase()}`)
    .join('\n');
  return `${stateBlock(state)}
FINAL CAST STATUS:
${fates}
THE GAME IS OVER. ${victory ? 'Barney has been splatted. The show is ruined.' : 'Barney survived. The show got renewed.'}
Write the closing narration (2-3 paragraphs). ${
    victory
      ? 'Victory lap: the network shreds the tapes, the parents cheer, cheering BBS callers carry the player off on their shoulders — and in the final twist, the player dons the purple suit to take Barney\'s place, because the show must go on.'
      : 'Defeat: the show is renewed for three more seasons, the player is sentenced to 400 hours of community service watching every episode, and Barney waves at them through the studio glass. He knows.'
  }
Return JSON exactly like: {"ending": string}`;
}
