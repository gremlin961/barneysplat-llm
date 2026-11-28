let ctx: AudioContext | null = null;
let enabled = typeof localStorage !== 'undefined' && localStorage.getItem('bs-sound') !== 'off';

function ac(): AudioContext | null {
  if (!enabled) return null;
  try {
    if (!ctx) ctx = new AudioContext();
    if (ctx.state === 'suspended') void ctx.resume();
    return ctx;
  } catch {
    return null;
  }
}

function tone(freq: number, dur: number, gain = 0.05, type: OscillatorType = 'square', when = 0): void {
  const c = ac();
  if (!c) return;
  const t = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type;
  o.frequency.value = freq;
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g);
  g.connect(c.destination);
  o.start(t);
  o.stop(t + dur + 0.05);
}

export const sound = {
  get enabled(): boolean {
    return enabled;
  },
  toggle(): boolean {
    enabled = !enabled;
    try {
      localStorage.setItem('bs-sound', enabled ? 'on' : 'off');
    } catch {
      /* private mode */
    }
    return enabled;
  },
  tick(): void {
    tone(1400 + Math.random() * 300, 0.012, 0.012);
  },
  select(): void {
    tone(880, 0.06, 0.05);
    tone(1320, 0.06, 0.04, 'square', 0.05);
  },
  censored(): void {
    tone(220, 0.3, 0.08, 'sawtooth');
    tone(110, 0.4, 0.08, 'sawtooth', 0.15);
  },
  splat(): void {
    tone(90, 0.25, 0.1, 'sawtooth');
    tone(60, 0.3, 0.1, 'square', 0.1);
  },
  fanfare(): void {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.12, 0.06, 'square', i * 0.12));
  },
  defeat(): void {
    [400, 350, 300, 200].forEach((f, i) => tone(f, 0.2, 0.06, 'sawtooth', i * 0.18));
  },
  modem(): void {
    const c = ac();
    if (!c) return;
    // Dial tone
    tone(350, 0.5, 0.04, 'sine');
    tone(440, 0.5, 0.04, 'sine');
    // DTMF-ish dialing
    const digits: Array<[number, number]> = [
      [697, 1209],
      [770, 1336],
      [852, 1477],
      [697, 1336],
    ];
    digits.forEach((d, i) => {
      tone(d[0], 0.08, 0.05, 'sine', 0.6 + i * 0.12);
      tone(d[1], 0.08, 0.05, 'sine', 0.6 + i * 0.12);
    });
    // Answer tone
    tone(2100, 0.6, 0.035, 'sine', 1.2);
    // Carrier screech: decaying band-passed noise
    const t0 = c.currentTime + 1.9;
    const len = Math.floor(1.4 * c.sampleRate);
    const buf = c.createBuffer(1, len, c.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = c.createBufferSource();
    src.buffer = buf;
    const g = c.createGain();
    g.gain.value = 0.05;
    const f = c.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 1800;
    f.Q.value = 0.7;
    src.connect(f);
    f.connect(g);
    g.connect(c.destination);
    src.start(t0);
  },
};
