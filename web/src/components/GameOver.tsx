import { useState } from 'react';
import { api } from '../api.js';
import type { GameState, ScoreEntry } from '../types.js';
import { useTypewriter } from '../hooks/useTypewriter.js';
import { sound } from '../sound.js';
import ScoreTable from './ScoreTable.js';

interface Props {
  state: GameState;
  onBack: () => void;
}

export default function GameOver({ state, onBack }: Props) {
  const barney = state.cast.find((c) => c.role === 'barney');
  const victory = barney?.status === 'dead';
  const [scores, setScores] = useState<ScoreEntry[] | null>(null);
  const [initials, setInitials] = useState('');
  const [highlight, setHighlight] = useState<string | undefined>(undefined);
  const [submitted, setSubmitted] = useState(false);
  const tw = useTypewriter(state.ending ?? '', true, 0);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const clean = initials.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3);
    if (!clean) return;
    const summary = victory
      ? `SPLATTED Barney at the mall (fines: $${state.fines})`
      : `Barney survived the week (fines: $${state.fines})`;
    const r = await api.submitScore({ initials: clean, score: state.score, summary });
    const mine = r.scores.find((s) => s.initials === clean && s.score === state.score);
    setHighlight(mine ? `${mine.initials}:${mine.score}:${mine.date}` : undefined);
    setScores(r.scores);
    setSubmitted(true);
    if (victory) sound.fanfare();
    else sound.defeat();
  }

  if (submitted && scores) {
    return <ScoreTable scores={scores} highlight={highlight} onBack={onBack} />;
  }

  return (
    <div className="screen">
      <div className={`screen-title glow ${victory ? 'victory' : 'defeat'}`}>
        {victory ? '▓▒░ SHOW RUINED! ░▒▓' : '▓▒░ BARNEY LIVES ░▒▓'}
      </div>
      <div className="ending-text">
        {tw.shown}
        {!tw.done && <span className="cursor">▌</span>}
      </div>
      <div className="panel-title">┌─ FINAL CAST ─┐</div>
      <div className="cast-list final-cast">
        {state.cast.map((c) => (
          <div key={c.name} className="cast-row">
            <span className="cast-name">{c.name}</span>
            <span className={`chip chip-${c.status}`}>{c.status.toUpperCase()}</span>
          </div>
        ))}
      </div>
      <div className="final-score">
        FINAL SCORE: <span className="score-num">{String(state.score).padStart(6, '0')}</span>
      </div>
      <form className="initials-form" onSubmit={submit}>
        <label>
          <span className="form-label">ENTER YOUR INITIALS</span>
          <input
            value={initials}
            onChange={(e) => setInitials(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 3))}
            maxLength={3}
            autoFocus
            placeholder="AAA"
            className="initials-input"
          />
        </label>
        <button type="submit" className="btn" disabled={initials.length === 0}>
          POST SCORE
        </button>
      </form>
    </div>
  );
}
