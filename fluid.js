// Docktave Web: the liquid inside the glass. A port of Docktave 1.59's InkFluid (Jos Stam's stable fluids
// carrying coloured ink) and FluidView (plumes, eddies, notes, the start's surge), drawn with WebGL2.
// New on the phone: tilt and shake (DeviceMotion) slosh the ink, and a held icon keeps the liquid welling
// up under it.

const rand = (lo, hi) => lo + Math.random() * (hi - lo);

export class InkFluid {
  constructor(nx, ny) {
    this.nx = nx; this.ny = ny;
    const n = nx * ny;
    const z = () => new Float32Array(n);
    this.u = z(); this.v = z(); this.u0 = z(); this.v0 = z();
    this.p = z(); this.div = z(); this.curl = z();
    this.r = z(); this.g = z(); this.b = z(); this.r0 = z(); this.g0 = z(); this.b0 = z();
    this.fu = z(); this.fv = z();
    this.rgba = new Float32Array(n * 4);
    this.time = 0;
    this.inkLife = 3.0;
    this.buoyancy = 26;
    this.tiltX = 0;      // sideways pull on the ink, cells/s² per unit of ink (from the phone's tilt)
    this.tiltY = 0;
  }

  each(x, y, radius, body) {
    const nx = this.nx, ny = this.ny;
    const cx = x * (nx - 1), cy = y * (ny - 1);
    const i0 = Math.max(0, Math.floor(cx - 2.5 * radius)), i1 = Math.min(nx - 1, Math.floor(cx + 2.5 * radius));
    const j0 = Math.max(0, Math.floor(cy - 2.5 * radius)), j1 = Math.min(ny - 1, Math.floor(cy + 2.5 * radius));
    if (i0 > i1 || j0 > j1) return;
    const rr = radius * radius;
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
      const dx = i - cx, dy = j - cy;
      body(j * nx + i, Math.exp(-(dx * dx + dy * dy) / rr), dx, dy);
    }
  }
  push(x, y, radius, vx, vy) { const u = this.u, v = this.v; this.each(x, y, radius, (k, w) => { u[k] += vx * w; v[k] += vy * w; }); }
  burst(x, y, radius, speed) {
    const u = this.u, v = this.v;
    this.each(x, y, radius, (k, w, dx, dy) => {
      const d = Math.max(0.5, Math.hypot(dx, dy));
      u[k] += speed * w * dx / d; v[k] += speed * w * dy / d * 0.6;
    });
  }
  swirl(x, y, radius, speed) {
    const u = this.u, v = this.v;
    this.each(x, y, radius, (k, w, dx, dy) => {
      const d = Math.max(0.5, Math.hypot(dx, dy));
      u[k] += -speed * w * dy / d; v[k] += speed * w * dx / d;
    });
  }
  ink(x, y, radius, c, amount) {
    const r = this.r, g = this.g, b = this.b;
    this.each(x, y, radius, (k, w) => {
      const a = amount * w;
      r[k] = Math.min(1.6, r[k] + c[0] * a); g[k] = Math.min(1.6, g[k] + c[1] * a); b[k] = Math.min(1.6, b[k] + c[2] * a);
    });
  }

  idx(i, j) { const nx = this.nx, ny = this.ny; return Math.min(ny - 1, Math.max(0, j)) * nx + Math.min(nx - 1, Math.max(0, i)); }
  sample(f, x, y) {
    const nx = this.nx, ny = this.ny;
    const xc = Math.min(Math.max(x, 0), nx - 1.001), yc = Math.min(Math.max(y, 0), ny - 1.001);
    const i0 = xc | 0, j0 = yc | 0, fx = xc - i0, fy = yc - j0, k = j0 * nx + i0;
    return (f[k] * (1 - fx) + f[k + 1] * fx) * (1 - fy) + (f[k + nx] * (1 - fx) + f[k + nx + 1] * fx) * fy;
  }
  static hash(i, j, k) {
    let h = (Math.imul(i, 374761393) + Math.imul(j, 668265263) + Math.imul(k, 2147483647)) >>> 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
    return (h & 0xffff) / 65535;
  }
  noise(x, y, z) {
    const H = InkFluid.hash;
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = x - xi, yf = y - yi, zf = z - zi;
    const sx = xf * xf * (3 - 2 * xf), sy = yf * yf * (3 - 2 * yf), sz = zf * zf * (3 - 2 * zf);
    const L = (a, b, t) => a + (b - a) * t;
    const c00 = L(H(xi, yi, zi), H(xi + 1, yi, zi), sx), c10 = L(H(xi, yi + 1, zi), H(xi + 1, yi + 1, zi), sx);
    const c01 = L(H(xi, yi, zi + 1), H(xi + 1, yi, zi + 1), sx), c11 = L(H(xi, yi + 1, zi + 1), H(xi + 1, yi + 1, zi + 1), sx);
    return L(L(c00, c10, sy), L(c01, c11, sy), sz);
  }

  step(rawDt, energy) {
    const dt = Math.min(rawDt, 1 / 30);
    this.time += dt;
    const { nx, ny, u, v, fu, fv, r, g, b, curl } = this;
    const n = nx * ny;
    // cells are about the Mac's size, so the swirls keep the Mac's scale per cell
    const sx = 0.055, sy = 0.16;
    const flowTime = this.time * (0.12 + 0.35 * energy);
    const strength = 18 + 90 * energy;
    const e = 0.35;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = i * sx, y = j * sy;
      const dpdy = this.noise(x, y + e, flowTime) - this.noise(x, y - e, flowTime);
      const dpdx = this.noise(x + e, y, flowTime) - this.noise(x - e, y, flowTime);
      const k = j * nx + i;
      const inkHere = (r[k] + g[k] + b[k]) * 0.33;
      u[k] += (dpdy * strength * 0.35 + this.tiltX * inkHere + fu[k]) * dt;
      v[k] += (-dpdx * strength * 0.5 + (this.buoyancy + this.tiltY) * inkHere + fv[k]) * dt;
      fu[k] = 0; fv[k] = 0;
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      curl[j * nx + i] = 0.5 * ((v[this.idx(i + 1, j)] - v[this.idx(i - 1, j)]) - (u[this.idx(i, j + 1)] - u[this.idx(i, j - 1)]));
    }
    const eps = 1.5;
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i;
      const gx = 0.5 * (Math.abs(curl[k + 1]) - Math.abs(curl[k - 1]));
      const gy = 0.5 * (Math.abs(curl[k + nx]) - Math.abs(curl[k - nx]));
      const len = Math.max(1e-4, Math.hypot(gx, gy));
      u[k] += eps * (gy / len) * curl[k] * dt;
      v[k] -= eps * (gx / len) * curl[k] * dt;
    }
    this.u0.set(u); this.v0.set(v);
    const u0 = this.u0, v0 = this.v0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const x = i - dt * u0[k], y = j - dt * v0[k];
      u[k] = this.sample(u0, x, y); v[k] = this.sample(v0, x, y);
    }
    this.project();
    const fX = Math.exp(-dt * 1.8), fY = Math.exp(-dt * 0.9);
    for (let k = 0; k < n; k++) { u[k] *= fX; v[k] *= fY; }
    for (let j = 0; j < ny; j++) { u[j * nx] = 0; u[j * nx + nx - 1] = 0; }
    for (let i = 0; i < nx; i++) { v[i] = 0; v[(ny - 1) * nx + i] = 0; }
    this.r0.set(r); this.g0.set(g); this.b0.set(b);
    const fade = Math.exp(-dt / this.inkLife);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const x = i - dt * u[k], y = j - dt * v[k];
      r[k] = this.sample(this.r0, x, y) * fade;
      g[k] = this.sample(this.g0, x, y) * fade;
      b[k] = this.sample(this.b0, x, y) * fade;
    }
    const out = this.rgba;
    for (let k = 0; k < n; k++) {
      out[k * 4] = r[k]; out[k * 4 + 1] = g[k]; out[k * 4 + 2] = b[k];
      out[k * 4 + 3] = Math.hypot(u[k], v[k]);
    }
  }

  project() {
    const { nx, ny, u, v, p, div } = this;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      div[k] = 0.5 * ((u[this.idx(i + 1, j)] - u[this.idx(i - 1, j)]) + (v[this.idx(i, j + 1)] - v[this.idx(i, j - 1)]));
      p[k] = 0;
    }
    for (let it = 0; it < 20; it++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      p[j * nx + i] = (p[this.idx(i - 1, j)] + p[this.idx(i + 1, j)] + p[this.idx(i, j - 1)] + p[this.idx(i, j + 1)] - div[j * nx + i]) * 0.25;
    }
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      u[k] -= 0.5 * (p[this.idx(i + 1, j)] - p[this.idx(i - 1, j)]);
      v[k] -= 0.5 * (p[this.idx(i, j + 1)] - p[this.idx(i, j - 1)]);
    }
  }
}

// ---------------------------------------------------------------------------------------------
// The shader: Docktave 1.59's fluid_fragment, without the looper's light.

const VERT = `#version 300 es
in vec2 p;
out vec2 uv;
void main() { uv = p; gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0); }`;

const FRAG = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 outColor;
uniform sampler2D ink;
uniform vec2 inkSize;
uniform vec4 size;   // w, h (px), outset (px), radius (px)
uniform vec4 time;   // clock, presence, level, scale
uniform vec4 sweep;  // start band progress (<0 none), kick pulse
uniform vec4 wave0; uniform vec4 wave1; uniform vec4 wave2;
float sdRound(vec2 p, vec2 b, float r) { vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
vec4 F(vec2 g) { vec2 c = clamp(g, 0.0, 1.0) * (inkSize - 1.0) + 0.5; return texture(ink, c / inkSize); }
float luma(vec3 c) { return max(c.r, max(c.g, c.b)); }
vec3 tone(vec3 k) { return 1.0 - exp(-k * 1.7); }
void main() {
  float s = time.w;
  vec2 px = uv * size.xy;
  vec2 c = size.xy * 0.5;
  vec2 hb = max(c - vec2(size.z), vec2(1.0));
  float d = sdRound(px - c, hb, min(size.w, hb.y));
  float inside = 1.0 - smoothstep(-1.0 * s, 0.5 * s, d);
  if (inside <= 0.0) { outColor = vec4(0.0); return; }
  vec2 g = (px - (c - hb)) / (2.0 * hb);
  float t = time.x;
  vec4 q = F(g);
  vec3 col = tone(q.rgb);
  float ex = 1.0 / (inkSize.x - 1.0), ey = 1.0 / (inkSize.y - 1.0);
  vec3 glow = (tone(F(g + vec2(4.0 * ex, 0.0)).rgb) + tone(F(g - vec2(4.0 * ex, 0.0)).rgb)
             + tone(F(g + vec2(0.0, 2.0 * ey)).rgb) + tone(F(g - vec2(0.0, 2.0 * ey)).rgb)) * 0.25;
  float gx = luma(tone(F(g + vec2(ex, 0.0)).rgb)) - luma(tone(F(g - vec2(ex, 0.0)).rgb));
  float gy = luma(tone(F(g + vec2(0.0, ey)).rgb)) - luma(tone(F(g - vec2(0.0, ey)).rgb));
  vec3 n = normalize(vec3(-gx * 4.0, -gy * 1.6, 1.0));
  vec3 L = normalize(vec3(-0.35, 0.65, 0.68));
  float glint = pow(max(0.0, dot(reflect(-L, n), vec3(0.0, 0.0, 1.0))), 26.0) * (0.35 + luma(col));
  float streak = clamp((q.a - 6.0) * 0.015, 0.0, 0.25) * luma(col);
  vec3 rgb = col * 0.85 + glow * 0.22 + vec3(1.0) * (glint * 0.32 + streak);
  rgb += vec3(0.55, 0.62, 1.0) * (0.025 + 0.04 * time.z);
  rgb *= 1.0 + 0.12 * sweep.y;
  rgb += vec3(1.0) * exp(-(1.0 - g.y) / 0.08) * 0.10 * (0.3 + luma(col));
  rgb *= 1.0 - 0.18 * exp(-g.y / 0.15);
  if (sweep.x >= 0.0) {
    float front = mix(-0.3, 1.3, sweep.x);
    float k = (g.y - front) / 0.18;
    rgb += vec3(0.95, 0.9, 1.0) * exp(-k * k) * sin(3.14159 * clamp(sweep.x, 0.0, 1.0)) * 0.8;
  }
  vec4 waves[3]; waves[0] = wave0; waves[1] = wave1; waves[2] = wave2;
  for (int i = 0; i < 3; i++) {
    vec4 w = waves[i];
    if (w.x < 0.0) continue;
    float rise = 1.0 - pow(1.0 - clamp(w.x / 0.55, 0.0, 1.0), 2.0);
    float front = mix(-0.25, 1.45, rise);
    float washed = smoothstep(front, front - 0.38, g.y);
    float fade = 1.0 - smoothstep(0.5, 1.0, w.x);
    vec3 tinted = w.yzw * (0.4 + 0.75 * luma(rgb));
    rgb = mix(rgb, tinted, clamp(washed * fade * 0.82, 0.0, 1.0));
    float k = (g.y - front + 0.06) / 0.16;
    rgb += w.yzw * exp(-k * k) * (1.0 - smoothstep(0.3, 0.7, w.x)) * 0.35;
  }
  float alpha = clamp(luma(rgb), 0.0, 0.8);
  rgb = min(rgb, vec3(alpha));
  outColor = vec4(rgb, alpha) * inside * time.y;
}`;

const PALETTE = [[0.33, 0.56, 1.00], [0.64, 0.46, 1.00], [1.00, 0.48, 0.72], [1.00, 0.68, 0.42], [0.40, 0.84, 1.00]];

export class FluidView {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = { env: [0, 0, 0, 0], flash: [0, 0, 0, 0], level: 0, clock: 0 };
    this.hue = 0;
    this.brightness = 0;
    this.budget = [0, 0, 0];
    this.lastPlumeX = 0.5;
    this.emitters = [0.2, 0.5, 0.8];
    this.specSlow = new Float32Array(24);
    this.sweepStart = -1;
    this.surgeUntil = -1;
    this.waves = [];
    this.presence = 0;
    this.eddies = [
      { home: 0.14, angle: 0.0, spin: 1, reach: 0.045, group: 0, size: 4.2, pulse: 0 },
      { home: 0.38, angle: 2.1, spin: -1, reach: 0.040, group: 1, size: 3.2, pulse: 0 },
      { home: 0.55, angle: 4.0, spin: 1, reach: 0.050, group: 0, size: 4.0, pulse: 0 },
      { home: 0.74, angle: 1.0, spin: -1, reach: 0.040, group: 1, size: 3.0, pulse: 0 },
      { home: 0.90, angle: 3.3, spin: 1, reach: 0.035, group: 2, size: 2.4, pulse: 0 },
    ];
    this.fluid = null;
    this.initGL();
  }

  /// The grid follows the glass's proportions: 14 rows, cells about as wide as the Mac's.
  resize(cssW, cssH, radius) {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.cssW = cssW; this.cssH = cssH; this.radius = radius; this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(cssW * dpr));
    this.canvas.height = Math.max(1, Math.round(cssH * dpr));
    const ny = 14;
    const nx = Math.max(40, Math.min(160, Math.round(ny * (cssW / cssH) * 1.2)));
    if (!this.fluid || this.fluid.nx !== nx) {
      this.fluid = new InkFluid(nx, ny);
      if (this.gl) this.allocTexture();
    }
  }

  initGL() {
    const gl = this.canvas.getContext('webgl2', { premultipliedAlpha: true, alpha: true, antialias: false });
    this.gl = gl;
    if (!gl) return;
    const sh = (type, src) => {
      const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(s));
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VERT));
    gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(prog));
    this.prog = prog;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    this.u = {};
    for (const name of ['ink', 'inkSize', 'size', 'time', 'sweep', 'wave0', 'wave1', 'wave2']) this.u[name] = gl.getUniformLocation(prog, name);
    this.tex = gl.createTexture();
  }

  allocTexture() {
    const gl = this.gl;
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, this.fluid.nx, this.fluid.ny, 0, gl.RGBA, gl.FLOAT, null);
  }

  color(x) {
    const n = PALETTE.length;
    let h = ((x * 0.8 + this.hue + 0.25 * this.brightness) % 1 + 1) % 1 * n;
    const i = Math.floor(h) % n, j = (i + 1) % n, t = h - Math.floor(h);
    return [0, 1, 2].map((c) => PALETTE[i][c] * (1 - t) + PALETTE[j][c] * t);
  }

  // ---- what the music and the hands do to it ----

  hit(kind, s) {
    this.state.flash[kind] = Math.max(this.state.flash[kind], s);
    if (!this.fluid) return;
    if (kind === 0) { this.plume(0, 0.6 + 0.4 * s); this.swell(0, s); }
    else if (kind === 1) this.fluid.burst(rand(0.2, 0.8), 0.2, 9, 10 * s);
    else if (kind === 2) this.swell(1, s);
    else { this.swell(2, 0.5 * s); if (s > 0.5) this.plume(2, 0.5 * s); }
  }
  swell(group, strength) {
    const ids = this.eddies.map((e, i) => (e.group === group ? i : -1)).filter((i) => i >= 0);
    if (!ids.length) return;
    const e = this.eddies[ids[Math.floor(Math.random() * ids.length)]];
    e.pulse = Math.min(1, e.pulse + strength);
    this.fluid.burst(e.home, 0.5, e.size * 1.4, 18 * strength);
  }
  plume(group, strength) {
    let x = rand(0.05, 0.95);
    if (Math.abs(x - this.lastPlumeX) < 0.12) x = ((x + 0.5) % 0.9) + 0.05;
    this.lastPlumeX = x;
    const radius = [3.4, 2.6, 1.9][group], lift = [1.0, 1.2, 1.4][group], rich = [1.0, 0.8, 0.6][group];
    this.fluid.push(x, 0.04, radius, rand(-3, 3), (14 + 30 * strength) * lift);
    this.fluid.ink(x, 0.08, radius * 0.9, this.color(x + 0.12 * group), (0.16 + 0.34 * strength) * rich);
  }
  /// A note played on an icon: a bright plume at x (0…1 across the glass).
  note(x, s) {
    if (!this.fluid) return;
    const fx = Math.min(0.98, Math.max(0.02, x));
    this.fluid.push(fx, 0.03, 2.8, rand(-4, 4), 36 + 40 * s);
    this.fluid.swirl(fx, 0.35, 2.4, (Math.random() < 0.5 ? -1 : 1) * 18 * s);
    this.fluid.ink(fx, 0.08, 2.6, this.color(fx + 0.3), 0.32 + 0.4 * s);
  }
  /// A held icon: the liquid keeps welling up under it (call every frame).
  sustain(x, s, dt) {
    if (!this.fluid) return;
    const fx = Math.min(0.97, Math.max(0.03, x));
    this.fluid.push(fx + rand(-0.02, 0.02), 0.04, 2.2, rand(-3, 3), 20 + 34 * s);
    this.fluid.ink(fx, 0.06, 2.0, this.color(fx + 0.3), dt * (0.9 + 1.6 * s));
  }
  colorWave(rgb) {
    this.waves.push({ start: this.state.clock, color: rgb });
    if (this.waves.length > 3) this.waves.shift();
  }
  sweepUp() {
    this.sweepStart = this.state.clock;
    this.surgeUntil = this.state.clock + 0.45;
  }
  /// The phone's tilt and jolts, in m/s² along the glass (x: to the right, y: up the screen).
  motion(tiltX, tiltY, jerkX, jerkY) {
    if (!this.fluid) return;
    this.fluid.tiltX = tiltX * 5;
    this.fluid.tiltY = tiltY * 2.2;
    const j = Math.hypot(jerkX, jerkY);
    if (j > 1.2) {
      // a jolt: the liquid lags behind the glass, so it is pushed the other way
      for (let i = 0; i < 6; i++) {
        const x = (i + rand(0.1, 0.9)) / 6;
        this.fluid.push(x, rand(0.2, 0.8), 3.2, -jerkX * 9, -jerkY * 6);
      }
    }
  }

  update(dt, audio) {
    const st = this.state;
    st.clock += dt;
    st.level += (audio.level - st.level) * (1 - Math.exp(-dt / 0.15));
    for (let b = 0; b < 4; b++) {
      const target = audio.env[b] || 0;
      const tau = target > st.env[b] ? 0.02 : 0.25;
      st.env[b] += (target - st.env[b]) * (1 - Math.exp(-dt / tau));
      st.flash[b] *= Math.exp(-dt / 0.15);
    }
    this.hue = (this.hue + dt * (0.01 + 0.03 * st.level)) % 1;
    const fluid = this.fluid;
    if (!fluid) return;

    for (const w of this.waves) if (st.clock - w.start < 0.5) {
      for (let i = 0; i < 6; i++) {
        const x = (i + rand(0.1, 0.9)) / 6;
        fluid.push(x, 0, 2.4, rand(-8, 8), 85);
        fluid.ink(x, 0.05, 2.2, w.color, 0.4);
      }
    }
    if (st.clock < this.surgeUntil) {
      for (let i = 0; i < 10; i++) {
        const x = (i + rand(0.1, 0.9)) / 10;
        fluid.push(x, 0, 2.4, rand(-10, 10), 120);
        fluid.ink(x, 0.05, 2.2, this.color(x), 0.5);
      }
    }
    const spec = audio.spec;
    const groups = [0, 0, 0], rises = [0, 0, 0];
    if (spec && spec.length === 24) {
      let weighted = 0, total = 0;
      for (let b = 0; b < 24; b++) {
        weighted += b * spec[b]; total += spec[b];
        this.specSlow[b] += (spec[b] - this.specSlow[b]) * Math.min(1, dt / 0.35);
      }
      [[0, 7], [7, 15], [15, 24]].forEach(([lo, hi], gi) => {
        let v = 0, sl = 0;
        for (let b = lo; b < hi; b++) { v += spec[b]; sl += this.specSlow[b]; }
        groups[gi] = v / (hi - lo);
        rises[gi] = Math.max(0, (v - sl) / (hi - lo));
      });
      if (total > 0.05) this.brightness += (weighted / total / 23 - this.brightness) * Math.min(1, dt / 2.5);
    }
    const low = Math.max(st.env[0], st.env[1]);
    const energy = Math.min(1, st.level * 1.2 + low * 0.4);

    // eddies: each turns around its own spot, carrying one part of the music
    this.eddies.forEach((e, i) => {
      const value = groups[e.group], rise = rises[e.group];
      e.angle += dt * e.spin * (0.5 + 2.2 * energy + 3 * rise);
      e.home = Math.min(0.93, Math.max(0.07, e.home + dt * 0.006 * Math.sin(e.angle * 0.13 + i)));
      e.pulse = Math.max(0, e.pulse - dt * 2.5);
      const x = e.home + e.reach * Math.cos(e.angle);
      const y = 0.5 + 0.28 * Math.sin(e.angle * 1.3);
      const tx = -Math.sin(e.angle) * e.spin, ty = Math.cos(e.angle * 1.3) * 1.3 * e.spin;
      const stir = 10 + 40 * value + 30 * e.pulse;
      fluid.push(x, y, e.size * (1 + 0.4 * e.pulse), tx * stir * 0.5, ty * stir);
      fluid.ink(x, y, e.size * 0.8, this.color(x + 0.12 * e.group), dt * (0.12 + 0.85 * value) + 0.10 * rise);
    });
    for (let gi = 0; gi < 3; gi++) {
      this.budget[gi] += dt * (0.15 + 1.6 * groups[gi] + 9 * rises[gi]) * [0.5, 0.4, 0.3][gi];
      if (this.budget[gi] >= 1) { this.budget[gi] -= 1; this.plume(gi, Math.min(1, groups[gi] + 2 * rises[gi])); }
    }
    for (let e = 0; e < this.emitters.length; e++) {
      this.emitters[e] = Math.min(0.95, Math.max(0.05, this.emitters[e] + rand(-0.002, 0.002)));
      fluid.ink(this.emitters[e], rand(0.1, 0.3), 2.4, this.color(this.emitters[e]), dt * (0.12 + 0.5 * energy));
    }
    fluid.step(dt, energy);
    this.presence = Math.min(1, this.presence + dt / 0.4);
    this.draw();
  }

  draw() {
    const gl = this.gl;
    if (!gl || !this.fluid) return;
    const f = this.fluid, st = this.state;
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.tex);
    gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, f.nx, f.ny, gl.RGBA, gl.FLOAT, f.rgba);
    gl.uniform1i(this.u.ink, 0);
    gl.uniform2f(this.u.inkSize, f.nx, f.ny);
    gl.uniform4f(this.u.size, this.canvas.width, this.canvas.height, 0, this.radius * this.dpr);
    gl.uniform4f(this.u.time, st.clock, this.presence, st.level, this.dpr);
    let progress = -1;
    if (this.sweepStart >= 0) {
      progress = (st.clock - this.sweepStart) / 0.8;
      if (progress > 1) { this.sweepStart = -1; progress = -1; }
    }
    gl.uniform4f(this.u.sweep, progress, st.flash[0], 0, 0);
    this.waves = this.waves.filter((w) => st.clock - w.start <= 1.4);
    const names = ['wave0', 'wave1', 'wave2'];
    for (let i = 0; i < 3; i++) {
      const w = this.waves[i];
      if (w) gl.uniform4f(this.u[names[i]], (st.clock - w.start) / 1.4, w.color[0], w.color[1], w.color[2]);
      else gl.uniform4f(this.u[names[i]], -1, 0, 0, 0);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
