import { useEffect, useRef, useState } from 'react';
import type { GameState, Status } from '../types.js';
import { DAYS } from '../ansi.js';

const CHIP: Record<Status, { label: string; cls: string }> = {
  sober: { label: 'SOBER', cls: 'chip-sober' },
  tipsy: { label: 'TIPSY', cls: 'chip-tipsy' },
  drunk: { label: 'DRUNK', cls: 'chip-drunk' },
  high: { label: 'HIGH', cls: 'chip-high' },
  injured: { label: 'HURT', cls: 'chip-injured' },
  dead: { label: 'DEAD', cls: 'chip-dead' },
};

const KIND_LABEL: Record<string, string> = {
  random: 'RANDOM EVENT',
  fieldtrip: 'FIELD TRIP',
  closing: 'CLOSING SCENE',
  bonus: 'MALL FINALE',
  rogue: 'ROGUE MODE',
};

function phaseHeader(state: GameState): string {
  if (state.phase === 'bonus') return `MALL FINALE — ATTEMPT ${state.bonusAttempt + 1}/3`;
  if (state.phase === 'rogue') return 'ROGUE MODE — FINAL CHANCE';
  if (state.phase === 'over') return 'GAME OVER';
  return `${DAYS[state.day - 1]} — TURN ${state.turn}/3 · ${KIND_LABEL[
    state.turn === 1 ? 'random' : state.turn === 2 ? 'fieldtrip' : 'closing'
  ]}`;
}

/** Animated count-up for the score. */
function useAnimatedScore(score: number): number {
  const [shown, setShown] = useState(score);
  const fromRef = useRef(score);
  useEffect(() => {
    const from = fromRef.current;
    const to = score;
    if (from === to) return;
    const start = performance.now();
    const dur = 600;
    let raf = 0;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / dur);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(from + (to - from) * eased));
      if (t < 1) raf = requestAnimationFrame(step);
      else fromRef.current = to;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [score]);
  return shown;
}

export default function StatusPanel({ state }: { state: GameState }) {
  const score = useAnimatedScore(state.score);
  return (
    <aside className="status">
      <div className="panel-title">┌─ STATUS ─┐</div>
      <div className="status-day glow">{phaseHeader(state)}</div>
      <div className="status-score">
        <span className="dim">SCORE </span>
        <span className="score-num">{String(score).padStart(6, '0')}</span>
      </div>
      {state.fines > 0 && (
        <div className="status-fines">FCC FINES: ${state.fines}</div>
      )}
      <div className="panel-title">┌─ CAST ─┐</div>
      <div className="cast-list">
        {state.cast.map((c) => {
          const chip = CHIP[c.status];
          const isPlayer = state.playerName !== '' && c.name === state.playerName;
          return (
            <div key={`${c.name}-${c.status}`} className={`cast-row ${chip.cls} ${isPlayer ? 'cast-row-player' : ''}`}>
              <span className="cast-name">
                {c.role === 'barney' ? '★ ' : isPlayer ? '▶ ' : ''}
                {c.name}
                {isPlayer && <span className="dim"> (YOU)</span>}
              </span>
              <span className="chip">{chip.label}</span>
            </div>
          );
        })}
      </div>
      {state.phase === 'week' && (
        <div className="status-hint dim">
          ▸ Barney is indestructible until the mall finale.
        </div>
      )}
      {state.phase === 'bonus' && (
        <div className="status-hint status-hint-hot">
          ▸ Barney is MORTAL. Splat him.
        </div>
      )}
      {state.phase === 'rogue' && (
        <div className="status-hint status-hint-hot">
          ▸ Last chance. Type your command.
        </div>
      )}
    </aside>
  );
}
