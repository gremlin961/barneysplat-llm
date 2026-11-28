export const DAYS = ['MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY'] as const;

export const BANNER = String.raw`██████╗   █████╗  ██████╗  ███╗   ██╗ ███████╗ ██╗   ██╗ ███████╗ ██████╗  ██╗       █████╗  ████████╗ ██╗
██╔══██╗ ██╔══██╗ ██╔══██╗ ████╗  ██║ ██╔════╝ ╚██╗ ██╔╝ ██╔════╝ ██╔══██╗ ██║      ██╔══██╗ ╚══██╔══╝ ██║
██████╔╝ ███████║ ██████╔╝ ██╔██╗ ██║ █████╗    ╚████╔╝  ███████╗ ██████╔╝ ██║      ███████║    ██║    ██║
██╔══██╗ ██╔══██║ ██╔══██╗ ██║╚██╗██║ ██╔══╝     ╚██╔╝   ╚════██║ ██╔═══╝  ██║      ██╔══██║    ██║    ╚═╝
██████╔╝ ██║  ██║ ██║  ██║ ██║ ╚████║ ███████╗    ██║    ███████║ ██║      ███████╗ ██║  ██║    ██║    ██╗
╚═════╝  ╚═╝  ╚═╝ ╚═╝  ╚═╝ ╚═╝  ╚═══╝ ╚══════╝    ╚═╝    ╚══════╝ ╚═╝      ╚══════╝ ╚═╝  ╚═╝    ╚═╝    ╚═╝`.trim();

export const INTRO_TEXT = `You have been invited to attend a taping of "Barney & Friends".
Also in attendance: Barney, Baby Bop, and four children.

The object of the game is simple: by Friday, get the entire cast
too drunk, too high, or too dead to perform. Then corner Barney
at the shopping mall and finish the job.

Three turns a day. Five days. One purple dinosaur.
Good luck, you sick little monkey.`;

/** Intro text personalized with the player's name (falls back to the generic intro). */
export function introText(playerName?: string): string {
  const who = playerName?.trim();
  if (!who) return INTRO_TEXT;
  return `You have been invited to attend a taping of "Barney & Friends".
Also in attendance: Barney, Baby Bop, and four children — one of them is you.
Your backstage pass reads: ${who.toUpperCase()}.

The object of the game is simple: by Friday, get the entire cast
too drunk, too high, or too dead to perform. Then corner Barney
at the shopping mall and finish the job.

Three turns a day. Five days. One purple dinosaur.
Good luck, ${who}, you sick little monkey.`;
}

export const LOADING_MESSAGES = [
  'Dialing Dataline Rave BBS...',
  'Negotiating 14.4k handshake...',
  'Downloading scene from /BBS/DOORS/GAMES...',
  'Consulting the Jolly Roger Cookbook...',
  'Waking the game master...',
  'Decompressing ANSI...',
  'Buffering Z-modem packet...',
  'Reticulating purple dinosaurs...',
  'Bribing the craft-services lady...',
  'Rewinding the VHS master tape...',
];

export const OPTIONS_MESSAGES = [
  'The game master is scribbling out your options...',
  'Consulting the Jolly Roger Cookbook...',
  'Sharpening the anvil...',
  'Counting the blame tokens...',
  'Distilling schemes to their purest form...',
  'Checking the 1993 TV Guide for loopholes...',
  'Filing the liability waivers...',
  'Polling the other players on the party line...',
];
