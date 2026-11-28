import { useEffect, useState } from 'react';
import { BANNER } from '../ansi.js';
import { sound } from '../sound.js';

interface Props {
  onStart: (name: string) => void;
  onScores: () => void;
  onWriter: () => void;
}

export default function TitleScreen({ onStart, onScores, onWriter }: Props) {
  const [soundOn, setSoundOn] = useState(sound.enabled);
  const [name, setName] = useState('');

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === '1' || e.key === 'Enter') onStart(name);
      else if (e.key === '2') onScores();
      else if (e.key === '3') onWriter();
      else if (e.key.toLowerCase() === 's') setSoundOn(sound.toggle());
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onStart, onScores, onWriter, name]);

  const pick = (fn: () => void) => () => {
    sound.select();
    fn();
  };

  return (
    <div className="title-screen">
      <pre className="banner">{BANNER}</pre>
      <div className="tagline">AN LLM-POWERED DOOR GAME MADE FOR MY BEST FRIEND - HAPPY BIRTHDAY, MATT!</div>
      <div className="name-entry">
        <span className="dim">ENTER YOUR NAME:</span>{' '}
        <input
          className="name-input"
          value={name}
          maxLength={20}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              sound.select();
              onStart(name);
            }
          }}
          placeholder="OPTIONAL"
          autoComplete="off"
          spellCheck={false}
        />
      </div>
      <div className="title-menu">
        <div className="menu-item" onClick={pick(() => onStart(name))}>
          <span className="menu-key">[1]</span> NEW GAME
        </div>
        <div className="menu-item" onClick={pick(onScores)}>
          <span className="menu-key">[2]</span> HIGH SCORES
        </div>
        <div className="menu-item" onClick={pick(onWriter)}>
          <span className="menu-key">[3]</span> EVENT WRITER
        </div>
        <div
          className="menu-item"
          onClick={() => {
            setSoundOn(sound.toggle());
            sound.select();
          }}
        >
          <span className="menu-key">[S]</span> SOUND: {soundOn ? 'ON' : 'OFF'}
        </div>
      </div>
      <div className="title-footer dim">
        A faithful remake of the 1993 BBS door game · press 1-3 or click · name is optional
      </div>
    </div>
  );
}
