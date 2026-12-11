// Docktave Web: a glass Dock whose icons dance to the music the phone hears, and play as a piano.
// The physics is Docktave 1.59's (Taeem 5.138's music physics, made tighter), ported from Swift.

import { FluidView } from './fluid.js';
import { Piano, KeyFinder, SOUNDS } from './piano.js';
import { THEMES } from './themes.js';
import { World3D } from './world3d.js';
import { RadioStream, FilePlayer, STATIONS, GROUPS, GENRES, searchStations, nowPlaying } from './music.js';

export const VERSION = '0.8';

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
  constructor(index) {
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
    this.angle = (seed * 37) % 360;
    this.skin = -1;

    this.shadow = document.createElement('div');
    this.shadow.className = 'shadow';
    this.el = document.createElement('div');
    this.el.className = 'icon';
    this.img = document.createElement('img');
    this.img.alt = '';
    this.img.draggable = false;
    this.el.appendChild(this.img);
  }
}

// ---- The app ----
const $ = (id) => document.getElementById(id);
const els = {
  art: $('art'), liquid: $('liquid'), stage: $('stage'), glass: $('glass'), icons: $('icons'), shadows: $('shadows'),
  pane: $('pane'),
  panel: $('panel'), soundList: $('soundList'), volume: $('volume'),
  toast: $('toast'), safe: $('safeProbe'), diag: $('diag'),
  sourcePanel: $('sourcePanel'), stations: $('stations'), genres: $('genres'), fileList: $('fileList'),
  pickBtn: $('pickBtn'), diagToggle: $('diagToggle'), filePick: $('filePick'),
  radio: $('radio'), rDisplay: $('rDisplay'), rLed: $('rLed'), rName: $('rName'), rSub: $('rSub'), rFreq: $('rFreq'),
  rPlay: $('rPlay'), rPrev: $('rPrev'), rNext: $('rNext'), rScale: $('rScale'), rStrip: $('rStrip'), rDial: document.querySelector('.r-dial'),
  rMic: $('rMic'), rFiles: $('rFiles'), rScene: $('rScene'), rSound: $('rSound'),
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

// themes
let theme = 0;
try { theme = Math.min(THEMES.length - 1, Math.max(0, parseInt(localStorage.getItem('docktave.theme') || '0', 10) || 0)); } catch (e) { /* private */ }
const artLayers = THEMES.map((th) => { const d = document.createElement('div'); d.className = `layer art-${th.id}`; els.art.appendChild(d); return d; });
const skinLayers = THEMES.map((th) => { const d = document.createElement('div'); d.className = `skin skin-${th.id}`; els.glass.appendChild(d); return d; });
let trans = null;         // a theme change in progress (the glass pane)
// The realistic themes are 3D worlds, each on its own canvas in its scene layer (null: not 3D, or no WebGL2).
const worlds = THEMES.map((th, i) => {
  if (!th.is3D) return null;
  const c = document.createElement('canvas');
  c.className = 'scene3d';
  const w = new World3D(c, th.is3D);
  return w.ok ? w : null;
});
const is3D = (i) => !!worlds[i];
let builtFor = '';

// ---------------------------------------------------------------- layout

// ---- iOS Home Screen apps: the viewport that shrinks ----
// After a system sheet (the microphone and motion prompts, the keyboard), an iOS Home Screen web app can be
// left with a viewport ~59 px shorter than the screen, and a dead band at the bottom until it is quit.
// WebKit measures again when a full-height element is hidden and shown, so that is done, under a soft veil.
const iosStandalone = /iPhone|iPad|iPod/.test(navigator.userAgent) &&
  (window.matchMedia('(display-mode: standalone)').matches || navigator.standalone);
const maxVH = {};
function orientationKey() { return window.innerWidth > window.innerHeight ? 'land' : 'port'; }
function noteHeight() {
  const k = orientationKey();
  maxVH[k] = Math.max(maxVH[k] || 0, window.innerHeight);
}
function viewportShrunk() {
  noteHeight();
  return iosStandalone && (maxVH[orientationKey()] || 0) - window.innerHeight > 4;
}
let fixing = false;
async function restoreViewport(veiled = true) {
  if (fixing || !viewportShrunk()) return;
  fixing = true;
  const veil = document.getElementById('veil');
  if (veiled) { veil.classList.add('on'); await new Promise((r) => setTimeout(r, 200)); }
  document.body.style.display = 'none';
  void document.body.offsetHeight;          // a synchronous re-layout: WebKit measures the viewport again
  document.body.style.display = '';
  await new Promise((r) => setTimeout(r, 120));
  layout();
  if (veiled) veil.classList.remove('on');
  fixing = false;
}

function layout() {
  noteHeight();
  // The window's own measures (innerHeight, visualViewport). Not the document's height: in an iOS Home Screen
  // app that one stays a status bar short (793 on an 852 pt screen) while the window has the whole screen.
  const vv = window.visualViewport ? window.visualViewport.height : Infinity;
  const W = window.innerWidth;
  const H = Math.min(window.innerHeight, vv > 100 ? vv : Infinity);
  // The scene, the liquid and the glass pane are painted down to the real bottom of the screen. iOS may give
  // a Home Screen app a viewport one status bar shorter than the screen, yet still show the page below it:
  // the page is made that tall. The Dock and its icons stay within the measured viewport.
  let paintH = H;
  if (iosStandalone && screen.width && screen.height) {
    const full = W > H ? Math.min(screen.width, screen.height) : Math.max(screen.width, screen.height);
    if (full > H && full - H < 140) paintH = full;
  }
  document.documentElement.style.setProperty('--fullH', `${paintH}px`);
  document.body.style.height = `${paintH}px`;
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
  const glassBottom = Math.max(safeB, landscape ? 8 : 20) + (landscape ? 8 : 10);
  const restBottom = glassBottom + (glassH - icon) / 2;
  const rb = els.radio.getBoundingClientRect().bottom;
  document.documentElement.style.setProperty('--radioBottom', `${rb}px`);
  const hudBottom = rb + 8;
  const ceiling = Math.max(120, H - restBottom - icon - Physics.topMargin - hudBottom);
  S = Math.min(1.15, Math.max(0.4, ceiling / MAC_CEILING));
  geo = { W, H, count, cell, pad, icon, glassW, glassH, glassLeft, glassBottom, restBottom, ceiling,
          glassTop: H - glassBottom - glassH, restTop: H - restBottom - icon, radius: glassH * 0.36, paintH };

  const g = els.glass.style;
  g.left = `${glassLeft}px`; g.top = `${geo.glassTop}px`;
  g.width = `${glassW}px`; g.height = `${glassH}px`;
  fluid.resize(W, paintH, { left: glassLeft, top: geo.glassTop, width: glassW });

  const sig = `${W}x${H}x${paintH}x${count}`;
  if (sig !== builtFor) {
    builtFor = sig;
    THEMES.forEach((th, i) => {
      if (is3D(i)) {
        const live = th.art(W, paintH).live || '';
        artLayers[i].innerHTML = live;
        artLayers[i].prepend(worlds[i].e.canvas);
        skinLayers[i].innerHTML = '';
        return;
      }
      const art = th.art(W, paintH);
      // a static scene is drawn once, as an image (its filters are not run again every frame); what moves
      // stays live on top of it
      artLayers[i].innerHTML = typeof art === 'string' ? art
        : `<img class="scene" alt="" src="data:image/svg+xml;charset=utf-8,${encodeURIComponent(art.scene)}">${art.live || ''}`;
      if (!is3D(i)) skinLayers[i].innerHTML = th.skin(glassW, glassH, geo.radius);
    });
  }

  // the 3D worlds: the row of stacks or wheels stands where the Dock's icons rest
  worlds.forEach((w) => { if (w) w.build(count, W, paintH, (geo.restTop + icon * 0.92) / paintH - (w.kind === 'skate' ? 0.05 : 0.01)); });
  if (tiles.length !== count) {
    for (const t of tiles) { t.el.remove(); t.shadow.remove(); }
    tiles = Array.from({ length: count }, (_, i) => new Tile(i));
    for (const t of tiles) { els.shadows.appendChild(t.shadow); els.icons.appendChild(t.el); }
    keyNotes = KeyFinder.notes(key ? key.tonic : 0, key ? key.minor : false, count);
  }
  tiles.forEach((t, i) => {
    t.x = t.x2D = glassLeft + pad + cell * (i + 0.5);
    t.ceiling = ceiling;
    for (const e of [t.el, t.shadow]) {
      e.style.left = `${t.x - icon / 2}px`;
      e.style.top = `${geo.restTop}px`;
      e.style.width = `${icon}px`;
      e.style.height = `${icon}px`;
    }
    setSkin(t, t.skin < 0 ? theme : t.skin, false);
  });
  showTheme();
}

// ---------------------------------------------------------------- themes

function setSkin(t, i, hop) {
  const th = THEMES[i];
  if (t.skin !== i) {
    t.img.src = th.icons[t.index % th.icons.length];
    t.skin = i;
    if (hop && t.y <= 1 && t.vy <= 0 && t.hold === 0) {
      // the glass passes over it: it changes, with a little hop
      t.vy = Math.sqrt(2 * Physics.gravity * S * t.weight * 26 * S);
      t.squash = 0.16; t.squashV = -6;
    }
  }
  const hidden = is3D(i);
  t.el.style.visibility = hidden ? 'hidden' : '';
  t.shadow.style.visibility = hidden ? 'hidden' : '';
  t.el.classList.toggle('round', th.round);
  t.shadow.style.borderRadius = th.round ? '50%' : `${geo.icon * 0.22}px`;
  t.shadow.classList.toggle('contact', th.round);    // round things leave a soft shadow where they touch
}

/// Which layers show: the theme, and during a change also the one sliding in (on top).
function showTheme() {
  THEMES.forEach((th, i) => {
    const on = i === theme || (trans && i === trans.to);
    for (const l of [artLayers[i], skinLayers[i]]) {
      l.style.display = on ? '' : 'none';
      l.style.zIndex = trans && i === trans.to ? '2' : '1';
      if (!trans) { l.style.clipPath = ''; l.style.transform = ''; l.style.setProperty('--dim', '0'); }
    }
  });
  setRadioLook(theme);
  const base = THEMES[trans ? trans.to : theme].base;
  document.documentElement.style.background = THEMES[theme].band;
  const meta = document.querySelector('meta[name=theme-color]');
  if (meta) meta.setAttribute('content', THEMES[theme].band);
  document.body.style.background = trans ? base : THEMES[theme].base;
  fluid.setLook(THEMES[theme], trans ? THEMES[trans.to] : null, 0);
}

function paneWidth() { return 22; }

function beginTrans(dir) {
  const n = THEMES.length;
  const to = (theme + (dir < 0 ? 1 : -1) + n) % n;
  trans = { from: theme, to, dir, edge: dir < 0 ? geo.W : 0, lastEdge: dir < 0 ? geo.W : 0, vel: 0, dragging: true, target: 0, complete: false };
  els.pane.style.width = `${paneWidth()}px`;
  els.pane.classList.toggle('from-right', dir < 0);
  els.pane.classList.add('on');
  showTheme();
}

function endTrans(complete, dt) {
  const half = paneWidth() / 2 + 24;
  trans.dragging = false;
  trans.complete = complete;
  const W = geo.W;
  trans.target = trans.dir < 0 ? (complete ? -half : W + half) : (complete ? W + half : -half);
}

function updateTransition(dt) {
  if (!trans) return;
  const W = geo.W;
  if (!trans.dragging) {
    trans.edge += (trans.target - trans.edge) * (1 - Math.exp(-dt * 9));
    if (Math.abs(trans.target - trans.edge) < 2) {
      const done = trans;
      if (done.complete) {
        theme = done.to;
        try { localStorage.setItem('docktave.theme', String(theme)); } catch (e) { /* ignore */ }
        toast(THEMES[theme].name);
      }
      trans = null;
      els.pane.classList.remove('on');
      for (const t of tiles) setSkin(t, theme, false);
      showTheme();
      return;
    }
  }
  const edge = trans.edge, dir = trans.dir;
  trans.vel = dt > 0 ? (edge - trans.lastEdge) / dt : 0;
  trans.lastEdge = edge;
  if (Math.abs(trans.vel) > 40) fluid.stir(Math.min(W, Math.max(0, edge)), trans.vel);
  const e = Math.min(W, Math.max(0, edge));
  const p = dir < 0 ? (W - e) / W : e / W;
  // A sheet of clear glass carries the new scene in: it glides in a little behind the edge (depth), and
  // the old scene dims slightly as it is covered.
  const fromArt = artLayers[trans.from].style, toArt = artLayers[trans.to].style;
  const off = (dir < 0 ? e : -(W - e)) * 0.18;              // the new scene's lag behind the glass
  const local = e - off;                                   // the edge, in the moving layer's own coordinates
  toArt.transform = `translate3d(${off}px, 0, 0)`;
  if (dir < 0) { toArt.clipPath = `inset(0 0 0 ${Math.max(0, local)}px)`; fromArt.clipPath = `inset(0 ${W - e}px 0 0)`; }
  else { toArt.clipPath = `inset(0 ${Math.max(0, W - local)}px 0 0)`; fromArt.clipPath = `inset(0 0 0 ${e}px)`; }
  artLayers[trans.from].style.setProperty('--dim', (0.28 * smooth(p)).toFixed(3));
  artLayers[trans.to].style.setProperty('--dim', '0');
  const gw = geo.glassW, dockEdge = Math.min(gw + 30, Math.max(-30, edge - geo.glassLeft));
  const fromSkin = skinLayers[trans.from].style, toSkin = skinLayers[trans.to].style;
  if (dir < 0) { toSkin.clipPath = `inset(-400px -30px -400px ${dockEdge}px)`; fromSkin.clipPath = `inset(-400px ${gw - dockEdge}px -400px -30px)`; }
  else { toSkin.clipPath = `inset(-400px ${gw - dockEdge}px -400px -30px)`; fromSkin.clipPath = `inset(-400px -30px -400px ${dockEdge}px)`; }
  els.pane.style.transform = `translate3d(${edge - paneWidth() / 2}px, 0, 0)`;
  for (const t of tiles) setSkin(t, (dir < 0 ? t.x > edge : t.x < edge) ? trans.to : trans.from, true);
  fluid.setLook(THEMES[trans.from], THEMES[trans.to], smooth(p));
  document.documentElement.style.background = THEMES[p > 0.5 ? trans.to : trans.from].band;
  setRadioLook(p > 0.5 ? trans.to : trans.from);
}

let toastTimer = 0;
function toast(text) {
  els.toast.textContent = text;
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), 1600);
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
      fluid.sustain(t.x, smooth((t0 - t.holdSince) / 1.2), dt);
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
  while (queue.length && queue[0].t + syncDelay <= t0) {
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

function render(dt) {
  const tm = now();
  worlds.forEach((w, i) => {
    if (!w || !(theme === i || (trans && trans.to === i))) return;
    w.render(tm, tiles, S);
  });
  for (const t of tiles) {
    const w = t.skin >= 0 && worlds[t.skin];
    if (w && w.rects[t.index]) t.x = w.rects[t.index].x; else t.x = t.x2D;
    const sq = t.squash;
    t.el.style.transform = `translate3d(0, ${-t.y.toFixed(2)}px, 0) scale(${(1 + sq).toFixed(4)}, ${(1 - sq).toFixed(4)})`;
    t.shadow.style.opacity = (Physics.shadowAlpha * smooth(t.y / (24 * S))).toFixed(3);
    const spin = t.skin >= 0 ? THEMES[t.skin].spin : 0;
    if (spin) {
      // wheels spin with their flight; rings turn a little
      t.angle = (t.angle + dt * Math.abs(t.vy) / S * 0.35 * spin) % 360;
      t.img.style.transform = `rotate(${t.angle.toFixed(1)}deg)`;
    } else if (t.img.style.transform) t.img.style.transform = '';
    // a flying icon drags the liquid with it
    if (running && Math.abs(t.vy) > 150 * S) {
      const r = w && w.rects[t.index];
      fluid.wake(t.x, r ? (r.top + r.bottom) / 2 : geo.restTop + geo.icon / 2 - t.y, 0, -t.vy);
    }
  }
  const pulse = artLayers[0].querySelector('.pulse');
  if (pulse) pulse.style.opacity = (0.25 + 0.75 * Math.min(1, fluid.state.level * 1.4)).toFixed(3);
  if (++diagTick % 10 === 0) updateDiag();
}
let diagTick = 0;

// ---------------------------------------------------------------- the piano under the fingers

function tileAt(x, y) {
  const top = geo.glassTop - 14;
  const bottom = geo.glassTop + geo.glassH + 14;
  for (const t of tiles) {
    const w = t.skin >= 0 && worlds[t.skin];
    if (w && w.rects[t.index]) {
      const r = w.rects[t.index];
      if (Math.abs(x - r.x) > r.half) continue;
      if (y >= r.top - 12 && y <= r.bottom + 12) return t;                 // the stack (or wheel), wherever it is
      if (y >= r.restY - r.half * 1.6 && y <= r.restY + r.half * 1.5) return t;   // its place in the row (and the board or deck under it)
      continue;
    }
    const half = geo.cell / 2;
    if (x < t.x - half || x >= t.x + half) continue;
    if (y >= top && y <= bottom) return t;                       // its place on the Dock
    const iconTop = geo.restTop - t.y;                           // or the icon itself, in flight
    if (y >= iconTop - 8 && y <= iconTop + geo.icon + 8) return t;
  }
  return null;
}

function press(t, id) {
  const t0 = now();
  const note = keyNotes[t.index] ?? 60;
  if (piano) piano.noteOn(t.index, note, 0.85);
  fluid.note(t.x, 0.8);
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
  for (const other of touches.values()) if (other === t) return;   // another finger still holds it
  t.hold = 0;
  t.el.classList.remove('held');
  if (piano) piano.noteOff(t.index);
}

// ---------------------------------------------------------------- fingers in the liquid, and changing the scene
// A finger on an icon plays it (above). Anywhere else it is in the liquid: drag to stir, tap for ripples,
// hold for colour welling up. Two fingers swiped sideways, or one swiped in from the screen's edge, change
// the scene (the Mac's two-finger gesture).

const fingers = new Map();          // pointerId -> { x, y, t, x0, y0, t0, hue, moved, mode: 'stir' | 'edge' | 'swipe' }
let twoFinger = null;               // { ids, cx0, cy0, active }
const EDGE = 26;

function centroid(ids) {
  let x = 0, y = 0, n = 0;
  for (const id of ids) { const f = fingers.get(id); if (f) { x += f.x; y += f.y; n++; } }
  return n ? { x: x / n, y: y / n } : null;
}
function edgeFromDrag(dx) { return trans.dir < 0 ? Math.min(geo.W, geo.W + dx) : Math.max(0, dx); }
function finishSwipe(cancelled) {
  if (!trans || !trans.dragging) return;
  const W = geo.W, edge = Math.min(W, Math.max(0, trans.edge));
  const p = trans.dir < 0 ? (W - edge) / W : edge / W;
  const flick = trans.vel * trans.dir < 0 ? 0 : Math.abs(trans.vel);
  endTrans(!cancelled && (p > 0.3 || flick > 600));
}

function onDown(e) {
  if (!running) return;
  if (e.target.closest && e.target.closest('button, input, .panel, #radio')) return;
  closePanel(); closeSourcePanel();
  const t = tileAt(e.clientX, e.clientY);
  if (t) { e.preventDefault(); press(t, e.pointerId); return; }
  e.preventDefault();
  const tm = now();
  const f = { x: e.clientX, y: e.clientY, t: tm, x0: e.clientX, y0: e.clientY, t0: tm, hue: Math.random(), moved: false, mode: 'stir' };
  fingers.set(e.pointerId, f);
  if (f.mode === 'stir') fluid.touchDown(f.x, f.y, f.hue);
  const stirring = [...fingers.entries()].filter(([, g]) => g.mode === 'stir').map(([id]) => id);
  if (false) {
    const c = centroid(stirring);
    twoFinger = { ids: stirring, cx0: c.x, cy0: c.y, active: false };
  }
}

function onMove(e) {
  if (!running) return;
  if (touches.has(e.pointerId)) {
    // slide along the Dock: a glissando
    const t = tileAt(e.clientX, e.clientY);
    const current = touches.get(e.pointerId);
    if (t && t !== current) { release(e.pointerId); press(t, e.pointerId); }
    return;
  }
  const f = fingers.get(e.pointerId);
  if (!f) return;
  const x = e.clientX, y = e.clientY, tm = now();
  const dt = Math.max(0.008, tm - f.t);
  const vx = (x - f.x) / dt, vy = (y - f.y) / dt;
  if (Math.hypot(x - f.x0, y - f.y0) > 8) f.moved = true;
  const px = f.x, py = f.y;
  f.x = x; f.y = y; f.t = tm;

  if (twoFinger && twoFinger.ids.includes(e.pointerId)) {
    const c = centroid(twoFinger.ids);
    const dx = c.x - twoFinger.cx0, dy = c.y - twoFinger.cy0;
    if (!twoFinger.active && !trans && Math.abs(dx) > 18 && Math.abs(dx) > 1.3 * Math.abs(dy)) {
      twoFinger.active = true;
      for (const id of twoFinger.ids) { const g = fingers.get(id); if (g) g.mode = 'swipe'; }
      beginTrans(dx < 0 ? -1 : 1);
    }
    if (twoFinger.active && trans) { trans.edge = edgeFromDrag(dx); return; }
  }
  if (f.mode === 'edge') {
    const dx = x - f.x0, dy = y - f.y0;
    if (!trans && Math.abs(dx) > 14 && Math.abs(dx) > 1.3 * Math.abs(dy)) { f.mode = 'swipe'; beginTrans(dx < 0 ? -1 : 1); }
    else if (Math.abs(dy) > 24) { f.mode = 'stir'; fluid.touchDown(x, y, f.hue); }
  }
  if (f.mode === 'swipe' && trans && !twoFinger) { trans.edge = edgeFromDrag(x - f.x0); return; }
  if (f.mode === 'stir') fluid.touchMove(px, py, x, y, vx, vy, f.hue);
}

function onUp(e) {
  const f = fingers.get(e.pointerId);
  if (!f) { release(e.pointerId); return; }
  fingers.delete(e.pointerId);
  if (f.mode === 'stir' && !f.moved && now() - f.t0 < 0.3) fluid.touchTap(f.x, f.y, f.hue);
  if (twoFinger && twoFinger.ids.includes(e.pointerId)) {
    if (twoFinger.active) finishSwipe(e.type === 'pointercancel');
    twoFinger = null;
    return;
  }
  if (f.mode === 'swipe') finishSwipe(e.type === 'pointercancel');
}

/// Every frame: a finger resting in the liquid keeps it welling up.
function holdFingers(dt) {
  const tm = now();
  for (const f of fingers.values()) {
    if (f.mode !== 'stir') continue;
    if (tm - f.t > 0.1 && tm - f.t0 > 0.25) fluid.touchHold(f.x, f.y, dt, tm - f.t0, f.hue);
  }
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

// ---------------------------------------------------------------- the music: radio, songs, or the microphone

let source = null;                  // 'radio' | 'files' | 'mic'
let station = null, stationState = '', songTitle = null, songTimer = 0, fileState = '';
let micStream = null, micSource = null, analyzerNode = null, playerNode = null, musicGain = null;
let radio = null, files = null;
let syncDelay = 0;                  // what the speakers play is this much behind what the analyzer hears
const frames = [];                  // recent analysis frames [time, frame], replayed in step with the sound
const pref = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v); } catch (e) { return null; } return null; };

function setSessionType(type) {
  try { if (navigator.audioSession) navigator.audioSession.type = type; } catch (e) { /* older Safari */ }
}

async function ensureAudio(sessionType) {
  setSessionType(sessionType);
  if (ctx) { if (ctx.state !== 'running') await ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)({ latencyHint: 'interactive' });
  await ctx.resume();
  piano = new Piano(ctx);
  updatePanel();
  await ctx.audioWorklet.addModule('analyzer-worklet.js');
  analyzerNode = new AudioWorkletNode(ctx, 'docktave-analyzer', {
    numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
    channelCount: 1, channelCountMode: 'explicit', channelInterpretation: 'speakers',
  });
  const mute = ctx.createGain();
  mute.gain.value = 0;
  analyzerNode.connect(mute).connect(ctx.destination);
  analyzerNode.port.onmessage = (m) => {
    const d = m.data, t = now();
    if (d.type === 'beat') { queue.push({ t, kind: d.kind, strength: d.strength }); lastBeatAt = t + syncDelay; beatCount[d.kind]++; }
    else if (d.type === 'frame') { frames.push([t, d]); if (frames.length > 120) frames.shift(); }
  };
  // music played by Docktave: to the speakers, and to the analyzer
  musicGain = ctx.createGain();
  musicGain.connect(ctx.destination);
  musicGain.connect(analyzerNode);
  playerNode = new AudioWorkletNode(ctx, 'docktave-player', { numberOfInputs: 0, numberOfOutputs: 1, outputChannelCount: [2] });
  playerNode.connect(musicGain);
  radio = new RadioStream(ctx, playerNode, onRadioState);
  files = new FilePlayer(ctx, musicGain, onFileState);
  if (navigator.audioSession) {
    navigator.audioSession.addEventListener('statechange', () => {
      if (navigator.audioSession.state !== 'interrupted' && ctx.state !== 'running') ctx.resume();
      updateHud();
    });
  }
  setupMediaSession();
}

/// The frame that matches what is being heard now.
function pickFrame(t0) {
  const due = t0 - syncDelay;
  while (frames.length > 1 && frames[1][0] <= due) frames.shift();
  if (frames.length && frames[0][0] <= due) { frame = frames[0][1]; frameAt = frames[0][0] + syncDelay; }
}
function measureDelay() {
  syncDelay = source === 'mic' || viaMic || !ctx ? 0 : Math.min(0.5, (ctx.outputLatency || 0) + (ctx.baseLatency || 0));
}

function stopMic() {
  if (micSource) { try { micSource.disconnect(); } catch (e) { /* gone */ } micSource = null; }
  if (micStream) { for (const tr of micStream.getTracks()) tr.stop(); micStream = null; }
  micOn = false;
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
  if (source !== 'mic' || !ctx || !analyzerNode) return;
  const track = micStream && micStream.getAudioTracks()[0];
  if (track && track.readyState === 'live') return;
  try { setSessionType('play-and-record'); connectMic(await openMic()); } catch (e) { micOn = false; }
  updateHud();
}

async function useSource(kind, opts = {}) {
  if (radio) radio.stop();
  if (kind !== 'radio' || opts.station) { stopPlain(); viaMic = false; }
  if (files) files.stop();
  clearInterval(songTimer); songTitle = null;
  if (kind !== 'mic') stopMic();
  source = kind;
  frames.length = 0; queue.length = 0;
  pref('docktave.source', kind);
  if (kind === 'mic') {
    await ensureAudio('play-and-record');
    try { connectMic(await openMic()); } catch (e) { micOn = false; }
  } else {
    await ensureAudio('playback');
    if (kind === 'radio') await playStation(opts.station || defaultStation());
    else if (files.files.length) files.playIndex(opts.index || 0);
  }
  measureDelay();
  updateHud();
  updateSourcePanel();
}

async function playStation(s) {
  if (viaMic) { stopMic(); viaMic = false; }
  if (plainFor !== s) primePlain(s);
  station = s;
  if (STATIONS.includes(s)) pref('docktave.station', s.id);
  stationState = 'connecting';
  songTitle = null;
  clearInterval(songTimer);
  updateHud(); updateSourcePanel();
  if (s.soma) {
    const look = async () => { const t = await nowPlaying(s); if (station === s) { songTitle = t; updateHud(); setMediaMetadata(); } };
    look(); songTimer = setInterval(look, 20000);
  }
  setMediaMetadata();
  radio.play(s.url);
}

// ---- the safety net. Docktave reads the stream itself when the station allows it. When it doesn't, the
// station still plays, from a plain audio player, and Docktave hears it through the microphone. The plain
// player is started (muted) from the tap itself, because iPhone lets a page start sound only from a tap.
const plain = document.createElement('audio');
plain.setAttribute('playsinline', '');
plain.preload = 'none';
let plainFor = null;                // the station the plain player holds
let viaMic = false;                 // the radio is being heard through the microphone
function primePlain(s) {
  if (!s) return;
  try { plain.src = s.url; plain.muted = true; const p = plain.play(); if (p) p.catch(() => {}); plainFor = s; } catch (e) { plainFor = null; }
}
function stopPlain() {
  plainFor = null;
  try { plain.pause(); plain.removeAttribute('src'); plain.load(); } catch (e) { /* nothing playing */ }
}
async function playViaMic() {
  if (plainFor !== station) primePlain(station);
  plain.muted = false;
  try { await plain.play(); } catch (e) { return false; }
  viaMic = true;
  setSessionType('play-and-record');
  try { connectMic(await openMic()); } catch (e) { micOn = false; }
  measureDelay();
  return true;
}
const defaultStation = () => station || STATIONS.find((s) => s.id === pref('docktave.station')) || STATIONS[0];
const RADIO_WORDS = {
  blocked: 'The station blocks direct reading', offline: 'No internet connection', format: 'Unsupported stream format',
  'no audio frames': 'Can’t decode this stream', decode: 'Can’t decode this stream', ended: 'The connection dropped',
  network: 'The connection dropped',
};
function radioWords(detail) { return RADIO_WORDS[detail] || (detail && detail.startsWith('http') ? `Station unavailable (${detail.slice(5)})` : 'Can’t play here'); }

let autoSkips = 0;                  // stations skipped in a row because they can't be played here
async function onRadioState(state, detail) {
  if (source !== 'radio') return;
  if (state === 'playing') { autoSkips = 0; stopPlain(); if (viaMic) { stopMic(); viaMic = false; } }
  stationState = state === 'error' ? `error:${detail}` : state;
  if (state === 'error' && station && detail !== 'stopped') {
    station.unavailable = detail;
    const s = station;
    // Docktave may not read it, but it can still play it, and listen
    if (['blocked', 'format', 'no audio frames', 'decode'].includes(detail) && await playViaMic() && station === s) {
      stationState = 'via-mic';
      s.viaMic = true;
    } else {
      // nothing to be done with this one: try the next (once round the list)
      const list = stationList.length ? stationList : STATIONS;
      if (detail !== 'network' && detail !== 'ended' && detail !== 'offline' && autoSkips < list.length - 1) {
        autoSkips++;
        setTimeout(() => { if (source === 'radio' && stationState.startsWith('error')) nextItem(); }, 250);
      }
    }
  }
  measureDelay();
  updateHud(); updateSourcePanel();
}
function onFileState(state) {
  fileState = state;
  setMediaMetadata();
  updateHud(); updateSourcePanel();
}

function togglePlay() {
  if (source === 'radio') {
    if (stationState === 'paused' || stationState.startsWith('error')) { primePlain(station); playStation(station); }
    else { radio.stop(); stopPlain(); if (viaMic) { stopMic(); viaMic = false; } stationState = 'paused'; }
  } else if (source === 'files') {
    if (files.playing) files.pause(); else if (files.files.length) files.resume(); else els.filePick.click();
  } else if (source === 'mic') {
    if (micOn) stopMic(); else useSource('mic');
  }
  updateHud(); updateSourcePanel();
}
function nextItem() {
  if (source === 'files') files.next();
  else if (source === 'radio') {
    const list = stationList.length ? stationList : STATIONS;
    const i = list.indexOf(station);
    const next = list[(i + 1) % list.length];
    primePlain(next);
    playStation(next);
  }
}

function setupMediaSession() {
  if (!('mediaSession' in navigator)) return;
  try {
    navigator.mediaSession.setActionHandler('play', () => togglePlay());
    navigator.mediaSession.setActionHandler('pause', () => togglePlay());
    navigator.mediaSession.setActionHandler('nexttrack', () => nextItem());
  } catch (e) { /* not all actions everywhere */ }
}
function setMediaMetadata() {
  if (!('mediaSession' in navigator) || typeof MediaMetadata === 'undefined') return;
  const title = source === 'radio' ? (songTitle || (station && station.name) || 'Radio') : files && files.name;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: title || 'Docktave', artist: source === 'radio' && station ? station.name : 'Docktave',
    artwork: [{ src: 'icon-512.png', sizes: '512x512', type: 'image/png' }],
  });
}

// ---------------------------------------------------------------- the source panel

let stationList = [];               // the stations shown (featured, or a genre's)
let genreShown = null;
function buildSourcePanel() {
  els.sourcePanel.querySelectorAll('[data-src]').forEach((b) => b.addEventListener('click', () => {
    if (b.dataset.src === 'files' && !(files && files.files.length)) { els.filePick.click(); return; }
    if (b.dataset.src === 'radio') primePlain(defaultStation());
    useSource(b.dataset.src);
  }));
  els.genres.innerHTML = '';
  for (const g of ['featured', 'israel', 'metal', ...GENRES.filter((x) => x !== 'metal')]) {
    const c = document.createElement('button');
    c.className = 'chip';
    c.textContent = g === 'featured' ? 'Featured' : g[0].toUpperCase() + g.slice(1);
    c.addEventListener('click', () => showGenre(g === 'featured' ? null : g));
    els.genres.appendChild(c);
  }
  els.pickBtn.addEventListener('click', () => els.filePick.click());
  els.diagToggle.addEventListener('change', () => {
    showDiag = els.diagToggle.checked;
    els.diag.classList.toggle('show', showDiag);
    updateDiag();
  });
  els.filePick.addEventListener('change', async () => {
    const list = [...els.filePick.files];
    els.filePick.value = '';
    if (!list.length) return;
    if (!audioStarted) { await start('files', list); return; }
    await ensureAudio('playback');
    files.setFiles(list);
    await useSource('files', { index: 0 });
  });
  showGenre(null);
}
async function showGenre(g) {
  genreShown = g;
  [...els.genres.children].forEach((c, i) => c.classList.toggle('on', (i === 0 && !g) || c.textContent.toLowerCase() === g));
  if (!g || GROUPS[g]) { stationList = GROUPS[g || 'featured']; updateSourcePanel(); return; }
  stationList = []; els.stations.innerHTML = '<div class="note">Looking for stations…</div>';
  try {
    const found = await searchStations(g);
    if (genreShown !== g) return;
    stationList = found;
    if (!found.length) els.stations.innerHTML = '<div class="note">No stations found.</div>';
    else updateSourcePanel();
  } catch (e) {
    if (genreShown === g) els.stations.innerHTML = '<div class="note">The station directory can’t be reached.</div>';
  }
}
function updateSourcePanel() {
  if (!els.sourcePanel) return;
  els.sourcePanel.querySelectorAll('[data-src]').forEach((b) => b.classList.toggle('on', b.dataset.src === source));
  els.sourcePanel.dataset.src = source || 'radio';
  if (stationList.length) {
    els.stations.innerHTML = '';
    for (const s of stationList) {
      const b = document.createElement('button');
      b.className = 'station' + (source === 'radio' && station === s ? ' on' : '') + (s.unavailable && !s.viaMic ? ' off' : '');
      const state = source === 'radio' && station === s
        ? (stationState === 'playing' ? 'Playing' : stationState === 'via-mic' ? 'Playing · heard through the microphone'
          : stationState === 'paused' ? 'Paused' : stationState.startsWith('error') ? radioWords(stationState.slice(6)) : 'Tuning in…')
        : (s.viaMic ? `${s.genre} · through the microphone` : s.unavailable ? radioWords(s.unavailable) : s.genre);
      b.innerHTML = `<span class="sname"></span><span class="sgenre"></span>`;
      b.querySelector('.sname').textContent = s.name;
      b.querySelector('.sgenre').textContent = state;
      b.addEventListener('click', async () => { primePlain(s); if (source !== 'radio') await useSource('radio', { station: s }); else playStation(s); });
      els.stations.appendChild(b);
    }
  }
  els.fileList.innerHTML = '';
  if (files) files.files.forEach((f, i) => {
    const b = document.createElement('button');
    b.className = 'station' + (source === 'files' && files.index === i ? ' on' : '');
    b.innerHTML = '<span class="sname"></span>';
    b.querySelector('.sname').textContent = f.name.replace(/\.[^.]+$/, '');
    b.addEventListener('click', () => { if (source !== 'files') useSource('files', { index: i }); else files.playIndex(i); });
    els.fileList.appendChild(b);
  });
  const playing = source === 'radio' ? !(stationState === 'paused' || stationState.startsWith('error'))
    : source === 'files' ? !!(files && files.playing) : micOn;
}
function closeSourcePanel() { els.sourcePanel.classList.remove('open'); }

// ---------------------------------------------------------------- HUD and the piano panel

let showDiag = false;
function updateHud() { updateRadio(); }
function updateDiag() {
  if (!showDiag) return;
  const f = frame, ok = now() - frameAt < 0.3;
  const track = micStream && micStream.getAudioTracks()[0];
  const sess = navigator.audioSession ? `${navigator.audioSession.type}/${navigator.audioSession.state}` : 'n/a';
  els.diag.textContent = [
    `mic ${ok && f.inputDb !== undefined ? f.inputDb.toFixed(0) : '–'} dB · room ${ok && f.floorDb !== undefined ? f.floorDb.toFixed(0) : '–'} dB · ${ok && f.silent ? 'quiet' : 'music'}`,
    `level ${(+(f.level || 0)).toFixed(2)} · magnet ${(+(f.magnet || 0)).toFixed(2)} · beats ${beatCount.join('/')}`,
    `track ${track ? track.readyState + (track.muted ? ' muted' : '') : 'none'} · audio ${ctx ? ctx.state : '–'} · session ${sess}`,
    `screen ${screen.width}x${screen.height} · inner ${window.innerWidth}x${window.innerHeight} · vv ${window.visualViewport ? Math.round(window.visualViewport.height) : '–'} · doc ${document.documentElement.clientHeight} · paint ${geo.paintH}`,
    `source ${source || '–'} · delay ${(syncDelay * 1000).toFixed(0)} ms · buffer ${radio && radio.bufferSeconds !== undefined ? radio.bufferSeconds.toFixed(1) + ' s' : '–'} · decoder ${radio ? radio.decoderKind || '–' : '–'}`,
    `radio ${radio && radio.stats ? `${radio.stats.stage} · ${(radio.stats.bytes / 1024).toFixed(0)} KB · ${radio.stats.frames} frames · ${(radio.stats.decoded / (ctx ? ctx.sampleRate : 48000)).toFixed(1)} s decoded` : '–'}${viaMic ? ' · via mic' : ''}`,
    `v${VERSION} · ${THEMES[theme].name}`,
  ].join('\n');
}
const beatCount = [0, 0, 0, 0];

function buildPanel() {
  els.soundList.innerHTML = '';
  SOUNDS.forEach((s, i) => {
    const b = document.createElement('button');
    b.className = 'sound';
    b.innerHTML = `<span class="swatch" style="background:rgb(${s.color.map((c) => Math.round(c * 255)).join(',')})"></span>${s.name}`;
    b.addEventListener('click', () => {
      if (!piano) return;
      piano.choose(i);
      fluid.colorWave(s.color);
      updatePanel();
      updatePicks();
    });
    els.soundList.appendChild(b);
  });
  els.volume.addEventListener('input', () => { if (piano) piano.setVolume(parseFloat(els.volume.value)); });
}
function updatePanel() {
  const choice = piano ? piano.choice : 0;
  [...els.soundList.children].forEach((b, i) => b.classList.toggle('on', i === choice));
  if (piano) els.volume.value = String(piano.volume);
}
function closePanel() { els.panel.classList.remove('open'); }


// ---------------------------------------------------------------- the radio console
// No start screen: the radio is the default. iPhone lets a page start sound only from a touch, so the
// first touch anywhere tunes in (the microphone and songs buttons start their own source instead).

let audioStarted = false;
const FREQ_MIN = 87.5, FREQ_MAX = 108.0, PX_PER_MHZ = 46;
const freqOf = (s) => {
  if (!s) return 88.1;
  const i = STATIONS.indexOf(s);       // the stations of the radio, spread evenly over the band
  if (i >= 0) return +(88.0 + i * (19.6 / Math.max(1, STATIONS.length - 1))).toFixed(1);
  if (!s.freq) { let h = 0; for (const ch of s.id || s.name) h = (h * 31 + ch.charCodeAt(0)) >>> 0; s.freq = +(88 + (h % 195) / 10).toFixed(1); }
  return s.freq;
};
let dialFreq = 88.1, dialDrag = null;

function buildDial() {
  const strip = els.rStrip;
  let html = '';
  for (let f = FREQ_MIN; f <= FREQ_MAX + 0.001; f += 0.2) {
    const x = (f - FREQ_MIN) * PX_PER_MHZ, whole = Math.abs(f - Math.round(f)) < 0.01;
    html += `<span class="tick${whole ? ' big' : ''}" style="left:${x.toFixed(1)}px"></span>`;
    if (whole && Math.round(f) % 2 === 0) html += `<span class="lbl" style="left:${x.toFixed(1)}px">${Math.round(f)}</span>`;
  }
  for (const s of STATIONS) html += `<span class="mark" style="left:${((freqOf(s) - FREQ_MIN) * PX_PER_MHZ).toFixed(1)}px"></span>`;
  strip.style.width = `${(FREQ_MAX - FREQ_MIN) * PX_PER_MHZ}px`;
  strip.innerHTML = html;
}
function setDial(f) {
  dialFreq = Math.min(FREQ_MAX, Math.max(FREQ_MIN, f));
  const center = els.rScale.clientWidth / 2;
  els.rStrip.style.transform = `translate3d(${(center - (dialFreq - FREQ_MIN) * PX_PER_MHZ).toFixed(1)}px, 0, 0)`;
}
const nearestStation = (f) => STATIONS.reduce((a, s) => (Math.abs(freqOf(s) - f) < Math.abs(freqOf(a) - f) ? s : a), STATIONS[0]);

async function tuneTo(s) {
  primePlain(s);                                   // from the touch: the station may start sounding
  if (!audioStarted) { station = s; await start('radio'); return; }
  if (source !== 'radio') await useSource('radio', { station: s }); else playStation(s);
}
function stepStation(d) {
  if (source === 'files' && files && files.files.length) { files.playIndex(files.index + d); return; }
  const list = stationList.length && stationList.includes(station) ? stationList : STATIONS;
  const i = Math.max(0, list.indexOf(station));
  tuneTo(list[((i + d) % list.length + list.length) % list.length]);
}

function updateRadio() {
  const k = key ? KeyFinder.name(key) : null;
  let name = 'Docktave Radio', sub = 'Tap anywhere to tune in', freq = freqOf(station || defaultStation()).toFixed(1), led = 'idle', playing = false;
  if (audioStarted && source === 'radio' && station) {
    const st = stationState;
    name = songTitle || station.name;
    const what = songTitle ? station.name : station.genre;
    if (st === 'playing' || st === 'via-mic') { led = st === 'via-mic' ? 'mic' : 'on'; playing = true; sub = [what, k, st === 'via-mic' ? 'via microphone' : null].filter(Boolean).join(' · '); }
    else if (st === 'paused') { led = ''; sub = 'Paused'; }
    else if (st.startsWith('error')) { led = ''; sub = radioWords(st.slice(6)); }
    else { led = 'tuning'; sub = 'Tuning in…'; playing = true; }
    freq = freqOf(station).toFixed(1);
  } else if (source === 'files') {
    name = (files && files.name) || 'My songs';
    const n = files ? files.files.length : 0;
    playing = !!(files && files.playing);
    sub = [n ? `Song ${files.index + 1} of ${n}` : 'Choose songs', k].filter(Boolean).join(' · ');
    freq = '♪'; led = playing ? 'on' : '';
  } else if (source === 'mic') {
    const track = micStream && micStream.getAudioTracks()[0];
    const live = micOn && track && track.readyState === 'live' && !track.muted;
    name = 'Microphone'; sub = !micOn ? 'Microphone off' : !live ? 'Microphone paused' : (k || 'Listening to the room…');
    freq = 'MIC'; led = live ? 'mic' : ''; playing = micOn;
  }
  els.rName.textContent = name;
  els.rSub.textContent = sub;
  els.rFreq.textContent = freq;
  els.rLed.className = 'r-led' + (led ? ` ${led}` : '');
  els.rPlay.classList.toggle('playing', playing);
  els.rPlay.classList.toggle('idle', !audioStarted);
  els.rMic.classList.toggle('on', source === 'mic');
  els.rFiles.classList.toggle('on', source === 'files');
  els.rDial.classList.toggle('dim', audioStarted && source !== 'radio');
  if (!dialDrag && (source === 'radio' || !audioStarted)) setDial(freqOf(station || defaultStation()));
  updatePicks();
}
function setRadioLook(i) {
  els.radio.className = `radio rt-${THEMES[i].id}`;
}

/// The scene: the glass sweeps across by itself (from the right for the next scene, from the left for the one before).
function stepScene(d) {
  if (trans) return;
  beginTrans(d > 0 ? -1 : 1);
  endTrans(true);
  setPick(els.rScene, sceneLabel(trans.to), d);
}
const nextScene = () => stepScene(1);

// ---- swipe zones: the station display, the scene and the piano sound. Swipe sideways (left = next), or tap
// the small arrows; each zone is a group of real buttons, so VoiceOver and a keyboard reach them too.

const SCENE_SHORT = { glass: 'Glass', pier: 'Pier', skate: 'Skatepark' };
const sceneLabel = (i) => SCENE_SHORT[THEMES[i].id] || THEMES[i].name;
function soundChoice() {
  if (piano) return piano.choice;
  try { return Math.min(SOUNDS.length - 1, Math.max(0, parseInt(localStorage.getItem('docktave.sound') || '0', 10) || 0)); } catch (e) { return 0; }
}
function setPick(el, text, dir = 0) {
  const label = el.querySelector('.r-pk-label'), span = label.querySelector('.r-pk-text');
  if (span.textContent === text) return;
  span.textContent = text;
  label.setAttribute('aria-label', el === els.rSound ? `Piano sound: ${text}. Opens sound and volume` : `Scene: ${text}. Tap for the next scene`);
  if (dir) { label.classList.remove('in-l', 'in-r'); void label.offsetWidth; label.classList.add(dir > 0 ? 'in-l' : 'in-r'); }
}
function updatePicks() {
  setPick(els.rScene, sceneLabel(trans ? trans.to : theme));
  setPick(els.rSound, SOUNDS[soundChoice()].name);
}

/// A new piano sound, shown off at once: each change plays the next note up the dock, in the song's key,
/// with the icon jumping and the liquid swelling under it, as if a finger had touched it. A pause starts over.
let demoStep = -1, demoAt = -10, demoSeq = 0;
async function stepSound(d) {
  if (!audioStarted) { primePlain(defaultStation()); start('radio'); }
  for (let i = 0; !piano && i < 40; i++) await new Promise((r) => setTimeout(r, 50));
  if (!piano) return;
  const s = piano.step(d);
  setPick(els.rSound, s.name, d);
  fluid.colorWave(s.color);
  updatePanel();
  if (!tiles.length) return;
  const t0 = now();
  demoStep = t0 - demoAt > 2.2 ? 0 : demoStep + 1;
  demoAt = t0;
  const t = tiles[demoStep % tiles.length], id = `demo${++demoSeq}`;
  press(t, id);
  setTimeout(() => release(id), 420);
}

function swipeZone(el, { onStep, onTap, slide }) {
  let g = null, swallowUntil = 0;
  el.addEventListener('pointerdown', (e) => { g = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false }; });
  el.addEventListener('pointermove', (e) => {
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x0;
    if (!g.moved && Math.abs(dx) > 7) {
      g.moved = true; el.classList.add('dragging', 'swiping');
      try { el.setPointerCapture(e.pointerId); } catch (err) { /* already gone */ }   // keep the swipe if the finger leaves
    }
    if (g.moved && slide) slide.style.transform = `translateX(${(Math.tanh(dx / 90) * 30).toFixed(1)}px)`;
  });
  const end = (e, cancel) => {
    if (!g || g.id !== e.pointerId) return;
    const dx = e.clientX - g.x0, dy = e.clientY - g.y0, moved = g.moved;
    g = null;
    el.classList.remove('dragging', 'swiping');
    if (slide) slide.style.transform = '';
    if (moved) swallowUntil = performance.now() + 450;          // a swipe is not also a tap
    if (!cancel && Math.abs(dx) >= 28 && Math.abs(dx) > Math.abs(dy)) onStep(dx < 0 ? 1 : -1);
  };
  el.addEventListener('pointerup', (e) => end(e, false));
  el.addEventListener('pointercancel', (e) => end(e, true));
  el.addEventListener('click', (e) => {
    if (performance.now() < swallowUntil) { e.stopPropagation(); e.preventDefault(); return; }
    const arrow = e.target.closest && e.target.closest('[data-d]');
    if (arrow) onStep(+arrow.dataset.d); else onTap(e);
  });
}

function wireRadio() {
  buildDial();
  swipeZone(els.rDisplay, {
    slide: els.rDisplay.querySelector('.r-texts'),
    onStep: (d) => { closePanel(); stepStation(d); },
    onTap: () => {
      if (!audioStarted) { primePlain(defaultStation()); start('radio'); }
      closePanel(); updateSourcePanel(); els.sourcePanel.classList.toggle('open');
    },
  });
  swipeZone(els.rScene, { slide: els.rScene.querySelector('.r-pk-label'), onStep: stepScene, onTap: () => stepScene(1) });
  swipeZone(els.rSound, {
    slide: els.rSound.querySelector('.r-pk-label'),
    onStep: (d) => stepSound(d),
    onTap: () => { closeSourcePanel(); updatePanel(); els.panel.classList.toggle('open'); },
  });
  els.rPlay.addEventListener('click', () => { if (!audioStarted) { primePlain(defaultStation()); start('radio'); } else togglePlay(); });
  els.rPrev.addEventListener('click', () => stepStation(-1));
  els.rNext.addEventListener('click', () => stepStation(1));
  els.rMic.addEventListener('click', async () => {
    if (source === 'mic') { await tuneTo(defaultStation()); return; }
    if (!audioStarted) await start('mic'); else await useSource('mic');
    setTimeout(() => restoreViewport(), 700);       // the permission prompt may have shrunk the viewport
  });
  els.rFiles.addEventListener('click', () => els.filePick.click());
  // the dial: drag to tune; let go and it settles on the nearest station
  els.rScale.addEventListener('pointerdown', (e) => {
    dialDrag = { id: e.pointerId, x0: e.clientX, f0: dialFreq };
    els.rStrip.classList.add('dragging');
    els.rScale.setPointerCapture(e.pointerId);
  });
  els.rScale.addEventListener('pointermove', (e) => {
    if (!dialDrag || dialDrag.id !== e.pointerId) return;
    setDial(dialDrag.f0 - (e.clientX - dialDrag.x0) / PX_PER_MHZ);
    const s = nearestStation(dialFreq);
    els.rFreq.textContent = dialFreq.toFixed(1);
    if (Math.abs(freqOf(s) - dialFreq) < 0.6) els.rName.textContent = s.name;
  });
  const endDrag = (e) => {
    if (!dialDrag || dialDrag.id !== e.pointerId) return;
    const moved = Math.abs(e.clientX - dialDrag.x0) > 4;
    dialDrag = null;
    els.rStrip.classList.remove('dragging');
    const s = moved ? nearestStation(dialFreq) : (station || defaultStation());
    if (moved || !audioStarted || source !== 'radio') tuneTo(s); else updateRadio();
  };
  els.rScale.addEventListener('pointerup', endDrag);
  els.rScale.addEventListener('pointercancel', endDrag);
  // the first touch anywhere else tunes in
  const firstTouch = (e) => {
    if (audioStarted) return;
    if (e.target.closest && e.target.closest('#rMic, #rFiles, #rScene, #rSound, #rDisplay, #rScale, #rPlay, .panel, input')) return;
    primePlain(defaultStation());
    start('radio');
  };
  window.addEventListener('touchend', firstTouch, true);
  window.addEventListener('pointerup', firstTouch, true);
  updateRadio();
}


// ---------------------------------------------------------------- loop

let lastT = now();
function loop() {
  const t0 = now();
  const dt = Math.min(1 / 20, Math.max(0, t0 - lastT));
  lastT = t0;
  pickFrame(t0);
  if (running) { stepPhysics(t0, dt); holdFingers(dt); }
  updateTransition(dt);
  const sound = t0 - frameAt < 0.15 ? frame : silentFrame;
  fluid.update(dt, sound);
  render(dt);
  requestAnimationFrame(loop);
}

// ---------------------------------------------------------------- start

async function start(kind, fileList) {
  if (audioStarted) return;
  audioStarted = true;
  await ensureAudio(kind === 'mic' ? 'play-and-record' : 'playback');
  if (kind === 'files' && fileList) files.setFiles(fileList);
  await useSource(kind);
  keepAwake();
  // a permission prompt may have shrunk the viewport: measure it again (under a soft veil, only if so)
  await new Promise((r) => setTimeout(r, 160));
  await restoreViewport(true);
  setTimeout(() => restoreViewport(), 900);
  // the start: a wave rises through the liquid and ejects the icons into the dance
  fluid.sweepUp();
  const t0 = now();
  for (const t of tiles) t.ejectAt = t0 + Physics.ejectDelay + 0.02 * t.index;
}

buildPanel();
buildSourcePanel();
wireRadio();
setInterval(() => { measureDelay(); updateHud(); }, 1000);
window.addEventListener('pointerdown', onDown, { passive: false });
window.addEventListener('pointermove', onMove);
window.addEventListener('pointerup', onUp);
window.addEventListener('pointercancel', onUp);
let resizeTimer = 0;
window.addEventListener('resize', () => {
  layout();
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => restoreViewport(), 250);
});
window.addEventListener('orientationchange', () => setTimeout(layout, 250));
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    if (running) { keepAwake(); reviveMic(); if (source === 'radio' && stationState.startsWith('error')) playStation(station); }
    if (ctx && ctx.state !== 'running') ctx.resume();
    setTimeout(() => { layout(); restoreViewport(); }, 350);
  } else {
    for (const id of [...touches.keys()]) release(id);
    fingers.clear(); twoFinger = null;
  }
});
document.addEventListener('contextmenu', (e) => e.preventDefault());
// A double tap on iPhone zooms or scrolls the page (it is a little taller than the viewport, to paint the
// bottom strip): the page itself never takes a touch gesture. Buttons and panels keep theirs.
document.addEventListener('touchstart', (e) => {
  if (!(e.target.closest && e.target.closest('button, input, label, .panel'))) e.preventDefault();
}, { passive: false });
document.addEventListener('dblclick', (e) => e.preventDefault());
document.addEventListener('gesturestart', (e) => e.preventDefault());
// the page is a little taller than the viewport (see layout): it must never scroll
document.addEventListener('touchmove', (e) => { if (!(e.target.closest && e.target.closest('.panel'))) e.preventDefault(); }, { passive: false });
window.addEventListener('scroll', () => { if (window.scrollY || window.scrollX) window.scrollTo(0, 0); });

if ('serviceWorker' in navigator && location.protocol === 'https:') {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}

running = true;
layout();
requestAnimationFrame(loop);

// for testing in a desktop browser
window.docktave = { get tiles() { return tiles; }, queue, fluid, get frame() { return frame; }, get theme() { return theme; },
  get trans() { return trans; }, get worlds() { return worlds; }, tileAt: (x, y) => { const t = tileAt(x, y); return t ? t.index : -1; }, feed(f) { frame = f; frameAt = now(); },
  beat(kind, strength = 0.8) { const t = now(); queue.push({ t, kind, strength }); lastBeatAt = t; },
  playUrl(url) { return useSource('radio', { station: { id: 'test', name: 'Test', genre: '', url } }); },
  get radio() { return radio; }, get source() { return source; } };
