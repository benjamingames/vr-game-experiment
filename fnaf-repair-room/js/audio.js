// Procedural WebAudio sound: tools, plastic/metal clunks, music box tune, room tone. No audio files.
let ctx = null, master = null, ambientStarted = false;
export function initAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  ctx = new AC(); master = ctx.createGain(); master.gain.value = 0.8; master.connect(ctx.destination);
  startAmbient();
}
const noiseBuf = () => { const b = ctx.createBuffer(1, ctx.sampleRate * 1.5, ctx.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; };
let NB; const nb = () => NB || (NB = noiseBuf());

function env(g, t, a, d, peak, end = 0.0001) { g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(end, t + a + d); }
function noise(t, dur, { f = 2000, q = 1, type = 'bandpass', vol = 0.3, a = 0.002 } = {}) {
  const s = ctx.createBufferSource(); s.buffer = nb(); const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
  const g = ctx.createGain(); env(g, t, a, dur, vol); s.connect(fl); fl.connect(g); g.connect(master); s.start(t, Math.random()); s.stop(t + dur + 0.05);
}
function tone(t, freq, dur, { type = 'sine', vol = 0.2, a = 0.004, f2 = 0, slide = 0 } = {}) {
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t); if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), t + dur);
  const g = ctx.createGain(); env(g, t, a, dur, vol); o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
  if (f2) tone(t, freq * f2, dur * 0.6, { type: 'sine', vol: vol * 0.4, a });
}

export const sfx = {
  ratchet(n = 6) { if (!ctx) return; const t = ctx.currentTime; for (let i = 0; i < n; i++) { noise(t + i * 0.055, 0.03, { f: 3200, q: 4, vol: 0.18 }); tone(t + i * 0.055, 520 + Math.random() * 60, 0.03, { type: 'square', vol: 0.03 }); } },
  screwTick() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.025, { f: 3500, q: 5, vol: 0.12 }); },
  pop() { if (!ctx) return; const t = ctx.currentTime; tone(t, 220, 0.12, { type: 'triangle', vol: 0.35, slide: 0.35 }); noise(t, 0.08, { f: 900, q: 1, vol: 0.25 }); },
  snap() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.05, { f: 2400, q: 3, vol: 0.3 }); tone(t, 180, 0.09, { type: 'square', vol: 0.12, slide: 0.6 }); tone(t + 0.03, 880, 0.06, { type: 'triangle', vol: 0.08 }); },
  thunk(v = 1) { if (!ctx) return; const t = ctx.currentTime; tone(t, 110, 0.18, { type: 'sine', vol: 0.3 * v, slide: 0.5 }); noise(t, 0.07, { f: 500, q: 0.7, vol: 0.2 * v, type: 'lowpass' }); },
  clink(v = 1) { if (!ctx) return; const t = ctx.currentTime, f = 1800 + Math.random() * 1400; tone(t, f, 0.25, { vol: 0.1 * v, f2: 2.76 }); noise(t, 0.03, { f: 5000, q: 2, vol: 0.08 * v }); },
  grab() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.05, { f: 1200, q: 1, vol: 0.08 }); },
  stretch() { if (!ctx) return; const t = ctx.currentTime; tone(t, 90 + Math.random() * 30, 0.12, { type: 'sawtooth', vol: 0.03 }); },
  zap() { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.18, { f: 4000, q: 0.8, vol: 0.3, type: 'highpass' }); tone(t, 1400, 0.1, { type: 'sawtooth', vol: 0.1, slide: 0.2 }); },
  buzz() { if (!ctx) return; const t = ctx.currentTime; tone(t, 90, 0.5, { type: 'sawtooth', vol: 0.18 }); tone(t, 96, 0.5, { type: 'sawtooth', vol: 0.12 }); },
  chime() { if (!ctx) return; const t = ctx.currentTime;[784, 988, 1175, 1568].forEach((f, i) => tone(t + i * 0.11, f, 0.9, { vol: 0.14, f2: 2.01 })); },
  wind(p) { if (!ctx) return; const t = ctx.currentTime; noise(t, 0.03, { f: 2000 + p * 1500, q: 6, vol: 0.1 }); },
  // original-arrangement music box: a short folk-style lullaby tune in C major, metallic comb timbre
  tune(onNote) {
    if (!ctx) return 0; const t0 = ctx.currentTime + 0.05;
    const N = { C: 523.25, D: 587.33, E: 659.25, F: 698.46, G: 783.99, A: 880, c: 1046.5 };
    const seq = 'C C G G A A G - F F E E D D C -'.split(' '); const step = 0.42;
    seq.forEach((n, i) => { if (n === '-') return; const t = t0 + i * step, f = N[n]; tone(t, f, 1.3, { vol: 0.16, a: 0.002, f2: 5.4 }); tone(t, f * 2, 0.6, { vol: 0.04, a: 0.002 }); noise(t, 0.012, { f: 6000, q: 3, vol: 0.05 }); if (onNote) setTimeout(() => onNote(i), (t - ctx.currentTime) * 1000); });
    return seq.length * step + 1.2;
  },
  powerUp() { if (!ctx) return; const t = ctx.currentTime; tone(t, 60, 1.4, { type: 'sawtooth', vol: 0.25, slide: 6 }); noise(t + 0.9, 0.5, { f: 3000, q: 1, vol: 0.1 }); },
};

function startAmbient() {
  if (ambientStarted) return; ambientStarted = true;
  const hum = (f, v) => { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260; const g = ctx.createGain(); g.gain.value = v; o.connect(lp); lp.connect(g); g.connect(master); o.start(); };
  hum(60, 0.018); hum(120, 0.01); hum(180, 0.004);
  const s = ctx.createBufferSource(); s.buffer = nb(); s.loop = true; const bp = ctx.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 400; const g = ctx.createGain(); g.gain.value = 0.02; s.connect(bp); bp.connect(g); g.connect(master); s.start();
  // occasional pipe knock / drip
  const sched = () => { setTimeout(() => { if (ctx && ctx.state === 'running') { const t = ctx.currentTime; if (Math.random() < 0.6) { tone(t, 1200 + Math.random() * 400, 0.12, { vol: 0.03, slide: 0.6 }); } else { tone(t, 95, 0.25, { vol: 0.12, slide: 0.7 }); noise(t, 0.08, { f: 300, q: 1, vol: 0.1, type: 'lowpass' }); } } sched(); }, 5000 + Math.random() * 11000); };
  sched();
}
