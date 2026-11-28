// Sphere Tag: tiny WebAudio sound effects (no files).
let ctx = null;
export function initAudio() { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch (e) { ctx = null; } }
function tone(freq, dur, type = 'sine', vol = 0.15, slide = 0, delay = 0) {
  if (!ctx) return; const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
}
export const sfx = {
  tap() { tone(880, 0.07, 'triangle', 0.12); },
  thud(speed = 3) { const v = Math.min(0.3, 0.05 + speed * 0.02); tone(110, 0.12, 'sine', v, -50); tone(60, 0.1, 'square', v * 0.3, -20); },
  coin() { tone(988, 0.08, 'square', 0.1); tone(1319, 0.18, 'square', 0.1, 0, 0.07); },
  grab() { tone(300, 0.08, 'sawtooth', 0.08, 120); },
  roll() { for (let i = 0; i < 5; i++) tone(500 + i * 90, 0.07, 'triangle', 0.1, 0, i * 0.06); },
  whoosh() { tone(400, 0.25, 'sawtooth', 0.05, -250); },
};
