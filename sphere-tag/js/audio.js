// Sphere Tag: tiny WebAudio sound effects (no files).
let ctx = null;
export function initAudio() { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === 'suspended') ctx.resume(); } catch (e) { ctx = null; } }
function tone(freq, dur, type = 'sine', vol = 0.15, slide = 0, delay = 0) {
  if (!ctx) return; const t = ctx.currentTime + delay, o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq + slide), t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); o.connect(g); g.connect(ctx.destination); o.start(t); o.stop(t + dur + 0.02);
}
let noiseBuf = null;
function noise(dur, vol = 0.3, lp = 2000, delay = 0, hp = 0) {
  if (!ctx) return; const t = ctx.currentTime + delay;
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = lp; const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(f); f.connect(g); g.connect(ctx.destination); s.start(t); s.stop(t + dur + 0.02);
}
export const sfx = {
  rip() { noise(0.4, 0.45, 900); tone(90, 0.35, 'sawtooth', 0.18, -50); noise(0.15, 0.3, 3000, 0.05); },
  crack() { noise(0.07, 0.5, 5000); tone(200, 0.09, 'square', 0.18, -120); },
  squish() { noise(0.14, 0.28, 500); },
  scream(p = 1) { tone(950 * p, 0.55, 'sawtooth', 0.07, -350); tone(1300 * p, 0.45, 'square', 0.04, -600, 0.04); },
  stretch() { tone(120, 0.12, 'triangle', 0.05, 40); },
  tap() { tone(880, 0.07, 'triangle', 0.12); },
  thud(speed = 3) { const v = Math.min(0.3, 0.05 + speed * 0.02); tone(110, 0.12, 'sine', v, -50); tone(60, 0.1, 'square', v * 0.3, -20); },
  coin() { tone(988, 0.08, 'square', 0.1); tone(1319, 0.18, 'square', 0.1, 0, 0.07); },
  grab() { tone(300, 0.08, 'sawtooth', 0.08, 120); },
  roll() { for (let i = 0; i < 5; i++) tone(500 + i * 90, 0.07, 'triangle', 0.1, 0, i * 0.06); },
  whoosh() { tone(400, 0.25, 'sawtooth', 0.05, -250); },
};
