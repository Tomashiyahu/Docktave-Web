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
  { id: 'rp', name: 'Radio Paradise', genre: 'Eclectic rock · pop', url: 'https://stream.radioparadise.com/mp3-128' },
  // metal, from around the world
  { id: 'metal', name: 'Metal Detector', genre: 'Metal · SomaFM, San Francisco', url: 'https://ice1.somafm.com/metal-128-mp3', soma: 'metal', group: 'metal' },
  { id: 'bobmetal', name: 'RADIO BOB! Metal', genre: 'Metal · Germany', url: 'https://streams.radiobob.de/bob-metal/mp3-192/streams.radiobob.de/', group: 'metal' },
  { id: 'bobwacken', name: 'BOB! Wacken', genre: 'Heavy metal · Wacken Open Air', url: 'https://streams.radiobob.de/bob-wacken/mp3-192/streams.radiobob.de/', group: 'metal' },
  // Israel
  { id: 'glglz', name: 'Galgalatz', genre: 'גלגלצ · hits', url: 'https://glzwizzlv.bynetcdn.com/glglz_mp3?awCollectionId=misc&awEpisodeId=glglz', group: 'israel' },
  { id: 'glz', name: 'Galei Tzahal', genre: 'גלי צה״ל', url: 'https://glzwizzlv.bynetcdn.com/glz_mp3?awCollectionId=misc&awEpisodeId=glz', group: 'israel' },
  { id: 'kan88', name: 'Kan 88', genre: 'כאן 88 · rock · alternative', url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/KAN_88.mp3', group: 'israel' },
  { id: 'kangimel', name: 'Kan Gimel', genre: 'כאן גימל · Israeli music', url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/KAN_GIMMEL.mp3', group: 'israel' },
  { id: 'kanbet', name: 'Kan Bet', genre: 'כאן ב · news · talk', url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/KAN_BET.mp3', group: 'israel' },
  { id: 'kanmusica', name: 'Kan Kol HaMusica', genre: 'כאן קול המוסיקה · classical', url: 'https://playerservices.streamtheworld.com/api/livestream-redirect/KAN_KOL_HAMUSICA.mp3', group: 'israel' },
  { id: 'eco99', name: 'Eco 99FM', genre: 'אקו 99 · pop', url: 'https://eco-live.mediacast.co.il/99fm_aac', group: 'israel' },
  { id: 'fm103', name: '103FM', genre: 'רדיו ללא הפסקה · talk', url: 'https://cdn.cybercdn.live/103FM/Live/icecast.audio', group: 'israel' },
  { id: 'fm102', name: 'Radio Tel Aviv 102FM', genre: 'רדיו תל אביב', url: 'https://102.livecdn.biz/102fm_aac', group: 'israel' },
  { id: 'fm100', name: 'Radios 100FM', genre: 'רדיוס 100 · dance · pop', url: 'https://cdn.cybercdn.live/Radios_100FM/Audio/icecast.audio', group: 'israel' },
  { id: 'nostalgia', name: 'Radios Nostalgia', genre: 'רדיוס נוסטלגיה · oldies', url: 'https://cdna.streamgates.net/radios-audio/Nostalgia_963fm/icecast.audio', group: 'israel' },
  { id: 'fm94', name: '94FM Galei Israel', genre: 'גלי ישראל', url: 'https://cdn.cybercdn.live/Galei_Israel/Live/icecast.audio', group: 'israel' },
  { id: 'haifa', name: 'Radio Haifa', genre: 'רדיו חיפה', url: 'https://1075.livecdn.biz/radiohaifa', group: 'israel' },
  { id: 'jerusalem', name: 'Radio Jerusalem 101', genre: 'רדיו ירושלים', url: 'https://radio.streamgates.net/stream/101fm', group: 'israel' },
  { id: 'fm90', name: 'Radio 90FM', genre: 'רדיו אמצע הדרך', url: 'https://cdn.cybercdn.live/Emtza_Haderech/Live_Audio/icecast.audio', group: 'israel' },
  { id: 'kolrega', name: 'Kol Rega', genre: 'קול רגע', url: 'https://cdn.cybercdn.live/Kol_Rega/Live_Audio/icecast.audio', group: 'israel' },
  { id: 'kolplay', name: 'Kol Play', genre: 'קול פליי · music', url: 'https://cdn.cybercdn.live/Kol_Barama/Music/icecast.audio', group: 'israel' },
  { id: 'zerock', name: 'Ze Rock', genre: 'זה רוק · rock', url: 'https://rocky.kupernet.com/stream', group: 'israel' },
];

/// The station lists behind the chips: featured (the world), Israel, metal.
export const GROUPS = {
  featured: STATIONS.filter((s) => !s.group),
  israel: STATIONS.filter((s) => s.group === 'israel'),
  metal: STATIONS.filter((s) => s.group === 'metal'),
};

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
    this.stats = { bytes: 0, frames: 0, decoded: 0, stage: 'connecting' };
    this.decoderKind = '–';
    this.onState('connecting');
    let res;
    try {
      res = await fetch(url, { signal: abort.signal });
    } catch (e) {
      // A refused cross-site read and a network failure look the same from here; offline is told apart.
      if (session === this.session) this.fail(abort.signal.aborted ? 'stopped' : navigator.onLine === false ? 'offline' : 'blocked');
      return;
    }
    if (session !== this.session) return;
    if (!res.ok || !res.body) { this.fail(`http ${res.status}`); return; }
    const type = (res.headers.get('content-type') || '').toLowerCase();
    if (type.includes('mpegurl') || type.includes('ogg') || type.includes('text/html')) { this.fail('format'); return; }
    const kind = type.includes('aac') || type.includes('mp4') ? 'aac' : 'mp3';
    this.stats.stage = 'receiving';
    this.onState('buffering');
    const splitter = new FrameSplitter(kind);
    const sink = await this.makeSink(kind, session);
    const reader = res.body.getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done || session !== this.session) break;
        this.stats.bytes += value.length;
        splitter.push(value, (frame, h) => { this.stats.frames++; sink(frame, h); });
        // bytes but no audio frames in them: not a stream this player understands
        if (this.stats.bytes > 200000 && this.stats.frames === 0) { this.fail('no audio frames'); reader.cancel().catch(() => {}); return; }
        if (this.stats.frames > 400 && this.stats.decoded === 0 && this.decoderKind.startsWith('decodeAudioData')) { this.fail('decode'); reader.cancel().catch(() => {}); return; }
      }
      if (session === this.session) this.fail('ended');
    } catch (e) {
      if (session === this.session) this.fail('network');
    }
  }

  fail(detail) {
    if (this.stats) this.stats.stage = `failed: ${detail}`;
    this.onState('error', detail);
  }

  /// Decoded samples (Float32 per channel, at `rate`) go to the player, resampled to the context's rate.
  post(l, r, rate) {
    this.stats.decoded += l.length;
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

  /// The best decoder there is, and a way back: if WebCodecs fails on this stream (an error, or nothing
  /// decoded after a few seconds of frames), the rest of it goes through decodeAudioData.
  async makeSink(kind, session) {
    this.rsPos = 0;
    const fallback = this.fallbackSink(session);
    let useFallback = true;
    const wc = await this.webCodecsSink(kind, session, () => {
      if (useFallback) return;
      useFallback = true;
      this.decoderKind = 'decodeAudioData (WebCodecs failed)';
    });
    if (wc) { useFallback = false; this.decoderKind = 'WebCodecs'; } else this.decoderKind = 'decodeAudioData';
    let frames = 0;
    return (frame, h) => {
      frames++;
      if (!useFallback && frames > 120 && this.stats.decoded === 0) { useFallback = true; this.decoderKind = 'decodeAudioData (WebCodecs silent)'; }
      if (useFallback) fallback(frame, h); else wc(frame, h);
    };
  }

  async webCodecsSink(kind, session, onFail) {
    if (typeof AudioDecoder === 'undefined' || typeof EncodedAudioChunk === 'undefined') return null;
    const codec = kind === 'aac' ? 'mp4a.40.2' : 'mp3';
    try { if (!(await AudioDecoder.isConfigSupported({ codec, sampleRate: 44100, numberOfChannels: 2 })).supported) return null; } catch (e) { return null; }
    let configured = null, ts = 0, dec = null;
    const make = () => new AudioDecoder({
      output: (ad) => {
        try {
          if (session === this.session) { const [l, r] = channels(ad); this.post(l, r, ad.sampleRate); }
        } catch (e) { onFail(); }
        ad.close();
      },
      error: () => onFail(),
    });
    try { dec = make(); } catch (e) { return null; }
    this.decoder = dec;
    return (frame, h) => {
      if (!dec || dec.state === 'closed') { onFail(); return; }
      const cfg = `${h.sampleRate}/${h.channels}`;
      try {
        if (configured !== cfg) { dec.configure({ codec, sampleRate: h.sampleRate, numberOfChannels: h.channels }); configured = cfg; }
        dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: ts, data: frame }));
      } catch (e) { onFail(); }
      ts += Math.round(h.samples / h.sampleRate * 1e6);
    };
  }

  /// decodeAudioData on runs of ~0.8 s; each run starts with the previous run's last two frames, and what
  /// they decode to is dropped (the decoder's start-up), so the runs join without a gap.
  fallbackSink(session) {
    const OVERLAP = 2;
    let run = [], tail = [], busy = Promise.resolve();
    return (frame, h) => {
      run.push(frame.slice());
      if (run.length * h.samples / h.sampleRate < 0.8) return;
      const skipN = tail.length;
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
          if (session === this.session) this.post(l, r, buf.sampleRate);
        } catch (e) { /* skip this run */ }
      });
    };
  }
}

/// The left and right channels of a decoded block, as Float32, whatever sample format the decoder chose.
function channels(ad) {
  const n = ad.numberOfFrames, ch = ad.numberOfChannels;
  try {
    const l = new Float32Array(n); ad.copyTo(l, { planeIndex: 0, format: 'f32-planar' });
    let r = l;
    if (ch > 1) { r = new Float32Array(n); ad.copyTo(r, { planeIndex: 1, format: 'f32-planar' }); }
    return [l, r];
  } catch (e) { /* convert by hand below */ }
  const f = ad.format || '';
  const planar = f.endsWith('-planar');
  const read = (Ctor, scale, plane, count) => { const a = new Ctor(count); ad.copyTo(a, { planeIndex: plane }); return Float32Array.from(a, (v) => v * scale); };
  const typed = f.startsWith('s16') ? [Int16Array, 1 / 32768] : f.startsWith('s32') ? [Int32Array, 1 / 2147483648]
    : f.startsWith('u8') ? [Uint8Array, 1 / 128] : [Float32Array, 1];
  const [Ctor, scale] = typed;
  let l, r;
  if (planar) { l = read(Ctor, scale, 0, n); r = ch > 1 ? read(Ctor, scale, 1, n) : l; }
  else {
    const all = read(Ctor, scale, 0, n * ch);
    l = new Float32Array(n); r = new Float32Array(n);
    for (let i = 0; i < n; i++) { l[i] = all[i * ch]; r[i] = ch > 1 ? all[i * ch + 1] : all[i * ch]; }
  }
  if (f.startsWith('u8')) { for (let i = 0; i < n; i++) { l[i] -= 1; if (r !== l) r[i] -= 1; } }
  return [l, r];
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
