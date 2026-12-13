// EMBERWATCH sound: tiny WebAudio synth, no audio files, no network.

let ctx = null;
let enabled = true;

export function setSoundEnabled(on) { enabled = on; }
export function soundEnabled() { return enabled; }

function ensureContext() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// One short oscillator note with a fast decay envelope.
function tone(freq, seconds, type = 'triangle', gain = 0.12, slideTo = null) {
  if (!enabled) return;
  const ac = ensureContext();
  if (!ac) return;
  const osc = ac.createOscillator();
  const amp = ac.createGain();
  const t = ac.currentTime;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
  amp.gain.setValueAtTime(gain, t);
  amp.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(amp).connect(ac.destination);
  osc.start(t);
  osc.stop(t + seconds + 0.02);
}

export const sfx = {
  select: () => tone(620, 0.07, 'triangle', 0.06),
  move: () => tone(300, 0.09, 'sine', 0.05, 420),
  hit: () => { tone(180, 0.14, 'square', 0.08, 90); tone(720, 0.06, 'triangle', 0.05); },
  crit: () => { tone(990, 0.16, 'square', 0.09, 440); tone(150, 0.2, 'square', 0.09, 70); },
  miss: () => tone(520, 0.16, 'sine', 0.06, 240),
  fire: () => tone(240, 0.3, 'sawtooth', 0.07, 60),
  heal: () => { tone(523, 0.14, 'sine', 0.08); setTimeout(() => tone(784, 0.18, 'sine', 0.08), 90); },
  death: () => tone(320, 0.4, 'triangle', 0.09, 55),
  bell: () => { tone(880, 0.5, 'sine', 0.1); tone(1318, 0.35, 'sine', 0.05); },
  draft: () => { tone(659, 0.14, 'triangle', 0.08); setTimeout(() => tone(988, 0.2, 'triangle', 0.08), 110); },
};
