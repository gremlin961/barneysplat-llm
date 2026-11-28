import type { ScoreEntry } from '../types.js';

interface Props {
  scores: ScoreEntry[];
  highlight?: string; // "initials:score:date" key of the entry to highlight
  onBack: () => void;
}

function dateShort(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}/${String(d.getFullYear()).slice(2)}`;
}

export default function ScoreTable({ scores, highlight, onBack }: Props) {
  return (
    <div className="screen">
      <div className="screen-title glow">▓▒░ HIGH SCORES ░▒▓</div>
      {scores.length === 0 ? (
        <div className="dim empty-note">No scores yet. The board is wide open — go earn your initials.</div>
      ) : (
        <table className="score-table">
          <thead>
            <tr>
              <th>RANK</th>
              <th>INITIALS</th>
              <th>SCORE</th>
              <th>DATE</th>
              <th>DEEDS</th>
            </tr>
          </thead>
          <tbody>
            {scores.map((s, i) => {
              const key = `${s.initials}:${s.score}:${s.date}`;
              return (
                <tr key={key} className={key === highlight ? 'highlight-row' : ''}>
                  <td className="dim">{String(i + 1).padStart(2, '0')}</td>
                  <td className="score-initials">{s.initials}</td>
                  <td className="score-num">{String(s.score).padStart(6, '0')}</td>
                  <td className="dim">{dateShort(s.date)}</td>
                  <td className="score-summary">{s.summary}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      <div className="menu-item back-link" onClick={onBack}>
        <span className="menu-key">[ESC]</span> BACK TO TITLE
      </div>
    </div>
  );
}
