import { useEffect, useRef, useState } from 'react';

const CPS = 260; // characters per second

/**
 * Reveals `text` character by character when `animate` is true.
 * `skipSignal` (any change) jumps straight to the end.
 */
export function useTypewriter(
  text: string,
  animate: boolean,
  skipSignal: number,
  onDone?: () => void,
): { shown: string; done: boolean; skip: () => void } {
  const [count, setCount] = useState(animate ? 0 : text.length);
  const doneCb = useRef(onDone);
  doneCb.current = onDone;
  const doneRef = useRef(!animate);
  doneRef.current = count >= text.length;

  useEffect(() => {
    if (!animate) {
      setCount(text.length);
      return;
    }
    setCount(0);
    let raf = 0;
    const start = performance.now();
    const step = (now: number) => {
      const chars = Math.floor(((now - start) / 1000) * CPS);
      if (chars >= text.length) {
        setCount(text.length);
        doneCb.current?.();
        return;
      }
      setCount(chars);
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [text, animate]);

  useEffect(() => {
    if (skipSignal > 0 && !doneRef.current) {
      setCount(text.length);
      doneCb.current?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [skipSignal]);

  const skip = () => {
    if (!doneRef.current) {
      setCount(text.length);
      doneCb.current?.();
    }
  };

  return { shown: text.slice(0, count), done: count >= text.length, skip };
}
