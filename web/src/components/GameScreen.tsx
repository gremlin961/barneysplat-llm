import { useEffect, useRef, useState } from 'react';
import type { Action, GameState, Scene, StatusChange, Verdict } from '../types.js';
import { useTypewriter } from '../hooks/useTypewriter.js';
import { LOADING_MESSAGES, OPTIONS_MESSAGES } from '../ansi.js';
import { sound } from '../sound.js';
import StatusPanel from './StatusPanel.js';

export interface Block {
  id: number;
  kind: 'intro' | 'scene' | 'outcome';
  title?: string;
  text: string;
  streaming?: boolean;
  verdict?: Verdict;
  delta?: number;
  changes?: StatusChange[];
}

interface Props {
  state: GameState;
  scene: Scene | null;
  blocks: Block[];
  awaiting: 'none' | 'choice' | 'advance';
  loading: boolean;
  streaming: boolean;
  optionsLoading: boolean;
  onChoose: (action: Action) => void;
  onAdvance: () => void;
}

const VERDICT_LABEL: Record<Verdict, string> = {
  success: 'SUCCESS',
  partial: 'PARTIAL',
  fail: 'FAIL',
  backfire: 'BACKFIRE',
};

const SPINNER = ['|', '/', '-', '\\'];

function TranscriptBlock({
  block,
  animate,
  skipSignal,
  onDone,
}: {
  block: Block;
  animate: boolean;
  skipSignal: number;
  onDone: () => void;
}) {
  // Scene and outcome blocks arrive via live streaming — no typewriter, text
  // grows as it lands. Only intro blocks use the typewriter.
  const isLive = !!block.streaming;
  const tw = useTypewriter(isLive ? '' : block.text, animate && !isLive, skipSignal, onDone);
  const prevLen = useRef(0);

  useEffect(() => {
    const len = isLive ? block.text.length : tw.shown.length;
    if (len > prevLen.current && Math.floor(len / 6) > Math.floor(prevLen.current / 6)) sound.tick();
    prevLen.current = len;
  }, [isLive, block.text, tw.shown]);

  const shown = isLive ? block.text : tw.shown;
  const done = isLive ? !block.streaming : tw.done;

  return (
    <div className={`block block-${block.kind}`}>
      {block.title && <div className="scene-title glow">▓▒░ {block.title.toUpperCase()} ░▒▓</div>}
      <div className="block-text">
        {shown}
        {!done && <span className="cursor">▌</span>}
      </div>
      {block.kind === 'outcome' && done && block.verdict !== undefined && (
        <div className="outcome-meta">
          <span className={`verdict verdict-${block.verdict}`}>
            → {VERDICT_LABEL[block.verdict ?? 'partial']}
          </span>
          {typeof block.delta === 'number' && block.delta !== 0 && (
            <span className={block.delta >= 0 ? 'delta-pos' : 'delta-neg'}>
              {' '}
              {block.delta >= 0 ? '+' : ''}
              {block.delta} PTS
            </span>
          )}
          {block.changes && block.changes.length > 0 && (
            <div className="changes">
              {block.changes.map((c) => (
                <div key={c.name} className="change-row">
                  ▸ {c.name} → <span className={`chip chip-${c.status}`}>{c.status.toUpperCase()}</span>
                  {c.note && <span className="dim"> — {c.note}</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default function GameScreen({
  state,
  scene,
  blocks,
  awaiting,
  loading,
  streaming,
  optionsLoading,
  onChoose,
  onAdvance,
}: Props) {
  const [animatingId, setAnimatingId] = useState<number | null>(null);
  const [skipSignal, setSkipSignal] = useState(0);
  const [input, setInput] = useState('');
  const [loadMsg, setLoadMsg] = useState(0);
  const [spin, setSpin] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const narrationRef = useRef<HTMLDivElement>(null);

  const lastBlock = blocks[blocks.length - 1];

  useEffect(() => {
    // Only intro blocks use the typewriter; scene/outcome blocks stream live.
    if (lastBlock && lastBlock.kind === 'intro') {
      setAnimatingId(lastBlock.id);
    }
  }, [blocks]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!loading && !optionsLoading) return;
    const msgs = optionsLoading ? OPTIONS_MESSAGES : LOADING_MESSAGES;
    const a = setInterval(() => setLoadMsg((m) => (m + 1) % msgs.length), 1500);
    const b = setInterval(() => setSpin((s) => (s + 1) % SPINNER.length), 120);
    return () => {
      clearInterval(a);
      clearInterval(b);
    };
  }, [loading, optionsLoading]);

  useEffect(() => {
    if (awaiting === 'choice' && animatingId === null) inputRef.current?.focus();
  }, [awaiting, animatingId, loading]);

  useEffect(() => {
    // Keep the terminal pinned to the bottom whenever the transcript grows —
    // streaming chunks, the options menu appearing, loading boxes, verdict
    // meta. A ResizeObserver on the content wrapper reacts to real layout
    // changes, so it can't miss a render the way effect deps can.
    const el = narrationRef.current;
    const inner = el?.firstElementChild;
    if (!el || !inner) return;
    const ro = new ResizeObserver(() => el.scrollTo({ top: el.scrollHeight }));
    ro.observe(inner);
    return () => ro.disconnect();
  }, []);

  const busy = loading || streaming || animatingId !== null;
  const waitMessages = optionsLoading ? OPTIONS_MESSAGES : LOADING_MESSAGES;
  const waitMsg = waitMessages[loadMsg % waitMessages.length];

  function skipOrAdvance() {
    if (loading || streaming) return; // can't skip a live stream
    if (animatingId !== null) setSkipSignal((s) => s + 1);
    else if (awaiting === 'advance') onAdvance();
  }

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'Escape') return;
      skipOrAdvance();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }); // no deps: always fresh closures

  function submitCmd(e: React.FormEvent) {
    e.preventDefault();
    const v = input.trim();
    if (!v || awaiting !== 'choice' || busy || !scene) return;
    const num = v.match(/^[1-9]$/);
    if (num) {
      const idx = Number(v) - 1;
      if (idx < scene.options.length) {
        setInput('');
        sound.select();
        onChoose({ type: 'option', index: idx });
        return;
      }
    }
    setInput('');
    sound.select();
    onChoose({ type: 'custom', text: v });
  }

  return (
    <div className="game-layout">
      <main className="narration" ref={narrationRef} onClick={skipOrAdvance}>
        <div className="narration-inner">
          {blocks.map((b, i) => (
            <TranscriptBlock
              key={b.id}
              block={b}
              animate={b.id === animatingId}
              skipSignal={skipSignal}
              onDone={() => setAnimatingId((cur) => (cur === b.id ? null : cur))}
            />
          ))}

          {(loading || optionsLoading) && (
            <div className="loading-box">
              <span className="spinner">{SPINNER[spin]}</span> {waitMsg}
            </div>
          )}

          {!busy && awaiting === 'choice' && scene && (
            <div className="options-menu">
              <div className="options-head dim">CHOOSE YOUR SCHEME:</div>
              {scene.options.map((o, i) => (
                <div
                  key={i}
                  className="option-row"
                  onClick={(e) => {
                    e.stopPropagation();
                    sound.select();
                    onChoose({ type: 'option', index: i });
                  }}
                >
                  <span className="option-key">[{i + 1}]</span> {o.label}
                  {o.hint && <span className="option-hint"> — {o.hint}</span>}
                </div>
              ))}
              <div className="options-custom">
                ...or type your own scheme below and hit ENTER.
              </div>
            </div>
          )}

          {!busy && awaiting === 'advance' && (
            <div className="press-key blink">— PRESS ANY KEY —</div>
          )}
        </div>
      </main>

      <StatusPanel state={state} />

      <form className="cmdline" onSubmit={submitCmd}>
        <span className="prompt-char">&gt;</span>
        <input
          ref={inputRef}
          className="cmdline-input"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={awaiting !== 'choice' || busy}
          placeholder={
            awaiting === 'choice' && !busy
              ? 'number to choose, or your own scheme...'
              : '...'
          }
          autoComplete="off"
          spellCheck={false}
        />
      </form>
    </div>
  );
}
