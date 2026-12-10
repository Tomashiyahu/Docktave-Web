// Docktave Web: music played by Docktave itself, so it hears it directly (no microphone, Apple Music
// untouched, and nothing in between): internet radio, and songs from the phone's Files.
//
// Radio: Safari gives Web Audio only silence from a live stream played by an <audio> element, so the page
// fetches the stream itself, cuts it into MP3 (or AAC) frames, decodes them (WebCodecs' AudioDecoder where
// there is one, iOS 26+; otherwise decodeAudioData on short runs of frames) and hands the samples to the
// player in the audio worklet. The stream must allow other sites to read it (CORS); most Icecast servers do.

// ---------------------------------------------------------------- stations

export const STATIONS = [
  { id: 'thetrip', name: 'The Trip', genre: 'Progressive house', url: 'https://ice1.somafm.com/thetrip-128-mp3', soma: 'thetrip' },
  { id: 'beatblender', name: 'Beat Blender', genre: 'Deep house · downtempo', url: 'https://ice1.somafm.com/beatblender-128-mp3', soma: 'beatblender' },
  { id: 'poptron', name: 'PopTron', genre: 'Electropop · indie dance', url: 'https://ice1.somafm.com/poptron-128-mp3', soma: 'poptron' },
  { id: 'groovesalad', name: 'Groove Salad', genre: 'Ambient beats · chill', url: 'https://ice1.somafm.com/groovesalad-128-mp3', soma: 'groovesalad' },
  { id: 'u80s', name: 'Underground 80s', genre: '80s new wave · synthpop', url: 'https://ice1.somafm.com/u80s-128-mp3', soma: 'u80s' },
  { id: 'fluid', name: 'Fluid', genre: 'Instrumental hip hop', url: 'https://ice1.somafm.com/fluid-128-mp3', soma: 'fluid' },
  { id: 'secretagent', name: 'Secret Agent', genre: 'Lounge · spy jazz', url: 'https://ice1.somafm.com/secretagent-128-mp3', soma: 'secretagent' },
  { id: 'metal', name: 'Metal Detector', genre: 'Metal', url: 'https://ice1.somafm.com/metal-128-mp3', soma: 'metal' },
  { id: 'rp', name: 'Radio Paradise', genre: 'Eclectic rock · pop', url: 'https://stream.radioparadise.com/mp3-128' },
];

export const GENRES = ['dance', 'house', 'pop', 'rock', 'hiphop', 'techno', 'jazz', 'lofi', 'latin', 'reggae'];

/// More stations by genre, from the public Radio Browser directory (MP3, https only).
export async function searchStations(tag) {
  const url = `https://de1.api.radio-browser.info/json/stations/search?tag=${encodeURIComponent(tag)}&codec=MP3&order=clickcount&reverse=true&limit=40&hidebroken=true`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`directory ${res.status}`);
  const list = await res.json();
  const seen = new Set();
  return list
    .filter((s) => s.url_resolved && s.url_resolved.startsWith('https://') && s.lastcheckok === 1)
    .filter((s) => { const k = s.name.trim().toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .slice(0, 20)
    .map((s) => ({ id: s.stationuuid, name: s.name.trim().slice(0, 40), genre: (s.tags || tag).split(',').slice(0, 2).join(' · '), url: s.url_resolved }));
}

/// SomaFM says what it is playing; other stations stay nameless.
export async function nowPlaying(station) {
  if (!station.soma) return null;
  try {
    const res = await fetch(`https://somafm.com/songs/${station.soma}.json`);
    const j = await res.json();
    const s = j.songs && j.songs[0];
    return s ? `${s.artist} — ${s.title}` : null;
  } catch (e) { return null; }
}

// ---------------------------------------------------------------- frames

const MP3_BITRATES = {
  1: [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320],     // MPEG-1 layer III
  2: [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160],         // MPEG-2 / 2.5 layer III
};
const MP3_RATES = { 3: [44100, 48000, 32000], 2: [22050, 24000, 16000], 0: [11025, 12000, 8000] };
const AAC_RATES = [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350];

/// An MP3 frame header at b[i], or null.
function mp3Header(b, i) {
  if (b[i] !== 0xff || (b[i + 1] & 0xe0) !== 0xe0) return null;
  const version = (b[i + 1] >> 3) & 3, layer = (b[i + 1] >> 1) & 3;
  if (version === 1 || layer !== 1) return null;                // reserved version, or not layer III
  const brIdx = b[i + 2] >> 4, srIdx = (b[i + 2] >> 2) & 3, pad = (b[i + 2] >> 1) & 1;
  if (brIdx === 0 || brIdx === 15 || srIdx === 3) return null;
  const mpeg1 = version === 3;
  const bitrate = MP3_BITRATES[mpeg1 ? 1 : 2][brIdx] * 1000;
  const sampleRate = MP3_RATES[version][srIdx];
  const length = Math.floor((mpeg1 ? 144 : 72) * bitrate / sampleRate) + pad;
  const channels = ((b[i + 3] >> 6) & 3) === 3 ? 1 : 2;
  return { length, sampleRate, channels, samples: mpeg1 ? 1152 : 576 };
}

/// An AAC ADTS frame header at b[i], or null.
function adtsHeader(b, i) {
  if (b[i] !== 0xff || (b[i + 1] & 0xf6) !== 0xf0) return null;
  const srIdx = (b[i + 2] >> 2) & 0xf;
  if (srIdx > 12) return null;
  const channels = ((b[i + 2] & 1) << 2) | (b[i + 3] >> 6);
  const length = ((b[i + 3] & 3) << 11) | (b[i + 4] << 3) | (b[i + 5] >> 5);
  if (length < 7) return null;
  return { length, sampleRate: AAC_RATES[srIdx], channels: channels || 2, samples: 1024 };
}

/// Cuts a byte stream into whole frames. A frame counts only when the next one follows right after it
/// (so stray bytes that look like a header, in tags or in the audio itself, are skipped).
class FrameSplitter {
  constructor(kind) {
    this.header = kind === 'aac' ? adtsHeader : mp3Header;
    this.buf = new Uint8Array(0);
  }
  push(chunk, emit) {
    const b = new Uint8Array(this.buf.length + chunk.length);
    b.set(this.buf); b.set(chunk, this.buf.length);
    let i = 0;
    while (i + 8 <= b.length) {
      const h = this.header(b, i);
      if (!h) { i++; continue; }
      if (i + h.length + 8 > b.length) break;                    // wait for more bytes
      if (!this.header(b, i + h.length)) { i++; continue; }      // not really a frame
      emit(b.subarray(i, i + h.length), h);
      i += h.length;
    }
    this.buf = b.slice(i);
  }
}

// ---------------------------------------------------------------- the radio

export class RadioStream {
  /// player: the 'docktave-player' AudioWorkletNode. onState(state, detail): 'connecting', 'buffering',
  /// 'playing', 'error' (detail: 'cors' when the station doesn't let other sites read it).
  constructor(ctx, player, onState) {
    this.ctx = ctx; this.player = player; this.onState = onState;
    this.abort = null;
    this.session = 0;
    player.port.onmessage = (e) => {
      if (e.data.type === 'level') this.bufferSeconds = e.data.seconds;
      else if (e.data.type === 'playing') this.onState('playing');
      else if (e.data.type === 'buffering' && this.abort) this.onState('buffering');
    };
  }

  stop() {
    this.session++;
    if (this.abort) { this.abort.abort(); this.abort = null; }
    if (this.decoder) { try { this.decoder.close(); } catch (e) { /* closed */ } this.decoder = null; }
    this.player.port.postMessage({ type: 'flush' });
  }

  async play(url) {
    this.stop();
    const session = this.session;
    const abort = new AbortController();
    this.abort = abort;
    this.onState('connecting');
    let res;
    try {
      res = await fetch(url, { signal: abort.signal, cache: 'no-store' });
    } catch (e) {
      if (session === this.session) this.onState('error', abort.signal.aborted ? 'stopped' : 'cors');
      return;
    }
    if (!res.ok || !res.body) { this.onState('error', `http ${res.status}`); return; }
    const type = (res.headers.get('content-type') || '').toLowerCase();
    const kind = type.includes('aac') || type.includes('mp4') ? 'aac' : 'mp3';
    if (type.includes('mpegurl') || type.includes('ogg')) { this.onState('error', 'format'); return; }
    this.onState('buffering');
    const splitter = new FrameSplitter(kind);
    const sink = await this.makeSink(kind, session);
    const reader = res.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done || session !== this.session) break;
        splitter.push(value, (frame, h) => sink(frame, h));
      }
      if (session === this.session) this.onState('error', 'ended');
    } catch (e) {
      if (session === this.session) this.onState('error', 'network');
    }
  }

  /// Decoded samples (Float32 per channel, at `rate`) go to the player, resampled to the context's rate.
  post(l, r, rate) {
    const out = this.ctx.sampleRate;
    if (rate !== out) {
      const ratio = rate / out;
      const n = Math.floor((l.length - 1 - (this.rsPos || 0)) / ratio) + 1;
      const L = new Float32Array(Math.max(0, n)), R = new Float32Array(Math.max(0, n));
      let p = this.rsPos || 0;
      for (let k = 0; k < n; k++, p += ratio) {
        const i = p | 0, f = p - i, j = Math.min(i + 1, l.length - 1);
        L[k] = l[i] + (l[j] - l[i]) * f;
        R[k] = r[i] + (r[j] - r[i]) * f;
      }
      this.rsPos = Math.max(0, p - l.length);   // the fraction carried into the next block
      l = L; r = R;
    }
    if (r.buffer === l.buffer) r = r.slice();
    if (l.length) this.player.port.postMessage({ type: 'pcm', l, r }, [l.buffer, r.buffer]);
  }

  async makeSink(kind, session) {
    this.rsPos = 0;
    // 1. WebCodecs: frame by frame, gapless
    if (typeof AudioDecoder !== 'undefined') {
      const probe = { codec: kind === 'aac' ? 'mp4a.40.2' : 'mp3', sampleRate: 44100, numberOfChannels: 2 };
      let ok = false;
      try { ok = (await AudioDecoder.isConfigSupported(probe)).supported; } catch (e) { ok = false; }
      if (ok) {
        let configured = null, ts = 0;
        const dec = new AudioDecoder({
          output: (ad) => {
            if (session !== this.session) { ad.close(); return; }
            const n = ad.numberOfFrames;
            const l = new Float32Array(n);
            ad.copyTo(l, { planeIndex: 0, format: 'f32-planar' });
            let r = l;
            if (ad.numberOfChannels > 1) { r = new Float32Array(n); ad.copyTo(r, { planeIndex: 1, format: 'f32-planar' }); }
            const rate = ad.sampleRate;
            ad.close();
            this.post(l, r, rate);
          },
          error: (e) => { console.warn('decoder', e && e.message); },
        });
        this.decoder = dec;
        this.decoderKind = 'WebCodecs';
        return (frame, h) => {
          if (dec.state === 'closed') return;
          const cfg = `${h.sampleRate}/${h.channels}`;
          if (configured !== cfg) {
            dec.configure({ codec: probe.codec, sampleRate: h.sampleRate, numberOfChannels: h.channels });
            configured = cfg;
          }
          dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: ts, data: frame }));
          ts += Math.round(h.samples / h.sampleRate * 1e6);
        };
      }
    }
    this.decoderKind = 'decodeAudioData';
    // 2. decodeAudioData on runs of ~0.8 s; each run starts with the previous run's last two frames, and
    // what they decode to is dropped (the decoder's start-up), so the runs join without a gap.
    const OVERLAP = 2;
    let run = [], tail = [], busy = Promise.resolve();
    return (frame, h) => {
      run.push(frame.slice());
      if (run.length * h.samples / h.sampleRate < 0.8) return;
      const skipN = tail.length;                 // frames repeated from the previous run
      const frames = tail.concat(run);
      tail = run.slice(-OVERLAP);
      run = [];
      const bytes = new Uint8Array(frames.reduce((a, f) => a + f.length, 0));
      let o = 0; for (const f of frames) { bytes.set(f, o); o += f.length; }
      busy = busy.then(async () => {
        if (session !== this.session) return;
        try {
          const buf = await this.ctx.decodeAudioData(bytes.buffer);
          const skip = Math.min(buf.length, Math.round(skipN * h.samples / h.sampleRate * buf.sampleRate));
          const l = buf.getChannelData(0).slice(skip);
          const r = (buf.numberOfChannels > 1 ? buf.getChannelData(1) : buf.getChannelData(0)).slice(skip);
          if (session === this.session) this.player.port.postMessage({ type: 'pcm', l, r }, [l.buffer, r.buffer]);
        } catch (e) { /* skip this run */ }
      });
    };
  }
}

// ---------------------------------------------------------------- songs from Files

export class FilePlayer {
  constructor(ctx, out, onState) {
    this.ctx = ctx; this.out = out; this.onState = onState;
    this.files = []; this.index = -1; this.node = null; this.buffer = null;
    this.startedAt = 0; this.offset = 0; this.playing = false; this.session = 0;
  }
  setFiles(list) { this.files = [...list]; this.index = -1; }
  get name() {
    const f = this.files[this.index];
    return f ? f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ') : '';
  }
  stopNode() {
    if (this.node) { this.node.onended = null; try { this.node.stop(); } catch (e) { /* stopped */ } this.node.disconnect(); this.node = null; }
  }
  stop() { this.session++; this.stopNode(); this.playing = false; }
  async playIndex(i) {
    if (!this.files.length) return;
    this.stop();
    const session = this.session;
    this.index = ((i % this.files.length) + this.files.length) % this.files.length;
    this.onState('loading');
    try {
      const data = await this.files[this.index].arrayBuffer();
      const buf = await this.ctx.decodeAudioData(data);
      if (session !== this.session) return;
      this.buffer = buf; this.offset = 0;
      this.start();
    } catch (e) {
      if (session === this.session) { this.onState('error', 'decode'); setTimeout(() => { if (session === this.session) this.next(); }, 800); }
    }
  }
  start() {
    this.stopNode();
    const n = this.ctx.createBufferSource();
    n.buffer = this.buffer;
    n.connect(this.out);
    const session = this.session;
    n.onended = () => { if (session === this.session && this.playing) this.next(); };
    n.start(0, this.offset);
    this.node = n; this.startedAt = this.ctx.currentTime - this.offset; this.playing = true;
    this.onState('playing');
  }
  pause() {
    if (!this.playing) return;
    this.offset = this.ctx.currentTime - this.startedAt;
    this.playing = false;
    this.stopNode();
    this.onState('paused');
  }
  resume() { if (this.buffer && !this.playing) this.start(); else if (!this.buffer) this.playIndex(0); }
  next() { this.playIndex(this.index + 1); }
}
