export type Status = 'sober' | 'tipsy' | 'drunk' | 'high' | 'injured' | 'dead';

export type Role = 'barney' | 'babybop' | 'kid';

export interface CastMember {
  name: string;
  role: Role;
  status: Status;
}

export interface SceneOption {
  label: string;
  hint: string;
}

export interface Scene {
  title: string;
  narration: string;
  options: SceneOption[];
}

export type Verdict = 'success' | 'partial' | 'fail' | 'backfire';

export interface StatusChange {
  name: string;
  status: Status;
  note?: string;
}

export interface Outcome {
  outcome: string;
  verdict: Verdict;
  score_delta: number;
  status_changes: StatusChange[];
}

export type TurnKind = 'random' | 'fieldtrip' | 'closing' | 'bonus' | 'rogue';

export interface TurnRecord {
  day: number;
  turn: number;
  kind: TurnKind;
  title: string;
  action: string;
  outcome: string;
  verdict: Verdict;
}

export type Phase = 'week' | 'bonus' | 'rogue' | 'over';

export interface GameState {
  id: string;
  playerName: string; // the player's name ('' if not provided); also a kid in the cast
  day: number; // 1..5 = Monday..Friday
  turn: number; // 1..3 within the day
  phase: Phase;
  cast: CastMember[];
  score: number;
  history: TurnRecord[];
  scene: Scene | null;
  bonusAttempt: number; // attempts made at the mall (0..3)
  fines: number; // total FCC fines from censored segments
  ending: string | null;
}

export type TurnType = 'random' | 'fieldtrip' | 'closing' | 'any';

export interface CustomEventDef {
  id: string;
  title: string;
  setting: string;
  options: string[];
  turnType: TurnType;
  created: string;
}

export interface ScoreEntry {
  initials: string;
  score: number;
  date: string;
  summary: string;
}

export type Action = { type: 'option'; index: number } | { type: 'custom'; text: string };
