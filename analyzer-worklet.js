// Docktave Web: the beat analyzer, a direct port of Docktave 1.59's BeatAnalyzer (itself Taeem 5.138's
// MusicSpectrum). Runs per sample inside an AudioWorklet, on the microphone signal.
// Posts to the main thread:
//   {type:'beat', kind:0..3, strength}      (kick, bass, snare, hat) as soon as a hit is detected
//   {type:'frame', env, magnet, level, spec, chroma, loudness, silent}   every analysis (~10 ms)

const SPEC_COUNT = 24;
const FB_COUNT = 9;
// Through a microphone (a phone or laptop speaker, a room) there is almost nothing below ~80 Hz: the low
// bands start higher than on the Mac's clean digital tap, so the kick and bass are heard where they really are.
const FB_CENTERS = [90, 150, 250, 440, 880, 1760, 3520, 8000, 13000];
const GAPS = [0.105, 0.090, 0.075, 0.055];
const clamp01 = (x) => Math.min(1, Math.max(0, x));

// RBJ biquads, transposed direct form II.
class Biquad {
  constructor(b0, b1, b2, a1, a2) { this.b0 = b0; this.b1 = b1; this.b2 = b2; this.a1 = a1; this.a2 = a2; this.z1 = 0; this.z2 = 0; }
  run(x) {
    const y = this.b0 * x + this.z1;
    this.z1 = this.b1 * x - this.a1 * y + this.z2;
    this.z2 = this.b2 * x - this.a2 * y;
    return y;
  }
  static bandpass(f, q, rate) {
    const w = 2 * Math.PI * f / rate, alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha;
    return new Biquad(alpha / a0, 0, -alpha / a0, -2 * Math.cos(w) / a0, (1 - alpha) / a0);
  }
  static lowpass(f, q, rate) {
    const w = 2 * Math.PI * f / rate, alpha = Math.sin(w) / (2 * q), a0 = 1 + alpha, c = Math.cos(w);
    return new Biquad((1 - c) / 2 / a0, (1 - c) / a0, (1 - c) / 2 / a0, -2 * c / a0, (1 - alpha) / a0);
  }
}

// Kick low-pass + band-passes, each with its own envelope follower.
class FilterBank {
  constructor(rate) {
    const coef = (s) => 1 - Math.exp(-1 / (s * rate));
    const nyquistSafe = rate * 0.45;
    this.filters = [Biquad.lowpass(170, 0.707, rate), Biquad.lowpass(170, 0.707, rate)];
    this.attack = [coef(0.003)];
    this.release = [coef(0.120)];
    FB_CENTERS.forEach((f, i) => {
      this.filters.push(Biquad.bandpass(Math.min(f, nyquistSafe), 1.1, rate));
      const t = i / (FB_COUNT - 1);
      this.attack.push(coef(0.006 - 0.0045 * t));
      this.release.push(coef(0.150 - 0.085 * t));
    });
    this.env = new Float64Array(FB_COUNT + 1);
  }
  push(x) {
    const k = this.filters[1].run(this.filters[0].run(x));
    const env = this.env;
    const a0 = Math.abs(k);
    env[0] += (a0 - env[0]) * (a0 > env[0] ? this.attack[0] : this.release[0]);
    for (let b = 0; b < FB_COUNT; b++) {
      const a = Math.abs(this.filters[b + 2].run(x));
      const i = b + 1;
      env[i] += (a - env[i]) * (a > env[i] ? this.attack[i] : this.release[i]);
    }
  }
}

// Near-zero-latency transient detector over the whole spectrum.
class FastOnsets {
  static hop = 64;
  static lookback = 8;
  static voiceOf = [0, 1, 1, 1, 2, 2, 2, 3, 3, 3];
  constructor(rate) {
    this.minRise = [0.50, 0.45, 0.45, 0.45, 0.50, 0.50, 0.50, 0.50, 0.55, 0.55];
    this.floor = [0.010, 0.008, 0.008, 0.006, 0.004, 0.004, 0.003, 0.003, 0.002, 0.002];
    this.logHist = Array.from({ length: 10 }, () => new Float64Array(8).fill(-12));
    this.linHist = Array.from({ length: 10 }, () => new Float64Array(8));
    this.pos = 0;
    this.mean = new Float64Array(10).fill(0.05);
    this.dev = new Float64Array(10).fill(0.05);
    this.peak = new Float64Array(10).fill(0.01);
    this.armed = new Array(10).fill(true);
    this.last = [-1e9, -1e9, -1e9, -1e9];
    this.holdSamples = Math.floor(0.015 * rate);
    this.gapSamples = GAPS.map((g) => Math.floor(g * rate));
    this.peakDecay = Math.exp(-FastOnsets.hop / (rate * 3));
    this.held = [];
    this.lastKickAt = -1e9;
  }
  update(env, sampleCount, emit) {
    const best = [0, 0, 0, 0], gained = [0, 0, 0, 0];
    for (let b = 0; b < 10; b++) {
      const e = env[b];
      const v = FastOnsets.voiceOf[b];
      const l = Math.log(e + 1e-5);
      const rise = l - this.logHist[b][this.pos];
      this.logHist[b][this.pos] = l;
      gained[v] += Math.max(0, e - this.linHist[b][this.pos]);
      this.linHist[b][this.pos] = e;
      this.peak[b] = Math.max(e, this.peak[b] * this.peakDecay);
      const r = Math.max(0, rise);
      this.mean[b] += (r - this.mean[b]) * 0.004;
      this.dev[b] += (Math.abs(r - this.mean[b]) - this.dev[b]) * 0.004;
      const threshold = Math.max(this.minRise[b], this.mean[b] + 2.5 * this.dev[b]);
      if (this.armed[b] && rise > threshold && e > this.floor[b] && e > 0.08 * this.peak[b]) {
        const strength = clamp01(0.2 + 0.45 * Math.log(rise / threshold) + 0.35 * Math.sqrt(e / Math.max(this.peak[b], 1e-6)));
        best[v] = Math.max(best[v], strength);
        this.armed[b] = false;
      }
      if (rise < threshold * 0.4) this.armed[b] = true;
    }
    this.pos = (this.pos + 1) % FastOnsets.lookback;

    if (best[3] > 0 && gained[3] < 0.5 * gained[2]) best[3] = 0;
    if (best[2] > 0 && gained[2] < 0.5 * gained[0]) best[2] = 0;

    if (best[0] > 0 && sampleCount - this.last[0] >= this.gapSamples[0]) {
      this.last[0] = sampleCount;
      this.lastKickAt = sampleCount;
      this.held = this.held.filter((h) => h.strength >= 0.85);
      emit(0, best[0]);
    }
    if (best[1] > 0 && sampleCount - this.last[1] >= this.gapSamples[1]) {
      this.last[1] = sampleCount;
      emit(1, best[1]);
    }
    for (let v = 2; v <= 3; v++) {
      if (best[v] > 0 && sampleCount - this.last[v] >= this.gapSamples[v]) {
        this.last[v] = sampleCount;
        if (!(sampleCount - this.lastKickAt < this.holdSamples && best[v] < 0.85)) {
          this.held.push({ voice: v, at: sampleCount, strength: best[v] });
        }
      }
    }
    if (this.held.length) {
      for (const h of this.held) if (sampleCount - h.at >= this.holdSamples) emit(h.voice, h.strength);
      this.held = this.held.filter((h) => sampleCount - h.at < this.holdSamples);
    }
  }
}

// Hann 2048, FFT every 10 ms, 12 log bands 40 Hz - 12 kHz in four voices.
class BeatAnalyzer {
  constructor(rate, onEvent, onFrame) {
    const n = 2048;
    this.n = n;
    this.rate = rate;
    this.onEvent = onEvent;
    this.onFrame = onFrame;
    this.bank = new FilterBank(rate);
    this.fast = new FastOnsets(rate);
    this.bankCount = 0;
    this.hop = Math.max(80, Math.floor(rate / 100));
    this.msAttack = 1 - Math.exp(-1 / (rate * 0.3));
    this.msRelease = 1 - Math.exp(-1 / (rate * 3.0));
    this.gainGlide = 1 - Math.exp(-1 / (rate * 0.05));
    this.meanSquare = 1e-8;
    this.normGain = 1;
    this.rawSilent = true;
    // A microphone is never digitally silent: learn the room's noise floor, so the auto gain doesn't
    // turn room noise into beats. (The Mac tap was a clean digital signal.)
    this.shortMS = 1e-8;
    this.noiseFloor = 1e-3;
    this.floorRise = Math.exp(Math.log(1.4125) / (rate * 20));  // +3 dB per 20 s at most
    this.shortCoef = 1 - Math.exp(-1 / (rate * 0.4));

    this.ring = new Float64Array(n);
    this.head = 0; this.filled = 0; this.since = 0; this.sampleCount = 0;
    this.re = new Float64Array(n);
    this.im = new Float64Array(n);
    this.hann = new Float64Array(n);
    for (let i = 0; i < n; i++) this.hann[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1));
    this.cosT = new Float64Array(n / 2); this.sinT = new Float64Array(n / 2);
    for (let i = 0; i < n / 2; i++) { this.cosT[i] = Math.cos(2 * Math.PI * i / n); this.sinT[i] = Math.sin(2 * Math.PI * i / n); }
    this.bitrev = new Int32Array(n);
    const bits = Math.round(Math.log2(n));
    for (let i = 0; i < n; i++) { let x = i, r = 0; for (let b = 0; b < bits; b++) { r = (r << 1) | (x & 1); x >>= 1; } this.bitrev[i] = r; }
    this.binBand = new Int32Array(n / 2).fill(-1);
    this.specBin = new Int32Array(n / 2).fill(-1);
    this.binPitch = new Int32Array(n / 2).fill(-1);
    const specLo = 45, specHi = 14000;
    for (let i = 0; i < n / 2; i++) {
      const hz = i * rate / n;
      if (hz >= 70 && hz <= 12000) this.binBand[i] = Math.min(11, Math.floor(12 * Math.log(hz / 70) / Math.log(12000 / 70)));
      if (hz >= specLo && hz <= specHi) this.specBin[i] = Math.min(SPEC_COUNT - 1, Math.floor(SPEC_COUNT * Math.log(hz / specLo) / Math.log(specHi / specLo)));
      if (hz >= 200 && hz <= 2500) { const midi = Math.round(12 * Math.log2(hz / 440) + 69); this.binPitch[i] = ((midi % 12) + 12) % 12; }
    }
    this.chroma = new Float64Array(12);
    this.previousBands = new Float64Array(12);
    this.energy = new Float64Array(12);
    this.bandMean = new Float64Array(4);
    this.bandDev = new Float64Array(4);
    this.bandPeak = new Float64Array(4);
    this.bandEnvelope = new Float64Array(4);
    this.bandPrev = new Float64Array(4);
    this.groupFlux = new Float64Array(4);
    this.groupPower = new Float64Array(4);
    this.voiceSample = [0, 0, 0, 0];
    this.pressure = 0; this.magnet = 0; this.fastLevel = 0; this.slowLevel = 0;
    this.primed = false;
    this.specEnergy = new Float64Array(SPEC_COUNT);
    this.specPeak = new Float64Array(SPEC_COUNT).fill(-60);
    this.spec = new Float64Array(SPEC_COUNT);
    this.lastEmit = [-1e9, -1e9, -1e9, -1e9];
    this.frameChroma = new Float64Array(12);
  }

  emit(kind, strength) {
    const gap = Math.floor(this.rate * GAPS[kind] * 0.8);
    if (this.rawSilent || this.sampleCount - this.lastEmit[kind] < gap) return;
    this.lastEmit[kind] = this.sampleCount;
    this.onEvent(kind, strength);
  }

  push(x) {
    const sq = x * x;
    this.meanSquare += (sq - this.meanSquare) * (sq > this.meanSquare ? this.msAttack : this.msRelease);
    this.shortMS += (sq - this.shortMS) * this.shortCoef;
    const st = Math.sqrt(this.shortMS);
    if (st < this.noiseFloor) this.noiseFloor = Math.max(2e-4, st); else this.noiseFloor *= this.floorRise;
    const loud = Math.sqrt(this.meanSquare);
    // silent: below -60 dBFS, or within ~8 dB of the room's own noise (capped at -40 dBFS, so steady music
    // never counts as "the room")
    // silent: below -70 dBFS, or within ~6 dB of the room's own noise. The room's part is capped at -54 dBFS:
    // a raw phone microphone (no automatic gain) hears music in the room quietly, often below -40 dBFS.
    this.rawSilent = loud < Math.max(3e-4, Math.min(0.002, this.noiseFloor * 2));
    if (!this.rawSilent) {
      const target = Math.min(120, Math.max(0.05, 0.12 / loud));
      this.normGain += (target - this.normGain) * this.gainGlide;
    }
    const v = Math.max(-4, Math.min(4, x * this.normGain));
    this.bank.push(v);
    if (++this.bankCount >= FastOnsets.hop) {
      this.bankCount = 0;
      this.fast.update(this.bank.env, this.sampleCount, (k, s) => this.emit(k, s));
    }
    const n = this.n;
    this.ring[this.head] = v;
    this.head = (this.head + 1) & (n - 1);
    this.filled = Math.min(n, this.filled + 1);
    this.sampleCount++;
    this.since++;
    if (this.since < this.hop || this.filled < n) return;
    this.since = 0;
    this.analyze();
  }

  fft() {
    const n = this.n, re = this.re, im = this.im, br = this.bitrev, cosT = this.cosT, sinT = this.sinT;
    for (let i = 0; i < n; i++) {
      const j = br[i];
      if (j > i) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
    }
    for (let size = 2; size <= n; size <<= 1) {
      const half = size >> 1, step = n / size;
      for (let start = 0; start < n; start += size) {
        let k = 0;
        for (let j = start; j < start + half; j++) {
          const wr = cosT[k], wi = -sinT[k];
          const tr = re[j + half] * wr - im[j + half] * wi;
          const ti = re[j + half] * wi + im[j + half] * wr;
          re[j + half] = re[j] - tr; im[j + half] = im[j] - ti;
          re[j] += tr; im[j] += ti;
          k += step;
        }
      }
    }
  }

  analyze() {
    const n = this.n, re = this.re, im = this.im;
    let squares = 0;
    for (let i = 0; i < n; i++) {
      const s = this.ring[(this.head + i) & (n - 1)];
      squares += s * s;
      re[i] = s * this.hann[i];
      im[i] = 0;
    }
    const rms = Math.sqrt(squares / n);
    this.fft();

    const energy = this.energy, specEnergy = this.specEnergy;
    energy.fill(0); specEnergy.fill(0);
    for (let i = 1; i < n / 2; i++) {
      const p = re[i] * re[i] + im[i] * im[i];
      const b = this.binBand[i]; if (b >= 0) energy[b] += p;
      const s = this.specBin[i]; if (s >= 0) specEnergy[s] += p;
    }
    this.groupFlux.fill(0); this.groupPower.fill(0);
    for (let band = 0; band < 12; band++) {
      const voice = band < 3 ? 0 : band < 5 ? 1 : band < 8 ? 2 : 3;
      const amplitude = Math.sqrt(energy[band]) * 4 / n;
      const compressed = Math.log(1 + amplitude * 120);
      this.groupFlux[voice] += Math.max(0, compressed - this.previousBands[band]);
      this.groupPower[voice] += amplitude * amplitude;
      this.previousBands[band] = compressed;
    }
    for (let b = 0; b < SPEC_COUNT; b++) {
      const amp = Math.sqrt(specEnergy[b]) * 4 / n;
      const db = 20 * Math.log10(amp + 1e-7);
      let target = 0;
      if (rms > 0.0015 && !this.rawSilent) {
        this.specPeak[b] = Math.max(db, this.specPeak[b] - 0.04);
        target = clamp01((db - (this.specPeak[b] - 34)) / 34);
        target *= target;
      }
      this.spec[b] += (target - this.spec[b]) * (target > this.spec[b] ? 0.6 : 0.14);
    }

    const raw = this.rawSilent ? 0 : Math.pow(clamp01((rms - 0.0015) / 0.24), 0.65);
    if (!this.primed) {
      this.fastLevel = rms; this.slowLevel = rms;
      for (let v = 0; v < 4; v++) { this.bandPrev[v] = Math.sqrt(this.groupPower[v]); this.bandPeak[v] = this.bandPrev[v]; this.bandDev[v] = 0.018; }
      this.primed = true;
      return;
    }
    this.fastLevel += (rms - this.fastLevel) * (rms > this.fastLevel ? 0.60 : 0.32);
    this.slowLevel += (rms - this.slowLevel) * 0.012;
    const drop = clamp01((this.slowLevel - this.fastLevel) / Math.max(0.008, this.slowLevel) * 2.0);
    this.pressure += (raw - this.pressure) * (raw > this.pressure ? 0.62 : 0.22);

    let activity = 0, accent = 0;
    const floors = [0.0028, 0.0022, 0.0017, 0.0012];
    for (let v = 0; v < 4; v++) {
      const amp = Math.sqrt(this.groupPower[v]);
      this.bandPeak[v] = Math.max(amp, Math.max(0.007, this.bandPeak[v] * 0.997));
      const relative = clamp01(amp / Math.max(0.012, this.bandPeak[v]));
      const flux = this.groupFlux[v] / (v === 1 ? 2 : v === 3 ? 4 : 3);
      const rise = Math.max(0, Math.log(1 + amp * 100) - Math.log(1 + this.bandPrev[v] * 100));
      const score = 0.72 * flux + 0.28 * rise;
      const threshold = Math.max(0.014, this.bandMean[v] + Math.max(0.012, this.bandDev[v] * 1.45));
      const floor = floors[v];
      const gapSamples = Math.floor(this.rate * GAPS[v]);
      const spaced = this.voiceSample[v] === 0 || this.sampleCount - this.voiceSample[v] >= gapSamples;
      const hit = !this.rawSilent && rms > 0.0025 && amp > floor && relative > 0.08 && score > threshold
        && amp >= this.bandPrev[v] * 0.96 && spaced;
      if (hit) {
        const ratio = score / threshold;
        const strength = clamp01(0.18 + 0.43 * Math.log(Math.max(1, ratio)) + 0.30 * Math.sqrt(relative));
        this.voiceSample[v] = this.sampleCount;
        accent = Math.max(accent, strength);
        this.emit(v, strength);
      }
      const target = (!this.rawSilent && amp > floor) ? Math.pow(relative, 0.8) * clamp01((amp - floor) / Math.max(floor, 0.004)) : 0;
      this.bandEnvelope[v] += (target - this.bandEnvelope[v]) * (target > this.bandEnvelope[v] ? 0.72 : 0.12);
      activity = Math.max(activity, this.bandEnvelope[v]);
      this.bandMean[v] += (score - this.bandMean[v]) * 0.025;
      this.bandDev[v] += (Math.abs(score - this.bandMean[v]) - this.bandDev[v]) * 0.035;
      this.bandPrev[v] = amp;
    }
    const gapPull = Math.max(drop, 0.75 * (1 - activity)) * (1 - 0.8 * accent);
    const targetPull = clamp01(gapPull + ((rms < 0.0025 || this.rawSilent) ? 0.5 : 0));
    this.magnet += (targetPull - this.magnet) * (targetPull > this.magnet ? 0.36 : 0.58);

    // The notes being played, folded into twelve pitch classes over ~6 s (to find the song's key).
    if (rms > 0.002 && !this.rawSilent) {
      const fc = this.frameChroma; fc.fill(0);
      let total = 0;
      for (let i = 2; i < n / 2 - 1; i++) {
        const pc = this.binPitch[i];
        if (pc < 0) continue;
        const p = re[i] * re[i] + im[i] * im[i];
        const pl = re[i - 1] * re[i - 1] + im[i - 1] * im[i - 1];
        const pr = re[i + 1] * re[i + 1] + im[i + 1] * im[i + 1];
        if (!(p > pl && p >= pr)) continue;
        const m = Math.sqrt(p);
        fc[pc] += m; total += m;
      }
      if (total > 0) for (let c = 0; c < 12; c++) this.chroma[c] += (fc[c] / total - this.chroma[c]) * 0.0017;
    }

    this.onFrame({
      env: Array.from(this.bandEnvelope),
      magnet: this.magnet,
      level: this.pressure,
      spec: Array.from(this.spec),
      chroma: Array.from(this.chroma),
      loudness: this.rawSilent ? 0 : Math.sqrt(this.meanSquare),
      inputDb: 20 * Math.log10(Math.sqrt(this.shortMS) + 1e-9),
      floorDb: 20 * Math.log10(this.noiseFloor + 1e-9),
      silent: this.rawSilent,
    });
  }
}

class AnalyzerProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.frame = null;
    this.analyzer = new BeatAnalyzer(sampleRate,
      (kind, strength) => this.port.postMessage({ type: 'beat', kind, strength }),
      (f) => { this.frame = f; });
    this.countdown = 0;
  }
  process(inputs) {
    const input = inputs[0];
    const ch = input && input[0];
    if (ch) {
      const a = this.analyzer;
      for (let i = 0; i < ch.length; i++) a.push(ch[i]);
    }
    // frames at ~60 per second are plenty for the main thread
    this.countdown -= 128;
    if (this.countdown <= 0 && this.frame) {
      this.countdown = sampleRate / 60;
      this.port.postMessage({ type: 'frame', ...this.frame });
    }
    return true;
  }
}

registerProcessor('docktave-analyzer', AnalyzerProcessor);

// ---------------------------------------------------------------------------------------------
// The player: plays decoded radio audio handed over from the page (the page fetches and decodes the
// stream itself, because Safari gives Web Audio nothing from a live stream played by an <audio> element).
// A small jitter buffer: it starts when `target` seconds are queued, and goes quiet (and refills) if the
// network falls behind.
class PlayerProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.q = [];
    this.off = 0;
    this.buffered = 0;
    this.started = false;
    this.target = Math.round(sampleRate * 2.0);
    this.maxQueued = Math.round(sampleRate * 6);
    this.report = 0;
    this.port.onmessage = (e) => {
      const d = e.data;
      if (d.type === 'pcm') {
        this.q.push([d.l, d.r]);
        this.buffered += d.l.length;
        // far behind (a stall that came back in a burst): drop the oldest, stay close to live
        while (this.buffered > this.maxQueued && this.q.length > 1) {
          const [l] = this.q.shift();
          this.buffered -= l.length - this.off;
          this.off = 0;
        }
      } else if (d.type === 'flush') {
        this.q = []; this.off = 0; this.buffered = 0; this.started = false;
      } else if (d.type === 'target') {
        this.target = Math.round(sampleRate * d.seconds);
      }
    };
  }
  process(inputs, outputs) {
    const out = outputs[0];
    const L = out[0], R = out[1] || out[0];
    const n = L.length;
    if (!this.started) {
      if (this.buffered >= this.target) { this.started = true; this.port.postMessage({ type: 'playing' }); }
      else { L.fill(0); R.fill(0); return true; }
    }
    let i = 0;
    while (i < n && this.q.length) {
      const [l, r] = this.q[0];
      const take = Math.min(n - i, l.length - this.off);
      L.set(l.subarray(this.off, this.off + take), i);
      R.set(r.subarray(this.off, this.off + take), i);
      i += take; this.off += take; this.buffered -= take;
      if (this.off >= l.length) { this.q.shift(); this.off = 0; }
    }
    if (i < n) {
      L.fill(0, i); R.fill(0, i);
      this.started = false;
      this.port.postMessage({ type: 'buffering' });
    }
    if ((this.report += n) >= sampleRate / 2) {
      this.report = 0;
      this.port.postMessage({ type: 'level', seconds: this.buffered / sampleRate });
    }
    return true;
  }
}

registerProcessor('docktave-player', PlayerProcessor);
