// Docktave Web: the piano under your fingers (Web Audio synthesis; the phone has no General MIDI bank)
// and the song's key (Docktave 1.59's KeyFinder, Krumhansl–Kessler).

const NAMES = ['C', 'C♯', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

export const KeyFinder = {
  major: [6.35, 2.23, 3.48, 2.33, 4.38, 4.09, 2.52, 5.19, 2.39, 3.66, 2.29, 2.88],
  minor: [6.33, 2.68, 3.52, 5.38, 2.60, 3.53, 2.54, 4.75, 3.98, 2.69, 3.34, 3.17],

  /// {tonic, minor} or null while unsure.
  find(chroma) {
    if (!chroma || chroma.length !== 12 || chroma.reduce((a, b) => a + b, 0) <= 0.2) return null;
    const corr = (a, b) => {
      const ma = a.reduce((x, y) => x + y, 0) / 12, mb = b.reduce((x, y) => x + y, 0) / 12;
      let n = 0, da = 0, db = 0;
      for (let i = 0; i < 12; i++) { n += (a[i] - ma) * (b[i] - mb); da += (a[i] - ma) ** 2; db += (b[i] - mb) ** 2; }
      return n / Math.max(1e-9, Math.sqrt(da * db));
    };
    let best = { score: -2, tonic: 0, minor: false }, second = -2;
    for (let tonic = 0; tonic < 12; tonic++) {
      for (const [isMinor, profile] of [[false, this.major], [true, this.minor]]) {
        const rotated = Array.from({ length: 12 }, (_, i) => profile[(i - tonic + 12) % 12]);
        const c = corr(chroma, rotated);
        if (c > best.score) { second = best.score; best = { score: c, tonic, minor: isMinor }; } else if (c > second) second = c;
      }
    }
    return best.score > 0.45 && best.score - second > 0.02 ? { tonic: best.tonic, minor: best.minor } : null;
  },

  /// count notes up the song's scale from its tonic near middle C.
  notes(tonic, minor, count) {
    const steps = minor ? [0, 2, 3, 5, 7, 8, 10] : [0, 2, 4, 5, 7, 9, 11];
    const root = 60 + (tonic > 6 ? tonic - 12 : tonic);
    return Array.from({ length: count }, (_, i) => root + 12 * Math.floor(i / 7) + steps[i % 7]);
  },

  name(key) { return key ? `${NAMES[key.tonic]} ${key.minor ? 'minor' : 'major'}` : null; },
};

/// Docktave's sound colours: twelve hues around the wheel, red left out, neighbours far apart.
function hsb(h, s, v) {
  const f = (n) => { const k = (n + h * 6) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return [f(5), f(3), f(1)];
}
const COLORS = Array.from({ length: 12 }, (_, i) => hsb((28 + ((i * 5) % 12) * 27.5) / 360, 0.72, 1));

export const SOUNDS = [
  { name: 'Piano', color: COLORS[0] },
  { name: 'E-Piano', color: COLORS[1] },
  { name: 'Music Box', color: COLORS[2] },
  { name: 'Marimba', color: COLORS[3] },
  { name: 'Glass Pad', color: COLORS[4] },
];

export class Piano {
  constructor(ctx) {
    this.ctx = ctx;
    this.out = ctx.createGain();
    let vol = 0.8;
    try { const v = parseFloat(localStorage.getItem('docktave.volume')); if (v >= 0 && v <= 1) vol = v; } catch (e) { /* private */ }
    this.volume = vol;
    this.applyVolume();
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.2;
    this.out.connect(comp).connect(ctx.destination);
    this.voices = new Map();
    let saved = 0;
    try { saved = parseInt(localStorage.getItem('docktave.sound') || '0', 10) || 0; } catch (e) { /* private mode */ }
    this.choice = Math.min(SOUNDS.length - 1, Math.max(0, saved));
  }

  get sound() { return SOUNDS[this.choice]; }

  choose(i) {
    this.choice = Math.min(SOUNDS.length - 1, Math.max(0, i));
    try { localStorage.setItem('docktave.sound', String(this.choice)); } catch (e) { /* ignore */ }
    return this.sound;
  }

  setVolume(v) {
    this.volume = Math.min(1, Math.max(0, v));
    try { localStorage.setItem('docktave.volume', String(this.volume)); } catch (e) { /* ignore */ }
    this.applyVolume();
  }
  applyVolume() {
    // a gentle curve: equal steps sound like equal steps (as on the Mac)
    this.out.gain.setTargetAtTime(0.75 * this.volume * this.volume, this.ctx.currentTime, 0.03);
  }

  step(d) {
    const n = SOUNDS.length;
    this.choice = ((this.choice + d) % n + n) % n;
    try { localStorage.setItem('docktave.sound', String(this.choice)); } catch (e) { /* ignore */ }
    return this.sound;
  }

  noteOn(id, midi, velocity = 0.8) {
    this.noteOff(id, 0.04);
    const ctx = this.ctx, t = ctx.currentTime;
    const f = 440 * Math.pow(2, (midi - 69) / 12);
    const amp = ctx.createGain();
    amp.gain.value = 0;
    amp.connect(this.out);
    const nodes = [];
    const partial = (ratio, level, decay, type = 'sine', detune = 0) => {
      const o = ctx.createOscillator();
      o.type = type;
      o.frequency.value = f * ratio;
      o.detune.value = detune;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(level, t + 0.004);
      g.gain.setTargetAtTime(level * 0.0001, t + 0.004, decay);
      o.connect(g).connect(amp);
      o.start(t);
      nodes.push(o);
      return o;
    };
    const v = velocity;
    switch (this.sound.name) {
      case 'Piano': {
        // a few slightly stretched partials, the upper ones dying first, through a closing filter
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(Math.min(12000, f * 9), t);
        lp.frequency.setTargetAtTime(Math.min(8000, f * 2.5), t + 0.01, 0.35);
        amp.disconnect(); amp.connect(lp).connect(this.out);
        const stretch = (k) => k * (1 + 0.0004 * k * k);
        [[1, 0.6, 2.2], [2, 0.32, 1.1], [3, 0.16, 0.7], [4, 0.09, 0.5], [5, 0.05, 0.35]]
          .forEach(([k, l, d]) => partial(stretch(k), l, d, 'sine', (Math.random() - 0.5) * 4));
        partial(1, 0.12, 1.8, 'triangle', 3);
        break;
      }
      case 'E-Piano': {
        // two-operator FM: a bright tine at the start, mellow after
        const car = partial(1, 0.65, 1.6);
        const mod = ctx.createOscillator();
        mod.frequency.value = f;
        const mg = ctx.createGain();
        mg.gain.setValueAtTime(f * 2.2, t);
        mg.gain.setTargetAtTime(f * 0.25, t, 0.25);
        mod.connect(mg).connect(car.frequency);
        mod.start(t);
        nodes.push(mod);
        partial(14, 0.03, 0.05);
        break;
      }
      case 'Music Box':
        partial(1, 0.55, 0.9); partial(3.98, 0.18, 0.35); partial(7.1, 0.06, 0.15);
        break;
      case 'Marimba':
        partial(1, 0.7, 0.45); partial(3.93, 0.25, 0.08); partial(9.8, 0.05, 0.03);
        break;
      default: { // Glass Pad: slow, soft, holds while touched
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(0.5, t + 0.12);
        g.connect(amp);
        for (const [r, l, dt] of [[1, 0.5, -6], [1, 0.5, 6], [2, 0.18, 0], [3, 0.08, 4]]) {
          const o = ctx.createOscillator();
          o.type = r === 1 ? 'triangle' : 'sine';
          o.frequency.value = f * r; o.detune.value = dt;
          const og = ctx.createGain(); og.gain.value = l;
          o.connect(og).connect(g); o.start(t); nodes.push(o);
        }
      }
    }
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(0.35 + 0.65 * v, t + 0.004);
    this.voices.set(id, { amp, nodes });
  }

  noteOff(id, release = 0.28) {
    const voice = this.voices.get(id);
    if (!voice) return;
    this.voices.delete(id);
    const t = this.ctx.currentTime;
    voice.amp.gain.cancelScheduledValues(t);
    voice.amp.gain.setValueAtTime(voice.amp.gain.value, t);
    voice.amp.gain.setTargetAtTime(0, t, release / 3);
    for (const o of voice.nodes) o.stop(t + release * 2 + 0.05);
    setTimeout(() => voice.amp.disconnect(), (release * 2 + 0.2) * 1000);
  }
}
