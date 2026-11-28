import { useEffect, useState } from 'react';
import { api } from '../api.js';
import type { CustomEventDef } from '../types.js';
import { sound } from '../sound.js';

interface Props {
  onBack: () => void;
}

const TURN_TYPES: Array<{ value: string; label: string }> = [
  { value: 'any', label: 'ANY TURN' },
  { value: 'random', label: 'RANDOM EVENT' },
  { value: 'fieldtrip', label: 'FIELD TRIP' },
  { value: 'closing', label: 'CLOSING SCENE' },
];

export default function EventWriter({ onBack }: Props) {
  const [events, setEvents] = useState<CustomEventDef[]>([]);
  const [title, setTitle] = useState('');
  const [turnType, setTurnType] = useState('any');
  const [setting, setSetting] = useState('');
  const [options, setOptions] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    api
      .events()
      .then((r) => setEvents(r.events))
      .catch((e) => setError(String(e)));
  }, []);

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onBack();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [onBack]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSaved(false);
    if (!title.trim() || !setting.trim()) {
      setError('Title and setting are required.');
      return;
    }
    try {
      const r = await api.addEvent({
        title: title.trim(),
        setting: setting.trim(),
        turnType,
        options: options
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      });
      setEvents(r.events);
      setTitle('');
      setSetting('');
      setOptions('');
      setSaved(true);
      sound.select();
    } catch (err) {
      setError(String(err));
    }
  }

  async function remove(id: string) {
    try {
      const r = await api.removeEvent(id);
      setEvents(r.events);
    } catch (err) {
      setError(String(err));
    }
  }

  return (
    <div className="screen">
      <div className="screen-title glow">▓▒░ EVENT WRITER ░▒▓</div>
      <div className="dim writer-blurb">
        Write your own scenes. They get woven into future games by the game master — the modern
        answer to Barneysplat's 1994 scripting language.
      </div>
      <form className="writer-form" onSubmit={submit}>
        <label>
          <span className="form-label">TITLE</span>
          <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={120} placeholder="The Petting Zoo Incident" />
        </label>
        <label>
          <span className="form-label">TURN TYPE</span>
          <select value={turnType} onChange={(e) => setTurnType(e.target.value)}>
            {TURN_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          <span className="form-label">SETTING</span>
          <textarea
            value={setting}
            onChange={(e) => setSetting(e.target.value)}
            rows={4}
            maxLength={2000}
            placeholder="The kids visit a petting zoo. Baby Bop keeps trying to eat the goat feed. You have a pocket full of laxatives and a dream."
          />
        </label>
        <label>
          <span className="form-label">SUGGESTED OPTIONS (one per line, optional)</span>
          <textarea
            value={options}
            onChange={(e) => setOptions(e.target.value)}
            rows={3}
            placeholder={'Sabotage the hayride\nSwap the goat feed with Zima\nTeach the llama to swear'}
          />
        </label>
        {error && <div className="form-error">! {error}</div>}
        {saved && <div className="form-saved">✓ Event saved — it may appear in your next game.</div>}
        <button type="submit" className="btn">
          SAVE EVENT
        </button>
      </form>

      {events.length > 0 && (
        <>
          <div className="panel-title">┌─ YOUR EVENTS ({events.length}) ─┐</div>
          <div className="event-list">
            {events.map((ev) => (
              <div key={ev.id} className="event-row">
                <div className="event-head">
                  <span className="event-title">{ev.title}</span>
                  <span className="dim">[{ev.turnType.toUpperCase()}]</span>
                  <button className="btn-delete" onClick={() => remove(ev.id)} title="Delete">
                    ✕
                  </button>
                </div>
                <div className="event-setting dim">{ev.setting}</div>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="menu-item back-link" onClick={onBack}>
        <span className="menu-key">[ESC]</span> BACK TO TITLE
      </div>
    </div>
  );
}
