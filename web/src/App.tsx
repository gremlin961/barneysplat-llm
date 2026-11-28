import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { introText } from './ansi.js';
import { sound } from './sound.js';
import type { Action, GameState, Scene, ScoreEntry } from './types.js';
import TitleScreen from './components/TitleScreen.js';
import GameScreen, { type Block } from './components/GameScreen.js';
import ScoreTable from './components/ScoreTable.js';
import EventWriter from './components/EventWriter.js';
import GameOver from './components/GameOver.js';
import CensoredBanner from './components/CensoredBanner.js';

type Screen = 'title' | 'game' | 'scores' | 'writer' | 'gameover';

function ScoresScreen({ onBack }: { onBack: () => void }) {
  const [scores, setScores] = useState<ScoreEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api
      .scores()
      .then((r) => setScores(r.scores))
      .catch((e) => setError(String(e)));
  }, []);
  if (error) {
    return (
      <div className="screen">
        <div className="error-box">! {error}</div>
        <div className="menu-item back-link" onClick={onBack}>
          <span className="menu-key">[ESC]</span> BACK TO TITLE
        </div>
      </div>
    );
  }
  if (!scores) {
    return (
      <div className="screen">
        <div className="dim empty-note">Loading scores...</div>
      </div>
    );
  }
  return <ScoreTable scores={scores} onBack={onBack} />;
}

export default function App() {
  const [screen, setScreen] = useState<Screen>('title');
  const [game, setGame] = useState<GameState | null>(null);
  const [scene, setScene] = useState<Scene | null>(null);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [awaiting, setAwaiting] = useState<'none' | 'choice' | 'advance'>('none');
  const [loading, setLoading] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(false);
  const [censored, setCensored] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const blockId = useRef(0);
  const streamAbort = useRef<AbortController | null>(null);

  const pushBlock = useCallback((b: Omit<Block, 'id'>) => {
    setBlocks((bs) => [...bs, { ...b, id: ++blockId.current }]);
  }, []);

  const startGame = useCallback(async (name: string) => {
    streamAbort.current?.abort();
    setError(null);
    setCensored(null);
    setLoading(true);
    try {
      const { state } = await api.newGame(name);
      setGame(state);
      setScene(null);
      setBlocks([]);
      pushBlock({ kind: 'intro', text: introText(state.playerName) });
      setAwaiting('advance');
      setScreen('game');
      sound.modem();
    } catch (e) {
      setError(String(e));
    }
    setLoading(false);
  }, [pushBlock]);

  const loadScene = useCallback(async () => {
    if (!game) return;
    setLoading(true);
    setStreaming(false);
    setOptionsLoading(false);
    setCensored(null);
    setError(null);
    streamAbort.current?.abort();
    const ac = new AbortController();
    streamAbort.current = ac;
    try {
      const result = await api.streamScene(game.id, ac.signal, {
        onTitle: (title) => {
          setLoading(false);
          setStreaming(true);
          setBlocks((bs) => {
            const last = bs[bs.length - 1];
            if (last?.kind === 'scene' && last.streaming) return bs;
            return [...bs, { id: ++blockId.current, kind: 'scene', title, text: '', streaming: true }];
          });
        },
        onNarration: (chunk) => {
          setBlocks((bs) => {
            const last = bs[bs.length - 1];
            if (last?.kind !== 'scene' || !last.streaming) return bs;
            return [...bs.slice(0, -1), { ...last, text: last.text + chunk }];
          });
        },
        onNarrationDone: () => {
          setOptionsLoading(true);
        },
      });
      if ('censored' in result) {
        setError('The game master refused to describe that scene. Press RETRY.');
        setAwaiting('advance');
      } else if ('error' in result) {
        setError(result.error);
        setAwaiting('advance');
      } else {
        setGame(result.state);
        setScene(result.scene);
        setBlocks((bs) => {
          const last = bs[bs.length - 1];
          if (last?.kind === 'scene' && last.streaming) {
            return [
              ...bs.slice(0, -1),
              { ...last, title: result.scene.title, text: result.scene.narration, streaming: false },
            ];
          }
          return [...bs, { id: ++blockId.current, kind: 'scene', title: result.scene.title, text: result.scene.narration }];
        });
        setAwaiting('choice');
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') {
        setError(String(e));
        setAwaiting('advance');
      }
    }
    if (streamAbort.current === ac) streamAbort.current = null;
    setStreaming(false);
    setOptionsLoading(false);
    setLoading(false);
    // Finalize any scene block left mid-stream (censored / error / abort paths).
    setBlocks((bs) => bs.map((b) => (b.kind === 'scene' && b.streaming ? { ...b, streaming: false } : b)));
  }, [game]);

  const choose = useCallback(
    async (action: Action) => {
      if (!game || !scene) return;
      setAwaiting('none');
      setLoading(true);
      setStreaming(true);
      setCensored(null);
      setError(null);
      streamAbort.current?.abort();
      const ac = new AbortController();
      streamAbort.current = ac;
      try {
        const result = await api.streamResolve(game.id, action, ac.signal, {
          onOutcome: (chunk) => {
            setLoading(false);
            setBlocks((bs) => {
              const last = bs[bs.length - 1];
              if (last?.kind === 'outcome' && last.streaming) {
                return [...bs.slice(0, -1), { ...last, text: last.text + chunk }];
              }
              return [...bs, { id: ++blockId.current, kind: 'outcome', text: chunk, streaming: true }];
            });
          },
        });
        if ('censored' in result) {
          setGame(result.state);
          setCensored(
            `The network censors bleeped that segment. The FCC fined you $${result.fine}. Try a different scheme.`,
          );
          sound.censored();
          setAwaiting('choice');
        } else if ('error' in result) {
          setError(result.error);
          setAwaiting('choice');
        } else {
          setGame(result.state);
          const meta = {
            verdict: result.outcome.verdict,
            delta: result.outcome.score_delta,
            changes: result.outcome.status_changes,
          };
          setBlocks((bs) => {
            const last = bs[bs.length - 1];
            if (last?.kind === 'outcome' && last.streaming) {
              return [...bs.slice(0, -1), { ...last, text: result.outcome.outcome, streaming: false, ...meta }];
            }
            return [...bs, { id: ++blockId.current, kind: 'outcome', text: result.outcome.outcome, ...meta }];
          });
          if (result.state.cast.find((c) => c.role === 'barney')?.status === 'dead') sound.splat();
          setAwaiting('advance');
        }
      } catch (e) {
        if ((e as Error).name !== 'AbortError') {
          setError(String(e));
          setAwaiting('choice');
        }
      }
      if (streamAbort.current === ac) streamAbort.current = null;
      setStreaming(false);
      // Finalize any outcome block left mid-stream (censored / error / abort paths).
      setBlocks((bs) => bs.map((b) => (b.kind === 'outcome' && b.streaming ? { ...b, streaming: false } : b)));
    },
    [game, scene],
  );

  const advance = useCallback(() => {
    if (!game) return;
    if (game.phase === 'over') {
      setScreen('gameover');
      setAwaiting('none');
    } else {
      void loadScene();
    }
  }, [game, loadScene]);

  const backToTitle = useCallback(() => {
    streamAbort.current?.abort();
    setScreen('title');
    setGame(null);
    setScene(null);
    setBlocks([]);
    setAwaiting('none');
    setCensored(null);
    setError(null);
  }, []);

  return (
    <div className="crt-screen">
      {screen === 'title' && (
        <TitleScreen
          onStart={(name) => void startGame(name)}
          onScores={() => setScreen('scores')}
          onWriter={() => setScreen('writer')}
        />
      )}
      {screen === 'game' && game && (
        <GameScreen
          state={game}
          scene={scene}
          blocks={blocks}
          awaiting={awaiting}
          loading={loading}
          streaming={streaming}
          optionsLoading={optionsLoading}
          onChoose={(a) => void choose(a)}
          onAdvance={advance}
        />
      )}
      {screen === 'scores' && <ScoresScreen onBack={backToTitle} />}
      {screen === 'writer' && <EventWriter onBack={backToTitle} />}
      {screen === 'gameover' && game && <GameOver state={game} onBack={backToTitle} />}

      {censored && <CensoredBanner message={censored} onDismiss={() => setCensored(null)} />}

      {error && screen !== 'writer' && (
        <div className="error-box error-floating">
          <div>! {error}</div>
          <div className="error-actions">
            {screen === 'game' && (
              <button className="btn" onClick={() => void loadScene()}>
                RETRY
              </button>
            )}
            <button className="btn" onClick={backToTitle}>
              TITLE
            </button>
          </div>
        </div>
      )}

      <div className="crt-overlay" />
      <div className="crt-vignette" />
      <div className="crt-flicker" />
    </div>
  );
}
