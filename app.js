// Docktave Web: a glass Dock whose icons dance to the music the phone hears, and play as a piano.
// The physics is Docktave 1.59's (Taeem 5.138's music physics, made tighter), ported from Swift.

import { FluidView } from './fluid.js';
import { Piano, KeyFinder } from './piano.js';
import { ICONS } from './icons.js';

export const VERSION = '0.2';

// ---- Tuning values (Docktave 1.59's Physics, in points; scaled to the phone's height by S) ----
const Physics = {
  gravity: 6000,
  restitution: 0.38,
  restSpeed: 130,
  step: 1 / 240,
  impulse: [706, 470, 394, 176],          // kick, bass, snare, hat
  voiceWeight: [0.91, 0.69, 0.69, 0.69],
  maxPeak: 360,
  dynamicsMin: 0.8,
  dynamicsMax: 1.3,
  maxLimitHeight: 550,
  topMargin: 20,
  pullStrength: 0.82,                      // gaps in the music make gravity up to 1.82x (the magnet)
  warmupSeconds: 0.35,
  tasteJitter: 0.20,
  weightJitter: 0.10,
  squashStiffness: 1400,
  squashDamping: 0.32,
  impactSquash: 0.00009,
  maxStretch: 0.09,
  ejectDelay: 0.40,
  ejectHeight: 80,
  shadowAlpha: 0.42,
  keyPeak: 460,
};
const MAC_CEILING = 840;      // a typical Mac's room above the Dock, in points: the phone's is scaled to it

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { const t = clamp01(x); return t * t * (3 - 2 * t); };
const now = () => performance.now() / 1000;

// ---- Groove: the song's pulse, learnt from its kicks (only weighs hits, never invents them) ----
class GrooveLock {
  constructor() { this.kicks = []; this.anchor = 0; this.period = 0; this.confidence = 0; }
  kick(t) {
    const last = this.kicks[this.kicks.length - 1];
    if (last !== undefined && t - last < 0.2) return;
    this.kicks.push(t);
    if (this.kicks.length > 16) this.kicks.shift();
    this.anchor = t;
    if (this.kicks.length < 5) { this.confidence = 0; return; }
    const iois = [];
    for (let i = 1; i < this.kicks.length; i++) {
      let d = this.kicks[i] - this.kicks[i - 1];
      while (d > 0.75) d /= 2;
      while (d < 0.33) d *= 2;
      iois.push(d);
    }
    const p = [...iois].sort((a, b) => a - b)[Math.floor(iois.length / 2)];
    this.period = p;
    this.confidence = iois.filter((d) => Math.abs(d - p) < 0.08 * p).length / iois.length;
  }
  onGrid(t, subdivision) {
    if (!(this.confidence > 0.6 && this.period > 0 && t - this.anchor < 4 * this.period)) return null;
    const step = this.period / subdivision;
    const phase = (t - this.anchor) / step;
    return Math.abs(phase - Math.round(phase)) * step < 0.035;
  }
}

// ---- A tile: one icon on the Dock ----
class Tile {
  constructor(index, icon) {
    this.index = index;
    this.seed = index * 13 + 5;
    const seed = this.seed;
    this.gain = 0.91 + 0.18 * ((seed * 7 + 3) % 11) / 10;
    const hash = (k) => ((seed * 7919 + k * 104729 + 13) % 1000) / 999 * 2 - 1;
    this.taste = [0, 1, 2, 3].map((k) => 1 + Physics.tasteJitter * hash(k + 1));
    this.weight = 1 + Physics.weightJitter * hash(9);
    this.rest = 0.012 * (seed % 5);
    this.landings = 0;
    this.y = 0; this.vy = 0;
    this.squash = 0; this.squashV = 0;
    this.hold = 0; this.holdSince = 0; this.holdBase = 0;
    this.ejectAt = null;
    this.x = 0;
    this.ceiling = 400;

    this.shadow = document.createElement('div');
    this.shadow.className = 'shadow';
    this.el = document.createElement('div');
    this.el.className = 'icon';
    const img = document.createElement('img');
    img.src = icon.url;
    img.alt = '';
    img.draggable = false;
    this.el.appendChild(img);
  }
}

// ---- The app ----
const els = {
  stage: document.getElementById('stage'),
  glass: document.getElementById('glass'),
  liquid: document.getElementById('liquid'),
  icons: document.getElementById('icons'),
  shadows: document.getElementById('shadows'),
  start: document.getElementById('start'),
  startButton: document.getElementById('startButton'),
  hint: document.getElementById('hint'),
  keyLabel: document.getElementById('keyLabel'),
  micDot: document.getElementById('micDot'),
  sound: document.getElementById('sound'),
  soundName: document.getElementById('soundName'),
  safe: document.getElementById('safeProbe'),
  tip: document.getElementById('tip'),
  diag: document.getElementById('diag'),
  keyPill: document.getElementById('keyPill'),
  pulse: document.getElementById('pulse'),
};

const fluid = new FluidView(els.liquid);
let tiles = [];
let geo = null;           // layout
let S = 1;                // physics scale (phone height vs a Mac's)
let running = false;
let ctx = null, piano = null, micOn = false;

// audio state
const silentFrame = { env: [0, 0, 0, 0], magnet: 1, level: 0, spec: new Array(24).fill(0), chroma: new Array(12).fill(0) };
let frame = silentFrame, frameAt = -1;
const queue = [];
const pending = [0, 0, 0, 0];
const groove = new GrooveLock();
let audioAge = 0, pull = 1, levelFast = 0, levelSlow = 0, accumulator = 0;
let lastBeatAt = -10;
let key = null, keyNotes = KeyFinder.notes(0, false, 12), lastKeyLook = 0;

// touches: pointerId -> tile
const touches = new Map();

// ---------------------------------------------------------------- layout

function layout() {
  const W = window.innerWidth, H = window.innerHeight;
  const cs = getComputedStyle(els.safe);
  const safeB = parseFloat(cs.paddingBottom) || 0, safeT = parseFloat(cs.paddingTop) || 0;
  const landscape = W > H;
  const margin = 12;
  const count = Math.max(5, Math.min(landscape ? 12 : 8, Math.floor((W - 2 * margin) / 56)));
  const cell = Math.min(80, (W - 2 * margin) / (count + 0.35));
  const pad = cell * 0.16;
  const icon = cell * 0.84;
  const glassW = count * cell + 2 * pad;
  const glassH = cell + pad * 0.9;
  const glassLeft = (W - glassW) / 2;
  const glassBottom = safeB + (landscape ? 8 : 10);
  const restBottom = glassBottom + (glassH - icon) / 2;
  const hudBottom = safeT + 64;
  const ceiling = Math.max(120, H - restBottom - icon - Physics.topMargin - hudBottom);
  S = Math.min(1.15, Math.max(0.4, ceiling / MAC_CEILING));
  geo = { W, H, count, cell, pad, icon, glassW, glassH, glassLeft, glassBottom, restBottom, ceiling,
          radius: glassH * 0.36 };

  const g = els.glass.style;
  g.left = `${glassLeft}px`; g.bottom = `${glassBottom}px`;
  g.width = `${glassW}px`; g.height = `${glassH}px`;
  g.borderRadius = `${geo.radius}px`;
  fluid.resize(glassW, glassH, geo.radius);

  if (tiles.length !== count) {
    for (const t of tiles) { t.el.remove(); t.shadow.remove(); }
    tiles = Array.from({ length: count }, (_, i) => new Tile(i, ICONS[i % ICONS.length]));
    for (const t of tiles) { els.shadows.appendChild(t.shadow); els.icons.appendChild(t.el); }
    keyNotes = KeyFinder.notes(key ? key.tonic : 0, key ? key.minor : false, count);
  }
  tiles.forEach((t, i) => {
    t.x = glassLeft + pad + cell * (i + 0.5);
    t.ceiling = ceiling;
    for (const e of [t.el, t.shadow]) {
      e.style.left = `${t.x - icon / 2}px`;
      e.style.bottom = `${restBottom}px`;
      e.style.width = `${icon}px`;
      e.style.height = `${icon}px`;
      e.style.borderRadius = `${icon * 0.22}px`;
    }
  });
}

/// How far an icon is from the middle of the Dock: 0 = centre, 1 = end.
function spread(t) {
  const half = Math.max(1, geo.glassW / 2);
  return clamp01(Math.abs(t.x - (geo.glassLeft + geo.glassW / 2)) / half);
}

/// Each icon's taste per instrument: bass in the middle, hats at the ends, snare in the ring between,
/// the kick for everyone. Times its personal ±20%.
function taste(t) {
  const u = spread(t);
  const ring = Math.exp(-(((u - 0.5) / 0.3) ** 2));
  const base = [1.05 - 0.2 * u, 1.3 - 0.8 * u, 0.75 + 0.55 * ring, 0.45 + 1.1 * u];
  return base.map((b, i) => b * t.taste[i]);
}

// ---------------------------------------------------------------- physics

function stepPhysics(t0, dt) {
  const sound = t0 - frameAt < 0.15 ? frame : silentFrame;

  // held icons keep the liquid welling up under them
  for (const t of tiles) {
    if (t.hold > 0 && t0 - t.holdSince > 0.12) {
      fluid.sustain((t.x - geo.glassLeft) / geo.glassW, smooth((t0 - t.holdSince) / 1.2), dt);
    }
  }
  // the song's key, every two seconds
  if (t0 - lastKeyLook > 2) {
    lastKeyLook = t0;
    const k = KeyFinder.find(sound.chroma);
    if (k && (!key || k.tonic !== key.tonic || k.minor !== key.minor)) {
      key = k;
      keyNotes = KeyFinder.notes(k.tonic, k.minor, tiles.length);
    }
    updateHud();
  }
  // beats
  while (queue.length) {
    const e = queue.shift();
    let strength = e.strength;
    const on = groove.onGrid(e.t, e.kind === 3 ? 4 : 2);
    if (on !== null) strength *= on ? 1.12 : (strength < 0.4 ? 0.6 : 0.9);
    if (e.kind === 0 && e.strength > 0.25) groove.kick(e.t);
    strength = Math.min(1, strength);
    pending[e.kind] = Math.max(pending[e.kind], strength);
    fluid.hit(e.kind, strength);
  }
  audioAge = Math.min(Physics.warmupSeconds, Math.max(0, audioAge + (sound.level > 0.015 ? dt : -2 * dt)));
  pull += (sound.magnet - pull) * (1 - Math.exp(-dt * (sound.magnet > pull ? 19 : 26)));
  levelFast += (sound.level - levelFast) * (1 - Math.exp(-dt / 0.3));
  levelSlow += (sound.level - levelSlow) * (1 - Math.exp(-dt / 6));

  const g = Physics.gravity * S;
  const warmup = smooth(audioAge / Physics.warmupSeconds);
  const env = sound.env;
  const phrase = clamp01(0.62 * env[0] + 0.38 * env[1]);
  const pullTerm = Physics.pullStrength * pull * (1 - 0.65 * phrase);
  const sharedGravity = g * (1 + pullTerm - 0.10 * phrase * warmup);
  const bounce = Physics.restitution;
  const stepT = Physics.step;
  const omega = Math.sqrt(Physics.squashStiffness);
  const tastes = tiles.map(taste);
  const dynamics = Math.min(Physics.dynamicsMax, Math.max(Physics.dynamicsMin, 1 + 0.5 * (levelFast / Math.max(0.04, levelSlow) - 1)));
  const restSpeed = Physics.restSpeed * S;
  const hearsSound = sound.level > 0.015 || t0 - lastBeatAt < 0.6;

  accumulator += dt;
  while (accumulator >= stepT) {
    accumulator -= stepT;
    const beat = [0, 0, 0, 0];
    for (let v = 0; v < 4; v++) { beat[v] = pending[v] * warmup * Physics.voiceWeight[v]; pending[v] = 0; }

    tiles.forEach((t, i) => {
      if (t.ejectAt !== null) {
        if (t0 < t.ejectAt) { t.y = 0; t.vy = 0; return; }
        t.ejectAt = null;
        if (!hearsSound) return;
        const sp = ((t.seed * 53 + 7) % 10) / 10;
        const h = Physics.ejectHeight * S * (0.7 + 0.6 * sp) * t.gain;
        t.vy = Math.sqrt(2 * g * t.weight * h);
        t.squash = 0.16; t.squashV = -6;
        return;
      }
      const w = tastes[i];
      const kick = beat[0] * w[0], bass = beat[1] * w[1], snare = beat[2] * w[2], hat = beat[3] * w[3];
      const accent = clamp01(Math.max(kick, 0.82 * bass) + 0.30 * snare + 0.12 * hat);
      const lowPush = Physics.impulse[0] * kick + Physics.impulse[1] * bass;
      const highPush = Physics.impulse[2] * snare + Physics.impulse[3] * hat;
      const impulse = (lowPush + highPush) * S * t.gain * dynamics;
      const gOwn = g * t.weight;
      const effectiveGravity = sharedGravity * t.weight;
      const ceiling = t.ceiling;
      const safeHeight = ceiling * 0.90;

      // a held icon that came down while still held rises again into its float
      if (t.hold > 0 && t.y <= 0 && t.vy <= 0 && t0 - t.holdSince > 0.12) t.vy = 70 * S;
      if (t.y <= 0 && t.vy <= 0) {
        t.y = 0; t.vy = 0;
        t.rest -= stepT;
        if (t.rest <= 0.035 && impulse > 20 * S && ceiling > 3) {
          const shaped = (14 + 330 * Math.pow(accent, 1.35) + 16 * hat) * dynamics * S;
          const peak = Math.min(safeHeight, Math.min(Physics.maxPeak * S, shaped * t.gain));
          t.vy = Math.sqrt(2 * gOwn * peak);
        }
      } else if (impulse > 8 * S && ceiling > 3) {
        const limit = Math.sqrt(2 * gOwn * Math.min(Physics.maxLimitHeight * S, Math.max(40 * S, ceiling)));
        const headroom = 1 - 0.72 * clamp01(Math.max(0, t.vy) / limit);
        const nearTop = smooth((t.y / Math.max(1, safeHeight) - 0.70) / 0.30);
        t.vy = Math.min(limit, t.vy + impulse * headroom * (1 - nearTop));
      }

      if (t.y > 0 || t.vy > 0) {
        // energy guard: the projected apex never passes the safe height
        if (t.vy > 0) t.vy = Math.min(t.vy, Math.sqrt(2 * gOwn * 0.90 * Math.max(0, safeHeight - t.y)));
        if (t.hold > 0) {
          // a tap first (a plain arc), then it eases into floating, bobbing softly, while the finger stays
          const age = t0 - t.holdSince;
          const b = smooth((age - 0.12) / 0.3);
          const grow = smooth(age / 1.2);
          const bob = 5 * S * Math.sin(age * 4.6 + t.seed);
          const target = Math.min(safeHeight * 0.85, t.holdBase * (0.7 + 0.5 * grow) + bob);
          const spring = 52 * (target - t.y) - 8 * t.vy;
          t.vy += ((1 - b) * -effectiveGravity + b * spring) * stepT;
        } else {
          t.vy -= effectiveGravity * stepT;
        }
        t.y += t.vy * stepT;
        if (t.y > ceiling) { t.y = ceiling; t.vy = -Math.abs(t.vy) * 0.18; }
        if (t.y <= 0) {
          t.y = 0;
          const impact = Math.abs(t.vy);
          if (impact > 150 * S) t.squashV += impact / S * Physics.impactSquash * omega;
          const rebound = Math.min(impact * bounce, Math.sqrt(2 * effectiveGravity * Math.min(16 * S, ceiling * 0.5)));
          t.vy = rebound >= restSpeed ? rebound : 0;
          if (t.vy === 0) {
            t.landings += 1;
            t.rest = 0.040 + 0.012 * ((t.seed * 3 + t.landings * 7) % 6);
          }
        }
      }

      // squash and stretch: a damped spring toward "stretched by speed" in flight, round at rest
      const airborne = t.y > 0.5;
      const target = airborne ? -Physics.maxStretch * clamp01(Math.abs(t.vy) / S / 2600) : 0;
      const accel = Physics.squashStiffness * (target - t.squash) - 2 * Physics.squashDamping * omega * t.squashV;
      t.squashV += accel * stepT;
      t.squash = Math.max(-0.15, Math.min(0.22, t.squash + t.squashV * stepT));
    });
  }
}

function render() {
  for (const t of tiles) {
    const sq = t.squash;
    t.el.style.transform = `translate3d(0, ${-t.y.toFixed(2)}px, 0) scale(${(1 + sq).toFixed(4)}, ${(1 - sq).toFixed(4)})`;
    t.shadow.style.opacity = (Physics.shadowAlpha * smooth(t.y / (24 * S))).toFixed(3);
  }
  const level = t0Level();
  els.pulse.style.opacity = (0.25 + 0.75 * level).toFixed(3);
  // the dot shows what the microphone hears
  if (micOn && now() - frameAt < 0.3 && frame.inputDb !== undefined) {
    const lit = clamp01((frame.inputDb + 70) / 45);
    els.micDot.style.transform = `scale(${(1 + 0.6 * lit).toFixed(3)})`;
    els.micDot.style.opacity = (0.45 + 0.55 * lit).toFixed(3);
  }
  if (++diagTick % 10 === 0) updateDiag();
}
let diagTick = 0;
function t0Level() { return Math.min(1, fluid.state.level * 1.4); }

// ---------------------------------------------------------------- the piano under the fingers

function tileAt(x, y) {
  const top = geo.H - (geo.glassBottom + geo.glassH) - 14;
  const bottom = geo.H - geo.glassBottom + 14;
  for (const t of tiles) {
    const half = geo.cell / 2;
    if (x < t.x - half || x >= t.x + half) continue;
    if (y >= top && y <= bottom) return t;                       // its place on the Dock
    const iconTop = geo.H - geo.restBottom - geo.icon - t.y;     // or the icon itself, in flight
    if (y >= iconTop - 8 && y <= iconTop + geo.icon + 8) return t;
  }
  return null;
}

function press(t, id) {
  const t0 = now();
  const note = keyNotes[t.index] ?? 60;
  if (piano) piano.noteOn(t.index, note, 0.85);
  fluid.note((t.x - geo.glassLeft) / geo.glassW, 0.8);
  // a tap from below, like a hammer on a string, never more than the music's own big jumps
  const vary = 0.92 + 0.16 * ((t.seed * 29) % 10) / 10;
  const h = Math.min(t.ceiling * 0.8, Physics.keyPeak * S * vary * t.gain);
  const kick = Math.sqrt(2 * Physics.gravity * S * t.weight * h);
  if (t.y <= 1 && t.vy <= 0) { t.vy = kick; t.squash = 0.14; t.squashV = -5; }
  else t.vy = Math.max(t.vy, 0) + 0.45 * kick;
  t.rest = 0;
  t.hold = 1;
  t.holdSince = t0;
  t.holdBase = h;
  t.ejectAt = null;
  t.el.classList.add('held');
  touches.set(id, t);
}

function release(id) {
  const t = touches.get(id);
  if (!t) return;
  touches.delete(id);
  // another finger may still hold the same icon
  for (const other of touches.values()) if (other === t) return;
  t.hold = 0;
  t.el.classList.remove('held');
  if (piano) piano.noteOff(t.index);
}

function onDown(e) {
  if (!running) return;
  const t = tileAt(e.clientX, e.clientY);
  if (!t) return;
  e.preventDefault();
  press(t, e.pointerId);
}
function onMove(e) {
  if (!running || !touches.has(e.pointerId)) return;
  // slide along the Dock: a glissando
  const t = tileAt(e.clientX, e.clientY);
  const current = touches.get(e.pointerId);
  if (t && t !== current) { release(e.pointerId); press(t, e.pointerId); }
}
function onUp(e) { release(e.pointerId); }

// ---------------------------------------------------------------- motion: tilt and shake

let motionSign = 1, invertedVotes = 0;
function onMotion(e) {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x === null) return;
  const angle = ((screen.orientation && screen.orientation.angle) ?? window.orientation ?? 0) * Math.PI / 180;
  const c = Math.cos(angle), s = Math.sin(angle);
  const rx = a.x * c + a.y * s, ry = -a.x * s + a.y * c;
  // The spec says an upright phone reads +9.8 along y. Some browsers have it the other way round:
  // if an upright phone reads strongly negative for a while, flip.
  if (Math.abs(ry) > 6 && Math.abs(a.z || 0) < 6) {
    invertedVotes += ry * motionSign < 0 ? 1 : -1;
    invertedVotes = Math.max(-30, Math.min(30, invertedVotes));
    if (invertedVotes >= 30) { motionSign = -motionSign; invertedVotes = 0; }
  }
  const gx = rx * motionSign;
  const j = e.acceleration || { x: 0, y: 0 };
  const jx = ((j.x || 0) * c + (j.y || 0) * s) * motionSign;
  const jy = (-(j.x || 0) * s + (j.y || 0) * c) * motionSign;
  // the reading points away from gravity: the ink slides the other way, downhill
  fluid.motion(-gx, 0, jx, jy);
}

// ---------------------------------------------------------------- screen wake lock

let wakeLock = null;
async function keepAwake() {
  try {
    if ('wakeLock' in navigator && document.visibilityState === 'visible') {
      wakeLock = await navigator.wakeLock.request('screen');
    }
  } catch (e) { /* not allowed now; tried again on the next visit */ }
}

// ---------------------------------------------------------------- microphone

let micStream = null, micSource = null, analyzerNode = null;

/// The order matters on iOS. Declaring "play and record" first, then taking the microphone, and only then
/// starting the audio engine, keeps the page from ever claiming the speaker as a music player (that is
/// what paused Apple Music): a recording session mixes with other apps' music.
function setSessionType() {
  try { if (navigator.audioSession) navigator.audioSession.type = 'play-and-record'; } catch (e) { /* older Safari */ }
}

async function openMic() {
  return navigator.mediaDevices.getUserMedia({
    audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 },
  });
}

function connectMic(stream) {
  if (micSource) { try { micSource.disconnect(); } catch (e) { /* gone */ } }
  micStream = stream;
  micSource = ctx.createMediaStreamSource(stream);
  micSource.connect(analyzerNode);
  const track = stream.getAudioTracks()[0];
  if (track) {
    track.addEventListener('ended', () => { micOn = false; updateHud(); });
    track.addEventListener('mute', () => updateHud());
    track.addEventListener('unmute', () => updateHud());
  }
  micOn = true;
}

/// Back from the background: iOS ends the microphone of a hidden page, so it is taken again.
async function reviveMic() {
  if (!ctx || !analyzerNode) return;
  const track = micStream && micStream.getAudioTracks()[0];
  if (track && track.readyState === 'live') return;
  try {
    setSessionType();
    connectMic(await openMic());
    showTip(true);
  } catch (e) { micOn = false; }
  updateHud();
}

async function startAudio() {
  setSessionType();
  let stream = null;
  try { stream = await openMic(); } catch (err) { console.warn('microphone', err); }
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  await ctx.resume();
  piano = new Piano(ctx);
  updateSound();
  if (stream) {
    try {
      await ctx.audioWorklet.addModule('analyzer-worklet.js');
      analyzerNode = new AudioWorkletNode(ctx, 'docktave-analyzer', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
      const mute = ctx.createGain();
      mute.gain.value = 0;
      analyzerNode.connect(mute).connect(ctx.destination);
      analyzerNode.port.onmessage = (m) => {
        const d = m.data;
        if (d.type === 'beat') { const t = now(); queue.push({ t, kind: d.kind, strength: d.strength }); lastBeatAt = t; beatCount[d.kind]++; }
        else if (d.type === 'frame') { frame = d; frameAt = now(); }
      };
      connectMic(stream);
    } catch (err) {
      console.warn('analyzer', err);
      micOn = false;
    }
  }
  if (navigator.audioSession) {
    navigator.audioSession.addEventListener('statechange', () => {
      if (navigator.audioSession.state !== 'interrupted' && ctx.state !== 'running') ctx.resume();
      updateHud();
    });
  }
  updateHud();
}

/// If the music stopped when the microphone opened: it can be resumed from Control Center, and
/// Docktave keeps listening. (Leaving for the Music app would hide the page, and iOS ends its microphone.)
let tipTimer = 0;
function showTip(again) {
  if (!micOn || !/iPhone|iPad|iPod/.test(navigator.userAgent)) return;
  els.tip.textContent = again
    ? 'Listening again. If the music paused, resume it from Control Center.'
    : 'Music paused? Swipe down to Control Center and press ▶︎. Docktave keeps listening.';
  els.tip.classList.add('show');
  clearTimeout(tipTimer);
  tipTimer = setTimeout(() => els.tip.classList.remove('show'), 9000);
}

// ---------------------------------------------------------------- HUD

let showDiag = false;
function updateHud() {
  const track = micStream && micStream.getAudioTracks()[0];
  const live = micOn && track && track.readyState === 'live' && !track.muted;
  els.micDot.className = live ? 'dot on' : 'dot off';
  if (!micOn) els.keyLabel.textContent = 'No microphone · tap the icons';
  else if (!live) els.keyLabel.textContent = 'Microphone paused';
  else els.keyLabel.textContent = key ? KeyFinder.name(key) : 'Listening…';
}
function updateDiag() {
  if (!showDiag) return;
  const f = frame, ok = now() - frameAt < 0.3;
  const track = micStream && micStream.getAudioTracks()[0];
  const sess = navigator.audioSession ? `${navigator.audioSession.type}/${navigator.audioSession.state}` : 'n/a';
  els.diag.textContent = [
    `mic ${ok && f.inputDb !== undefined ? f.inputDb.toFixed(0) : '–'} dB · room ${ok && f.floorDb !== undefined ? f.floorDb.toFixed(0) : '–'} dB · ${ok && f.silent ? 'quiet' : 'music'}`,
    `level ${(+(f.level || 0)).toFixed(2)} · magnet ${(+(f.magnet || 0)).toFixed(2)} · beats ${beatCount.join('/')}`,
    `track ${track ? track.readyState + (track.muted ? ' muted' : '') : 'none'} · audio ${ctx ? ctx.state : '–'} · session ${sess}`,
    `v${VERSION}`,
  ].join('\n');
}
const beatCount = [0, 0, 0, 0];
function updateSound() {
  if (piano) els.soundName.textContent = piano.sound.name;
}

// ---------------------------------------------------------------- loop

let lastT = now();
function loop() {
  const t0 = now();
  const dt = Math.min(1 / 20, Math.max(0, t0 - lastT));
  lastT = t0;
  if (running) stepPhysics(t0, dt);
  const sound = t0 - frameAt < 0.15 ? frame : silentFrame;
  fluid.update(dt, sound);
  render();
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- start

async function start() {
  els.startButton.disabled = true;
  // iOS asks for motion separately, and only from a tap
  try {
    if (typeof DeviceMotionEvent !== 'undefined' && typeof DeviceMotionEvent.requestPermission === 'function') {
      const r = await DeviceMotionEvent.requestPermission();
      if (r === 'granted') window.addEventListener('devicemotion', onMotion);
    } else {
      window.addEventListener('devicemotion', onMotion);
    }
  } catch (e) { /* no motion: the liquid just doesn't slosh */ }
  await startAudio();
  keepAwake();
  els.start.classList.add('gone');
  running = true;
  showTip(false);
  // the start: a wave rises through the liquid and ejects the icons into the dance
  fluid.sweepUp();
  const t0 = now();
  for (const t of tiles) t.ejectAt = t0 + Physics.ejectDelay + 0.02 * t.index;
}

els.startButton.addEventListener('click', start);
els.keyPill.addEventListener('click', () => {
  showDiag = !showDiag;
  els.diag.classList.toggle('show', showDiag);
  updateDiag();
});
els.sound.addEventListener('click', () => {
  if (!piano) return;
  const s = piano.step(1);
  fluid.colorWave(s.color);
  updateSound();
});
window.addEventListener('pointerdown', onDown, { passive: false });
window.addEventListener('pointermove', onMove);
window.addEventListener('pointerup', onUp);
window.addEventListener('pointercancel', onUp);
window.addEventListener('resize', layout);
window.addEventListener('orientationchange', () => setTimeout(layout, 200));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (running) { keepAwake(); reviveMic(); }
    if (ctx && ctx.state !== 'running') ctx.resume();
  } else {
    for (const id of [...touches.keys()]) release(id);
  }
});
document.addEventListener('contextmenu', (e) => e.preventDefault());

const standalone = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;
if (!standalone && /iPhone|iPad|iPod/.test(navigator.userAgent)) {
  els.hint.innerHTML = 'For full screen, without Safari’s bars: <b>Share → Add to Home Screen</b>, then open Docktave from the Home Screen.';
}

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

layout();
requestAnimationFrame(loop);

// for testing in a desktop browser
window.docktave = { get tiles() { return tiles; }, queue, fluid, get frame() { return frame; }, feed(f) { frame = f; frameAt = now(); },
  beat(kind, strength = 0.8) { const t = now(); queue.push({ t, kind, strength }); lastBeatAt = t; } };
