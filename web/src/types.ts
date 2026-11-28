export type Status = 'sober' | 'tipsy' | 'drunk' | 'high' | 'injured' | 'dead';
export type Role = 'barney' | 'babybop' | 'kid';
export type Phase = 'week' | 'bonus' | 'rogue' | 'over';
export type TurnKind = 'random' | 'fieldtrip' | 'closing' | 'bonus' | 'rogue';
export type Verdict = 'success' | 'partial' | 'fail' | 'backfire';
export type TurnType = 'random' | 'fieldtrip' | 'closing' | 'any';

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

export interface TurnRecord {
  day: number;
  turn: number;
  kind: TurnKind;
  title: string;
  action: string;
  outcome: string;
  verdict: Verdict;
}

export interface GameState {
  id: string;
  playerName: string;
  day: number;
  turn: number;
  phase: Phase;
  cast: CastMember[];
  score: number;
  history: TurnRecord[];
  scene: Scene | null;
  bonusAttempt: number;
  fines: number;
  ending: string | null;
}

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

export interface SceneResponse {
  state: GameState;
  scene?: Scene;
  censored?: boolean;
  error?: string;
}

export interface ResolveResponse {
  state: GameState;
  outcome?: Outcome;
  censored?: boolean;
  fine?: number;
  error?: string;
}
