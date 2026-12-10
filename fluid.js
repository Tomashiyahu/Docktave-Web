// Docktave Web: the liquid. One fluid fills the whole screen (Docktave 1.59's InkFluid: Jos Stam's stable
// fluids carrying coloured ink), and the Dock is where the music enters it: beats well up from the Dock's
// rim as plumes that float up through the screen, eddies turn just above it, a held icon keeps a column of
// colour rising, and flying icons drag the liquid along with them.
// The ink is lighter than the liquid and floats up. Fingers move it: a drag pulls the liquid along, a tap
// sends a ripple out, and a finger held still makes colour well up and swirl under it.

const rand = (lo, hi) => lo + Math.random() * (hi - lo);

export class InkFluid {
  constructor(nx, ny) {
    this.nx = nx; this.ny = ny;
    const n = nx * ny;
    const z = () => new Float32Array(n);
    this.u = z(); this.v = z(); this.u0 = z(); this.v0 = z();
    this.p = z(); this.div = z(); this.curl = z();
    this.r = z(); this.g = z(); this.b = z(); this.r0 = z(); this.g0 = z(); this.b0 = z();
    this.rgba = new Float32Array(n * 4);
    this.time = 0;
    this.inkLife = 5.0;
    this.buoyancy = 30;
    this.upX = 0; this.upY = 1;          // which way the ink floats (screen coordinates, y up)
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
  /// Pull the liquid toward a velocity (a finger dragging through it): blends instead of adding, so a
  /// stroke sampled many times over is as strong as one sampled once.
  drag(x, y, radius, vx, vy, amount) {
    const u = this.u, v = this.v;
    this.each(x, y, radius, (k, w) => { const a = Math.min(1, w * amount); u[k] += (vx - u[k]) * a; v[k] += (vy - v[k]) * a; });
  }
  burst(x, y, radius, speed) {
    const u = this.u, v = this.v;
    this.each(x, y, radius, (k, w, dx, dy) => {
      const d = Math.max(0.5, Math.hypot(dx, dy));
      u[k] += speed * w * dx / d; v[k] += speed * w * dy / d;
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
    const { nx, ny, u, v, r, g, b, curl } = this;
    const n = nx * ny;
    // 1. its own motion: the curl of a drifting noise field; and the ink floats "up"
    const flowTime = this.time * (0.10 + 0.30 * energy);
    const strength = 10 + 50 * energy;
    const e = 0.35, sc = 0.085;
    const bx = this.buoyancy * this.upX, by = this.buoyancy * this.upY;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const x = i * sc, y = j * sc;
      const dpdy = this.noise(x, y + e, flowTime) - this.noise(x, y - e, flowTime);
      const dpdx = this.noise(x + e, y, flowTime) - this.noise(x - e, y, flowTime);
      const k = j * nx + i;
      const inkHere = (r[k] + g[k] + b[k]) * 0.33;
      u[k] += (dpdy * strength * 0.5 + bx * inkHere) * dt;
      v[k] += (-dpdx * strength * 0.5 + by * inkHere) * dt;
    }
    // 2. vorticity confinement: small eddies live on
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      curl[j * nx + i] = 0.5 * ((v[this.idx(i + 1, j)] - v[this.idx(i - 1, j)]) - (u[this.idx(i, j + 1)] - u[this.idx(i, j - 1)]));
    }
    const eps = 1.6;
    for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
      const k = j * nx + i;
      const gx = 0.5 * (Math.abs(curl[k + 1]) - Math.abs(curl[k - 1]));
      const gy = 0.5 * (Math.abs(curl[k + nx]) - Math.abs(curl[k - nx]));
      const len = Math.max(1e-4, Math.hypot(gx, gy));
      u[k] += eps * (gy / len) * curl[k] * dt;
      v[k] -= eps * (gx / len) * curl[k] * dt;
    }
    // 3. move the velocity with itself, make it incompressible
    this.u0.set(u); this.v0.set(v);
    const u0 = this.u0, v0 = this.v0;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const x = i - dt * u0[k], y = j - dt * v0[k];
      u[k] = this.sample(u0, x, y); v[k] = this.sample(v0, x, y);
    }
    this.project();
    // 4. friction, and the screen's edges are walls
    const f = Math.exp(-dt * 1.1);
    for (let k = 0; k < n; k++) { u[k] *= f; v[k] *= f; }
    for (let j = 0; j < ny; j++) { u[j * nx] = 0; u[j * nx + nx - 1] = 0; }
    for (let i = 0; i < nx; i++) { v[i] = 0; v[(ny - 1) * nx + i] = 0; }
    // 5. carry the ink, and let it fade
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
    for (let it = 0; it < 16; it++) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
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
// The look: Docktave 1.59's fluid shader, for the whole screen, laid over each theme's scene.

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
uniform vec4 time;   // clock, presence, level, opacity
uniform vec4 sweep;  // start band progress (<0 none), kick pulse
uniform vec3 tint;   // the theme's resting light
uniform vec4 wave0; uniform vec4 wave1; uniform vec4 wave2;
vec4 F(vec2 g) { vec2 c = clamp(g, 0.0, 1.0) * (inkSize - 1.0) + 0.5; return texture(ink, c / inkSize); }
float luma(vec3 c) { return max(c.r, max(c.g, c.b)); }
vec3 tone(vec3 k) { return 1.0 - exp(-k * 1.7); }
void main() {
  vec2 g = uv;
  vec4 q = F(g);
  vec3 col = tone(q.rgb);
  float ex = 1.0 / (inkSize.x - 1.0), ey = 1.0 / (inkSize.y - 1.0);
  vec3 glow = (tone(F(g + vec2(2.0 * ex, 0.0)).rgb) + tone(F(g - vec2(2.0 * ex, 0.0)).rgb)
             + tone(F(g + vec2(0.0, 2.0 * ey)).rgb) + tone(F(g - vec2(0.0, 2.0 * ey)).rgb)) * 0.25;
  float gx = luma(tone(F(g + vec2(ex, 0.0)).rgb)) - luma(tone(F(g - vec2(ex, 0.0)).rgb));
  float gy = luma(tone(F(g + vec2(0.0, ey)).rgb)) - luma(tone(F(g - vec2(0.0, ey)).rgb));
  vec3 n = normalize(vec3(-gx * 3.0, -gy * 3.0, 1.0));
  vec3 L = normalize(vec3(-0.35, 0.65, 0.68));
  float glint = pow(max(0.0, dot(reflect(-L, n), vec3(0.0, 0.0, 1.0))), 22.0) * (0.35 + luma(col));
  float streak = clamp((q.a - 6.0) * 0.012, 0.0, 0.2) * luma(col);
  vec3 rgb = col * 0.85 + glow * 0.25 + vec3(1.0) * (glint * 0.30 + streak);
  rgb += tint * (0.5 + time.z);
  rgb *= 1.0 + 0.12 * sweep.y;
  if (sweep.x >= 0.0) {
    float front = mix(-0.3, 1.3, sweep.x);
    float k = (g.y - front) / 0.12;
    rgb += vec3(0.95, 0.9, 1.0) * exp(-k * k) * sin(3.14159 * clamp(sweep.x, 0.0, 1.0)) * 0.7;
  }
  vec4 waves[3]; waves[0] = wave0; waves[1] = wave1; waves[2] = wave2;
  for (int i = 0; i < 3; i++) {
    vec4 w = waves[i];
    if (w.x < 0.0) continue;
    float rise = 1.0 - pow(1.0 - clamp(w.x / 0.55, 0.0, 1.0), 2.0);
    float front = mix(-0.25, 1.45, rise);
    float washed = smoothstep(front, front - 0.3, g.y);
    float fade = 1.0 - smoothstep(0.5, 1.0, w.x);
    rgb = mix(rgb, w.yzw * (0.4 + 0.75 * luma(rgb)), clamp(washed * fade * 0.6, 0.0, 1.0));
    float k = (g.y - front + 0.04) / 0.10;
    rgb += w.yzw * exp(-k * k) * (1.0 - smoothstep(0.3, 0.7, w.x)) * 0.35;
  }
  float alpha = clamp(luma(rgb), 0.0, 0.85);
  rgb = min(rgb, vec3(alpha));
  outColor = vec4(rgb, alpha) * time.w * time.y;
}`;

export class FluidView {
  constructor(canvas) {
    this.canvas = canvas;
    this.state = { env: [0, 0, 0, 0], flash: [0, 0, 0, 0], level: 0, clock: 0 };
    this.hue = 0;
    this.brightness = 0;
    this.budget = [0, 0, 0];
    this.lastPlumeX = 0.5;
    this.specSlow = new Float32Array(24);
    this.sweepStart = -1;
    this.surgeUntil = -1;
    this.waves = [];
    this.presence = 0;
    this.paletteA = [[1, 1, 1]]; this.paletteB = null; this.mix = 0;
    this.opacity = 0.85; this.tint = [0.02, 0.02, 0.04];
    this.up = [0, 1];
    this.eddies = [];
    this.fluid = null;
    this.initGL();
  }

  /// The screen in CSS pixels, and the Dock's place on it (from the top).
  resize(W, H, dock) {
    this.W = W; this.H = H; this.dock = dock;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.canvas.width = Math.max(1, Math.round(W * dpr));
    this.canvas.height = Math.max(1, Math.round(H * dpr));
    let cellPx = 11;
    while ((W / cellPx) * (H / cellPx) > 4200) cellPx += 1;
    this.cellPx = cellPx;
    const nx = Math.max(16, Math.round(W / cellPx)), ny = Math.max(16, Math.round(H / cellPx));
    if (!this.fluid || this.fluid.nx !== nx || this.fluid.ny !== ny) {
      this.fluid = new InkFluid(nx, ny);
      if (this.gl) this.allocTexture();
    }
    // eddies turning just above the Dock, each carrying one part of the music
    const n = 5;
    this.eddies = Array.from({ length: n }, (_, i) => ({
      home: (i + 0.5) / n, angle: i * 2.1, spin: i % 2 ? -1 : 1, reach: 0.05,
      group: [0, 1, 0, 1, 2][i], size: [3.2, 2.6, 3.0, 2.4, 2.0][i], pulse: 0,
    }));
  }

  // screen (CSS px, from the top) -> fluid (0…1, y up)
  fx(px) { return px / this.W; }
  fy(py) { return 1 - py / this.H; }
  /// along the Dock's rim: t = 0…1 from its left end to its right
  rimX(t) { return this.fx(this.dock.left + t * this.dock.width); }
  rimY(lift = 0) { return this.fy(this.dock.top) + lift; }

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
    for (const name of ['ink', 'inkSize', 'time', 'sweep', 'tint', 'wave0', 'wave1', 'wave2']) this.u[name] = gl.getUniformLocation(prog, name);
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

  /// The theme's look: its ink colours (b mixed in by `mix` while a new theme slides in), opacity and light.
  setLook(a, b, mix) {
    this.paletteA = a.palette; this.paletteB = b ? b.palette : null; this.mix = b ? mix : 0;
    const m = this.mix;
    this.opacity = a.liquidOpacity + (b ? (b.liquidOpacity - a.liquidOpacity) * m : 0);
    this.tint = a.liquidTint.map((v, i) => v + (b ? (b.liquidTint[i] - v) * m : 0));
  }

  color(x) {
    const pick = (pal) => {
      const n = pal.length;
      const h = ((x * 0.8 + this.hue + 0.25 * this.brightness) % 1 + 1) % 1 * n;
      const i = Math.floor(h) % n, j = (i + 1) % n, t = h - Math.floor(h);
      return [0, 1, 2].map((c) => pal[i][c] * (1 - t) + pal[j][c] * t);
    };
    const a = pick(this.paletteA);
    if (!this.paletteB || this.mix <= 0) return a;
    const b = pick(this.paletteB);
    return a.map((v, i) => v + (b[i] - v) * this.mix);
  }

  // ---- what the music and the hands do to it ----

  hit(kind, s) {
    this.state.flash[kind] = Math.max(this.state.flash[kind], s);
    if (!this.fluid) return;
    if (kind === 0) { this.plume(0, 0.6 + 0.4 * s); this.swell(0, s); }
    else if (kind === 1) this.fluid.burst(this.rimX(rand(0.15, 0.85)), this.rimY(0.02), 4, 10 * s);
    else if (kind === 2) this.swell(1, s);
    else { this.swell(2, 0.5 * s); if (s > 0.5) this.plume(2, 0.5 * s); }
  }
  swell(group, strength) {
    const ids = this.eddies.map((e, i) => (e.group === group ? i : -1)).filter((i) => i >= 0);
    if (!ids.length) return;
    const e = this.eddies[ids[Math.floor(Math.random() * ids.length)]];
    e.pulse = Math.min(1, e.pulse + strength);
    this.fluid.burst(this.rimX(e.home), this.rimY(0.04), e.size * 1.4, 16 * strength);
  }
  /// colour welling up from the Dock's rim, floating up through the screen
  plume(group, strength) {
    let t = rand(0.05, 0.95);
    if (Math.abs(t - this.lastPlumeX) < 0.15) t = ((t + 0.5) % 0.9) + 0.05;
    this.lastPlumeX = t;
    const x = this.rimX(t), y = this.rimY(0.005);
    const radius = [2.6, 2.0, 1.6][group], lift = [1.0, 1.2, 1.4][group], rich = [1.0, 0.8, 0.6][group];
    const [ux, uy] = this.up;
    const sp = (18 + 34 * strength) * lift;
    this.fluid.push(x, y, radius, rand(-3, 3) + ux * sp, uy * sp);
    this.fluid.ink(x, y, radius * 0.9, this.color(t + 0.12 * group), (0.20 + 0.36 * strength) * rich);
  }
  /// a note played on an icon (px: its centre)
  note(px, s) {
    if (!this.fluid) return;
    const x = this.fx(px), y = this.rimY(0.01);
    const [ux, uy] = this.up;
    this.fluid.push(x, y, 2.4, rand(-4, 4) + ux * (40 + 40 * s), uy * (40 + 40 * s));
    this.fluid.swirl(x, y + 0.05, 2.2, (Math.random() < 0.5 ? -1 : 1) * 16 * s);
    this.fluid.ink(x, y, 2.2, this.color(x + 0.3), 0.36 + 0.4 * s);
  }
  /// a held icon: a column of colour keeps rising from under it (every frame)
  sustain(px, s, dt) {
    if (!this.fluid) return;
    const x = this.fx(px), y = this.rimY(0.005);
    const [ux, uy] = this.up;
    this.fluid.push(x + rand(-0.01, 0.01), y, 1.8, rand(-2, 2) + ux * (22 + 30 * s), uy * (22 + 30 * s));
    this.fluid.ink(x, y, 1.7, this.color(x + 0.3), dt * (1.0 + 1.8 * s));
  }
  /// a flying icon drags the liquid along (px/s, screen coordinates, y down)
  wake(px, py, vxPx, vyPx) {
    if (!this.fluid) return;
    const k = 0.05 / this.cellPx;
    this.fluid.push(this.fx(px), this.fy(py), 1.8, vxPx * k, -vyPx * k);
  }
  /// the glass pane of a theme change sweeps through the liquid
  stir(px, speedPx) {
    if (!this.fluid) return;
    const x = this.fx(px), vx = speedPx / this.cellPx * 0.35;
    for (let i = 0; i < 6; i++) this.fluid.push(x, (i + rand(0.2, 0.8)) / 6, 2.2, vx, rand(-4, 4));
  }
  colorWave(rgb) {
    this.waves.push({ start: this.state.clock, color: rgb });
    if (this.waves.length > 3) this.waves.shift();
  }
  sweepUp() {
    this.sweepStart = this.state.clock;
    this.surgeUntil = this.state.clock + 0.5;
  }
  // ---- fingers in the liquid (screen px) ----

  /// A finger comes down: the liquid parts a little under it, and takes a drop of its colour.
  touchDown(px, py, hue) {
    if (!this.fluid) return;
    const x = this.fx(px), y = this.fy(py);
    this.fluid.burst(x, y, 2.4, 14);
    this.fluid.ink(x, y, 2.0, this.color(hue), 0.2);
  }
  /// A finger moving from (x0, y0) to (x1, y1) at (vx, vy) px/s: the liquid along the stroke follows it.
  touchMove(x0, y0, x1, y1, vx, vy, hue) {
    if (!this.fluid) return;
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(d / (this.cellPx * 0.7)));
    const k = 1 / this.cellPx;
    const speed = Math.min(1, Math.hypot(vx, vy) / 1600);
    const c = this.color(hue);
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      const x = this.fx(x0 + (x1 - x0) * t), y = this.fy(y0 + (y1 - y0) * t);
      this.fluid.drag(x, y, 2.6, vx * k * 0.9, -vy * k * 0.9, 0.55);
      this.fluid.ink(x, y, 1.6, c, (0.02 + 0.10 * speed) / Math.sqrt(n));
    }
  }
  /// A finger held still: colour wells up and turns slowly around it, growing with the hold.
  touchHold(px, py, dt, age, hue) {
    if (!this.fluid) return;
    const x = this.fx(px), y = this.fy(py);
    const grow = Math.min(1, age / 1.5);
    this.fluid.swirl(x, y, 2.4 + 1.6 * grow, (10 + 16 * grow) * (hue < 0.5 ? 1 : -1) * dt * 10);
    this.fluid.burst(x, y, 1.8 + grow, 6 * dt * 10 * (0.6 + 0.4 * Math.sin(age * 5)));
    this.fluid.ink(x, y, 1.6 + grow, this.color(hue + age * 0.05), dt * (0.35 + 0.55 * grow));
  }
  /// A quick tap: a ring of ripples runs out from it.
  touchTap(px, py, hue) {
    if (!this.fluid) return;
    const x = this.fx(px), y = this.fy(py);
    this.fluid.burst(x, y, 3.2, 46);
    this.fluid.ink(x, y, 2.6, this.color(hue + 0.15), 0.3);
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
    if (!fluid || !this.dock) return;
    const [ux, uy] = this.up;

    for (const w of this.waves) if (st.clock - w.start < 0.5) {
      for (let i = 0; i < 6; i++) {
        const x = this.rimX((i + rand(0.1, 0.9)) / 6);
        fluid.push(x, this.rimY(), 2.2, rand(-8, 8), 70);
        fluid.ink(x, this.rimY(), 2.0, w.color, 0.35);
      }
    }
    if (st.clock < this.surgeUntil) {
      for (let i = 0; i < 12; i++) {
        const x = (i + rand(0.1, 0.9)) / 12;
        fluid.push(x, 0.02, 2.4, rand(-10, 10), 110);
        fluid.ink(x, 0.04, 2.2, this.color(x), 0.45);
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

    // eddies hovering over the Dock
    this.eddies.forEach((e, i) => {
      const value = groups[e.group], rise = rises[e.group];
      e.angle += dt * e.spin * (0.5 + 2.2 * energy + 3 * rise);
      e.pulse = Math.max(0, e.pulse - dt * 2.5);
      const x = this.rimX(e.home + e.reach * Math.cos(e.angle));
      const y = this.rimY(0.04 + 0.025 * Math.sin(e.angle * 1.3));
      const tx = -Math.sin(e.angle) * e.spin, ty = Math.cos(e.angle * 1.3) * e.spin;
      const stir = 8 + 30 * value + 24 * e.pulse;
      fluid.push(x, y, e.size * (1 + 0.4 * e.pulse), tx * stir * 0.6 + ux * 6, ty * stir * 0.6 + uy * 6);
      fluid.ink(x, y, e.size * 0.8, this.color(e.home + 0.12 * e.group), dt * (0.10 + 0.7 * value) + 0.08 * rise);
    });
    for (let gi = 0; gi < 3; gi++) {
      this.budget[gi] += dt * (0.12 + 1.6 * groups[gi] + 9 * rises[gi]) * [0.5, 0.4, 0.3][gi];
      if (this.budget[gi] >= 1) { this.budget[gi] -= 1; this.plume(gi, Math.min(1, groups[gi] + 2 * rises[gi])); }
    }
    // a quiet glow always rises from the Dock
    if (Math.random() < dt * 1.5) {
      const t = Math.random();
      fluid.ink(this.rimX(t), this.rimY(0.01), 1.8, this.color(t), 0.10 + 0.2 * energy);
    }
    fluid.step(dt, energy);
    this.presence = Math.min(1, this.presence + dt / 0.6);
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
    gl.uniform4f(this.u.time, st.clock, this.presence, st.level, this.opacity);
    gl.uniform3f(this.u.tint, this.tint[0], this.tint[1], this.tint[2]);
    let progress = -1;
    if (this.sweepStart >= 0) {
      progress = (st.clock - this.sweepStart) / 1.0;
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
