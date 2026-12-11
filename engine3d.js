// Docktave Web: a small 3D engine (WebGL2), made for the realistic scenes. Meshes built in code, a low
// sun or floodlights with real shadows (a shadow map), a sky, water that reflects the sky and glitters
// under the sun, fog that melts the distance into the horizon, and soft glows for lamps.

// ---------------------------------------------------------------- math (column-major 4x4)

export const V3 = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]],
  add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]],
  scale: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2],
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]],
  norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};

export const M4 = {
  ident: () => { const m = new Float32Array(16); m[0] = m[5] = m[10] = m[15] = 1; return m; },
  mul(a, b) {
    const o = new Float32Array(16);
    for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  },
  perspective(fovy, aspect, near, far) {
    const f = 1 / Math.tan(fovy / 2), m = new Float32Array(16);
    m[0] = f / aspect; m[5] = f; m[10] = (far + near) / (near - far); m[11] = -1; m[14] = 2 * far * near / (near - far);
    return m;
  },
  ortho(l, r, b, t, n, f) {
    const m = M4.ident();
    m[0] = 2 / (r - l); m[5] = 2 / (t - b); m[10] = -2 / (f - n);
    m[12] = -(r + l) / (r - l); m[13] = -(t + b) / (t - b); m[14] = -(f + n) / (f - n);
    return m;
  },
  lookAt(eye, target, up = [0, 1, 0]) {
    const z = V3.norm(V3.sub(eye, target)), x = V3.norm(V3.cross(up, z)), y = V3.cross(z, x);
    const m = M4.ident();
    m[0] = x[0]; m[4] = x[1]; m[8] = x[2];
    m[1] = y[0]; m[5] = y[1]; m[9] = y[2];
    m[2] = z[0]; m[6] = z[1]; m[10] = z[2];
    m[12] = -V3.dot(x, eye); m[13] = -V3.dot(y, eye); m[14] = -V3.dot(z, eye);
    return m;
  },
  translate(x, y, z) { const m = M4.ident(); m[12] = x; m[13] = y; m[14] = z; return m; },
  scale(x, y, z) { const m = M4.ident(); m[0] = x; m[5] = y; m[10] = z; return m; },
  rotX(a) { const m = M4.ident(), c = Math.cos(a), s = Math.sin(a); m[5] = c; m[6] = s; m[9] = -s; m[10] = c; return m; },
  rotY(a) { const m = M4.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[2] = -s; m[8] = s; m[10] = c; return m; },
  rotZ(a) { const m = M4.ident(), c = Math.cos(a), s = Math.sin(a); m[0] = c; m[1] = s; m[4] = -s; m[5] = c; return m; },
  chain(...ms) { return ms.reduce((a, b) => M4.mul(a, b)); },
  invert(m) {
    const inv = new Float32Array(16);
    inv[0] = m[5] * m[10] * m[15] - m[5] * m[11] * m[14] - m[9] * m[6] * m[15] + m[9] * m[7] * m[14] + m[13] * m[6] * m[11] - m[13] * m[7] * m[10];
    inv[4] = -m[4] * m[10] * m[15] + m[4] * m[11] * m[14] + m[8] * m[6] * m[15] - m[8] * m[7] * m[14] - m[12] * m[6] * m[11] + m[12] * m[7] * m[10];
    inv[8] = m[4] * m[9] * m[15] - m[4] * m[11] * m[13] - m[8] * m[5] * m[15] + m[8] * m[7] * m[13] + m[12] * m[5] * m[11] - m[12] * m[7] * m[9];
    inv[12] = -m[4] * m[9] * m[14] + m[4] * m[10] * m[13] + m[8] * m[5] * m[14] - m[8] * m[6] * m[13] - m[12] * m[5] * m[10] + m[12] * m[6] * m[9];
    inv[1] = -m[1] * m[10] * m[15] + m[1] * m[11] * m[14] + m[9] * m[2] * m[15] - m[9] * m[3] * m[14] - m[13] * m[2] * m[11] + m[13] * m[3] * m[10];
    inv[5] = m[0] * m[10] * m[15] - m[0] * m[11] * m[14] - m[8] * m[2] * m[15] + m[8] * m[3] * m[14] + m[12] * m[2] * m[11] - m[12] * m[3] * m[10];
    inv[9] = -m[0] * m[9] * m[15] + m[0] * m[11] * m[13] + m[8] * m[1] * m[15] - m[8] * m[3] * m[13] - m[12] * m[1] * m[11] + m[12] * m[3] * m[9];
    inv[13] = m[0] * m[9] * m[14] - m[0] * m[10] * m[13] - m[8] * m[1] * m[14] + m[8] * m[2] * m[13] + m[12] * m[1] * m[10] - m[12] * m[2] * m[9];
    inv[2] = m[1] * m[6] * m[15] - m[1] * m[7] * m[14] - m[5] * m[2] * m[15] + m[5] * m[3] * m[14] + m[13] * m[2] * m[7] - m[13] * m[3] * m[6];
    inv[6] = -m[0] * m[6] * m[15] + m[0] * m[7] * m[14] + m[4] * m[2] * m[15] - m[4] * m[3] * m[14] - m[12] * m[2] * m[7] + m[12] * m[3] * m[6];
    inv[10] = m[0] * m[5] * m[15] - m[0] * m[7] * m[13] - m[4] * m[1] * m[15] + m[4] * m[3] * m[13] + m[12] * m[1] * m[7] - m[12] * m[3] * m[5];
    inv[14] = -m[0] * m[5] * m[14] + m[0] * m[6] * m[13] + m[4] * m[1] * m[14] - m[4] * m[2] * m[13] - m[12] * m[1] * m[6] + m[12] * m[2] * m[5];
    inv[3] = -m[1] * m[6] * m[11] + m[1] * m[7] * m[10] + m[5] * m[2] * m[11] - m[5] * m[3] * m[10] - m[9] * m[2] * m[7] + m[9] * m[3] * m[6];
    inv[7] = m[0] * m[6] * m[11] - m[0] * m[7] * m[10] - m[4] * m[2] * m[11] + m[4] * m[3] * m[10] + m[8] * m[2] * m[7] - m[8] * m[3] * m[6];
    inv[11] = -m[0] * m[5] * m[11] + m[0] * m[7] * m[9] + m[4] * m[1] * m[11] - m[4] * m[3] * m[9] - m[8] * m[1] * m[7] + m[8] * m[3] * m[5];
    inv[15] = m[0] * m[5] * m[10] - m[0] * m[6] * m[9] - m[4] * m[1] * m[10] + m[4] * m[2] * m[9] + m[8] * m[1] * m[6] - m[8] * m[2] * m[5];
    let det = m[0] * inv[0] + m[1] * inv[4] + m[2] * inv[8] + m[3] * inv[12];
    det = det ? 1 / det : 0;
    for (let i = 0; i < 16; i++) inv[i] *= det;
    return inv;
  },
  apply(m, p) {
    const x = p[0], y = p[1], z = p[2];
    const w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [(m[0] * x + m[4] * y + m[8] * z + m[12]) / w, (m[1] * x + m[5] * y + m[9] * z + m[13]) / w, (m[2] * x + m[6] * y + m[10] * z + m[14]) / w, w];
  },
  applyDir(m, d) { return [m[0] * d[0] + m[4] * d[1] + m[8] * d[2], m[1] * d[0] + m[5] * d[1] + m[9] * d[2], m[2] * d[0] + m[6] * d[1] + m[10] * d[2]]; },
};

/// '#rrggbb' -> [r, g, b] 0…1
export const hex = (h) => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export function rng(seed) { let s = seed >>> 0; return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; }; }

// ---------------------------------------------------------------- geometry

export class Geo {
  constructor() { this.p = []; this.n = []; this.c = []; this.uv = []; this.idx = []; }
  get count() { return this.p.length / 3; }
  vert(p, n, c, uv = [0, 0]) { this.p.push(p[0], p[1], p[2]); this.n.push(n[0], n[1], n[2]); this.c.push(c[0], c[1], c[2]); this.uv.push(uv[0], uv[1]); return this.count - 1; }
  tri(a, b, c) { this.idx.push(a, b, c); }
  quad(a, b, c, d) { this.idx.push(a, b, c, a, c, d); }
  /// a face with four corners (counter-clockwise seen from outside) and one normal
  face(m, pts, nrm, col, uvs) {
    const n = V3.norm(M4.applyDir(m, nrm));
    const ids = pts.map((p, i) => this.vert(M4.apply(m, p), n, col, uvs ? uvs[i] : [0, 0]));
    this.quad(ids[0], ids[1], ids[2], ids[3]);
  }
  /// a box centred at the origin of m, size sx × sy × sz
  box(m, sx, sy, sz, col, colTop) {
    const x = sx / 2, y = sy / 2, z = sz / 2;
    this.face(m, [[-x, y, z], [x, y, z], [x, y, -z], [-x, y, -z]], [0, 1, 0], colTop || col);
    this.face(m, [[-x, -y, -z], [x, -y, -z], [x, -y, z], [-x, -y, z]], [0, -1, 0], col);
    this.face(m, [[-x, -y, z], [x, -y, z], [x, y, z], [-x, y, z]], [0, 0, 1], col);
    this.face(m, [[x, -y, -z], [-x, -y, -z], [-x, y, -z], [x, y, -z]], [0, 0, -1], col);
    this.face(m, [[x, -y, z], [x, -y, -z], [x, y, -z], [x, y, z]], [1, 0, 0], col);
    this.face(m, [[-x, -y, -z], [-x, -y, z], [-x, y, z], [-x, y, -z]], [-1, 0, 0], col);
  }
  /// a surface of revolution around the y axis of m. profile: [[radius, y], …]; colorFn(angleT, profileIndex)
  lathe(m, profile, seg, colorFn, closed = true) {
    const rows = profile.length, base = this.count;
    // normals from the profile's tangent
    const pn = profile.map((p, i) => {
      const a = profile[Math.max(0, i - 1)], b = profile[Math.min(rows - 1, i + 1)];
      const dr = b[0] - a[0], dy = b[1] - a[1];
      const l = Math.hypot(dr, dy) || 1;
      return [dy / l, -dr / l];               // outward (radial, y)
    });
    for (let s = 0; s <= seg; s++) {
      const t = s / seg, a = t * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a);
      for (let i = 0; i < rows; i++) {
        const [r, y] = profile[i];
        const [nr, ny] = pn[i];
        this.vert(M4.apply(m, [r * ca, y, r * sa]), V3.norm(M4.applyDir(m, [nr * ca, ny, nr * sa])), colorFn(t, i), [t, i / (rows - 1)]);
      }
    }
    for (let s = 0; s < seg; s++) for (let i = 0; i < rows - 1; i++) {
      const a = base + s * rows + i, b = a + rows;
      this.quad(a, a + 1, b + 1, b);
    }
  }
  /// a vertical cylinder centred at the origin of m
  cylinder(m, r, h, seg, col, caps = true) {
    const prof = caps ? [[0, h / 2], [r, h / 2], [r, h / 2], [r, -h / 2], [r, -h / 2], [0, -h / 2]] : [[r, h / 2], [r, -h / 2]];
    if (!caps) { this.lathe(m, prof, seg, () => col); return; }
    // crisp edges: caps and side as separate rings
    this.lathe(m, [[0.0001, h / 2], [r, h / 2]], seg, () => col);
    this.lathe(m, [[r, h / 2], [r, -h / 2]], seg, () => col);
    this.lathe(m, [[r, -h / 2], [0.0001, -h / 2]], seg, () => col);
  }
  /// a torus around the y axis of m (a ring lying flat)
  torus(m, R, r, segU, segV, colorFn) {
    const prof = [];
    for (let j = 0; j <= segV; j++) { const a = j / segV * Math.PI * 2; prof.push([R + r * Math.cos(a), r * Math.sin(a)]); }
    this.lathe(m, prof, segU, colorFn);
  }
}

// ---------------------------------------------------------------- shaders

const LIT_VS = `#version 300 es
in vec3 aPos; in vec3 aNor; in vec3 aCol; in vec2 aUv;
uniform mat4 uModel, uViewProj, uLightVP;
out vec3 vPos; out vec3 vNor; out vec3 vCol; out vec2 vUv; out vec4 vLight;
void main() {
  vec4 w = uModel * vec4(aPos, 1.0);
  vPos = w.xyz; vNor = mat3(uModel) * aNor; vCol = aCol; vUv = aUv;
  vLight = uLightVP * w;
  gl_Position = uViewProj * w;
}`;

// Shared lighting: a sun (with shadows), a sky/ground ambient, up to 3 point lights, fog toward the sky.
const COMMON = `
uniform vec3 uSunDir, uSunCol, uSkyAmb, uGroundAmb, uCam, uFogCol, uFogSun;
uniform float uFogDen, uExposure, uTime;
uniform vec3 uPtPos[3]; uniform vec3 uPtCol[3]; uniform float uPtSpot[3]; uniform int uPts;
uniform highp sampler2DShadow uShadow;
uniform vec4 uShadowOn;            // x: on
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y); }
float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * noise(p); p *= 2.03; a *= 0.5; } return s; }
float shadowAt(vec4 lp, vec3 n) {
  if (uShadowOn.x < 0.5) return 1.0;
  vec3 p = lp.xyz / lp.w * 0.5 + 0.5;
  if (p.x < 0.0 || p.x > 1.0 || p.y < 0.0 || p.y > 1.0 || p.z > 1.0) return 1.0;
  float bias = 0.0015 + 0.004 * (1.0 - abs(dot(n, uSunDir)));
  float s = 0.0; vec2 t = vec2(1.0 / 2048.0);
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) s += texture(uShadow, vec3(p.xy + vec2(x, y) * t * 1.5, p.z - bias));
  return s / 9.0;
}
vec3 fogged(vec3 col, vec3 pos) {
  vec3 v = pos - uCam; float d = length(v);
  float f = 1.0 - exp(-d * uFogDen);
  float sunward = pow(max(dot(normalize(v), uSunDir), 0.0), 6.0);
  return mix(col, uFogCol + uFogSun * sunward, clamp(f, 0.0, 1.0));
}
vec3 finish(vec3 c) { c = vec3(1.0) - exp(-c * uExposure); return pow(c, vec3(1.0 / 2.2)); }
vec3 light(vec3 albedo, vec3 n, vec3 pos, vec4 lp, float spec, float rough) {
  vec3 L = uSunDir;
  float sh = shadowAt(lp, n);
  float diff = max(dot(n, L), 0.0) * sh;
  vec3 V = normalize(uCam - pos);
  vec3 H = normalize(L + V);
  float sp = pow(max(dot(n, H), 0.0), mix(90.0, 12.0, rough)) * spec * sh;
  vec3 amb = mix(uGroundAmb, uSkyAmb, n.y * 0.5 + 0.5);
  vec3 c = albedo * (uSunCol * diff + amb) + uSunCol * sp;
  for (int i = 0; i < 3; i++) {
    if (i >= uPts) break;
    vec3 d = uPtPos[i] - pos; float dist = length(d); vec3 l = d / dist;
    float att = 1.0 / (1.0 + 0.012 * dist * dist);
    float cone = uPtSpot[i] > 0.5 ? smoothstep(0.35, 0.85, dot(-l, vec3(0.0, -1.0, 0.0))) : 1.0;
    c += albedo * uPtCol[i] * max(dot(n, l), 0.0) * att * cone;
    c += uPtCol[i] * pow(max(dot(n, normalize(l + V)), 0.0), 40.0) * spec * att * cone;
  }
  return c;
}`;

const LIT_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec3 vNor; in vec3 vCol; in vec2 vUv; in vec4 vLight;
out vec4 outColor;
${COMMON}
uniform float uSpec, uRough, uEmissive;
uniform int uMat;                  // 0 plain, 1 wood, 2 concrete, 3 griptape, 4 textured, 5 urethane
uniform sampler2D uTex;
void main() {
  vec3 n = normalize(vNor);
  vec3 albedo = pow(vCol, vec3(2.2));
  float spec = uSpec, rough = uRough;
  if (uMat == 1) {          // wood: grain along the board, darker seams
    float g = fbm(vec2(vUv.x * 2.0 + vPos.x * 1.5, vPos.z * 18.0 + vPos.x * 0.3));
    albedo *= 0.72 + 0.5 * g;
  } else if (uMat == 2) {   // concrete: speckle, stains, joints every 3 m
    float g = fbm(vPos.xz * 1.7), s = fbm(vPos.xz * 0.12 + 3.0), sp = hash(floor(vPos.xz * 60.0));
    albedo *= (0.78 + 0.3 * g) * (0.75 + 0.4 * s) * (0.94 + 0.08 * sp);
    vec2 j = abs(fract(vPos.xz / 3.0 + 0.5) - 0.5) * 3.0;
    albedo *= 0.6 + 0.4 * smoothstep(0.0, 0.035, min(j.x, j.y));
  } else if (uMat == 3) {   // griptape: black sand
    albedo *= 0.7 + 0.6 * hash(floor(vPos.xz * 220.0));
    spec = 0.05;
  } else if (uMat == 4) {
    albedo = pow(texture(uTex, vUv).rgb, vec3(2.2));
  }
  vec3 c = light(albedo, n, vPos, vLight, spec, rough);
  c += albedo * uEmissive * 3.0;
  outColor = vec4(finish(fogged(c, vPos)), 1.0);
}`;

const DEPTH_VS = `#version 300 es
in vec3 aPos; uniform mat4 uModel, uLightVP;
void main() { gl_Position = uLightVP * uModel * vec4(aPos, 1.0); }`;
const DEPTH_FS = `#version 300 es
precision mediump float; out vec4 o; void main() { o = vec4(1.0); }`;

// The sky: a gradient, the sun's disc and glow, clouds lit from below, stars at night.
const SKY_VS = `#version 300 es
in vec2 aP; out vec2 vP; void main() { vP = aP; gl_Position = vec4(aP, 0.9999, 1.0); }`;
const SKY_FUNC = `
uniform vec3 uZenith, uHorizon, uBelow, uSunGlow, uSunDisc, uCloudLit, uCloudDark;
uniform float uSunSize, uStars, uClouds;
vec3 sky(vec3 d) {
  float h = d.y;
  vec3 c = mix(uHorizon, uZenith, pow(clamp(h, 0.0, 1.0), 0.45));
  if (h < 0.0) c = mix(uHorizon, uBelow, clamp(-h * 6.0, 0.0, 1.0));
  float sd = max(dot(d, uSunDir), 0.0);
  c += uSunGlow * (pow(sd, 14.0) * 0.5 + pow(sd, 90.0) * 0.9);
  c += uSunDisc * smoothstep(1.0 - uSunSize * 1.15, 1.0 - uSunSize, sd);
  if (uClouds > 0.0 && h > 0.0) {
    vec2 p = d.xz / (h + 0.06) * 1.2 + vec2(uTime * 0.004, 0.0);
    float cl = smoothstep(0.48, 0.82, fbm(p * vec2(0.6, 2.2)));
    float lit = pow(sd, 2.0);
    c = mix(c, mix(uCloudDark, uCloudLit, 0.35 + 0.65 * lit), cl * uClouds * smoothstep(0.0, 0.12, h));
  }
  if (uStars > 0.0 && h > 0.05) {
    vec2 g = d.xz / (h + 0.2) * 90.0;
    float st = step(0.996, hash(floor(g))) * hash(floor(g) + 7.0);
    c += vec3(st) * uStars * smoothstep(0.05, 0.3, h);
  }
  return c;
}`;
const SKY_FS = `#version 300 es
precision highp float;
in vec2 vP; out vec4 outColor;
${COMMON}
${SKY_FUNC}
uniform mat4 uInvVP;
void main() {
  vec4 a = uInvVP * vec4(vP, -1.0, 1.0), b = uInvVP * vec4(vP, 1.0, 1.0);
  vec3 d = normalize(b.xyz / b.w - a.xyz / a.w);
  outColor = vec4(finish(sky(d)), 1.0);
}`;

// Water: a sea that reflects the sky (Fresnel), rolls with small waves and glitters under the sun.
const WATER_VS = `#version 300 es
in vec3 aPos; uniform mat4 uViewProj, uLightVP; out vec3 vPos; out vec4 vLight;
void main() { vPos = aPos; vLight = uLightVP * vec4(aPos, 1.0); gl_Position = uViewProj * vec4(aPos, 1.0); }`;
const WATER_FS = `#version 300 es
precision highp float;
in vec3 vPos; in vec4 vLight; out vec4 outColor;
${COMMON}
${SKY_FUNC}
uniform vec3 uDeep;
vec3 waveNormal(vec2 p) {
  float t = uTime;
  vec2 g = vec2(0.0);
  vec2 dirs[5] = vec2[5](vec2(1.0, 0.3), vec2(-0.4, 1.0), vec2(0.8, -0.6), vec2(0.2, 1.0), vec2(-1.0, -0.2));
  float freqs[5] = float[5](0.9, 1.7, 3.1, 5.3, 8.9);
  for (int i = 0; i < 5; i++) {
    vec2 d = normalize(dirs[i]); float f = freqs[i];
    float ph = dot(d, p) * f + t * (0.6 + 0.35 * float(i));
    g += d * cos(ph) * 0.09 / (1.0 + float(i) * 0.6);
  }
  g += (vec2(fbm(p * 2.0 + t * 0.2), fbm(p * 2.0 + 9.0 - t * 0.2)) - 0.5) * 0.25;
  return normalize(vec3(-g.x, 1.0, -g.y));
}
void main() {
  vec3 v = vPos - uCam; float dist = length(v); vec3 V = v / dist;
  vec3 n = waveNormal(vPos.xz);
  n = normalize(mix(n, vec3(0.0, 1.0, 0.0), clamp(dist / 140.0, 0.0, 0.85)));     // calmer far away
  vec3 r = reflect(V, n); r.y = abs(r.y);
  float fres = 0.04 + 0.96 * pow(1.0 - max(dot(-V, n), 0.0), 5.0);
  vec3 refl = sky(r);
  float sh = shadowAt(vLight, n);
  vec3 c = mix(uDeep * (0.6 + 0.4 * sh), refl, fres);
  float glit = pow(max(dot(r, uSunDir), 0.0), 900.0) * 60.0 + pow(max(dot(r, uSunDir), 0.0), 120.0) * 2.0;
  c += uSunDisc * glit * sh * 0.06;
  outColor = vec4(finish(fogged(c, vPos)), 1.0);
}`;

// Glows: soft round lights (lamps, bulbs) drawn as points, added on top.
const GLOW_VS = `#version 300 es
in vec3 aPos; in vec3 aCol; in vec2 aUv;
uniform mat4 uViewProj; uniform float uPx;
out vec3 vCol; out float vI;
void main() { vec4 p = uViewProj * vec4(aPos, 1.0); gl_Position = p; gl_PointSize = aUv.x * uPx / p.w; vCol = aCol; vI = aUv.y; }`;
const GLOW_FS = `#version 300 es
precision mediump float;
in vec3 vCol; in float vI; out vec4 o;
void main() { vec2 d = gl_PointCoord - 0.5; float r = length(d) * 2.0; float a = exp(-r * r * 4.0) + 0.6 * exp(-r * r * 40.0);
  o = vec4(vCol * a * vI, 0.0); }`;

// Light cones (floodlights): an unlit shape whose vertex colour fades, added on top.
const ADD_VS = `#version 300 es
in vec3 aPos; in vec3 aCol; uniform mat4 uViewProj, uModel; out vec3 vCol;
void main() { gl_Position = uViewProj * uModel * vec4(aPos, 1.0); vCol = aCol; }`;
const ADD_FS = `#version 300 es
precision mediump float; in vec3 vCol; out vec4 o; void main() { o = vec4(vCol, 0.0); }`;

// ---------------------------------------------------------------- the engine

export class Engine3D {
  constructor(canvas) {
    this.canvas = canvas;
    const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, premultipliedAlpha: false });
    this.gl = gl;
    if (!gl) return;
    this.progs = {
      lit: this.program(LIT_VS, LIT_FS),
      depth: this.program(DEPTH_VS, DEPTH_FS),
      sky: this.program(SKY_VS, SKY_FS),
      water: this.program(WATER_VS, WATER_FS),
      glow: this.program(GLOW_VS, GLOW_FS),
      add: this.program(ADD_VS, ADD_FS),
    };
    // the shadow map
    this.shadowSize = 2048;
    this.shadowTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, this.shadowSize, this.shadowSize);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.shadowFb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowTex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.quad = this.buffer2D([-1, -1, 1, -1, -1, 1, 1, 1]);
    this.meshes = [];
    this.white = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, this.white);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([255, 255, 255, 255]));
  }

  program(vs, fs) {
    const gl = this.gl;
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o);
      if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) console.error(gl.getShaderInfoLog(o)); return o; };
    const p = gl.createProgram();
    gl.attachShader(p, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, fs));
    for (const [i, n] of ['aPos', 'aNor', 'aCol', 'aUv'].entries()) gl.bindAttribLocation(p, i, n);
    gl.bindAttribLocation(p, 0, 'aP');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.error(gl.getProgramInfoLog(p));
    const u = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const info = gl.getActiveUniform(p, i); const name = info.name.replace(/\[0\]$/, ''); u[name] = gl.getUniformLocation(p, info.name); }
    return { p, u };
  }

  buffer2D(data) {
    const gl = this.gl, vao = gl.createVertexArray(), b = gl.createBuffer();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);
    return vao;
  }

  /// Geo -> a drawable mesh. opts: { mat, spec, rough, emissive, shadow (casts), tex, model }
  mesh(geo, opts = {}) {
    const gl = this.gl, vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const attr = (i, data, size) => {
      const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, 0, 0);
    };
    attr(0, geo.p, 3); attr(1, geo.n, 3); attr(2, geo.c, 3); attr(3, geo.uv, 2);
    const ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(geo.idx), gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    return { vao, count: geo.idx.length, points: geo.count, model: opts.model || M4.ident(), mat: opts.mat || 0, spec: opts.spec ?? 0.2,
      rough: opts.rough ?? 0.6, emissive: opts.emissive || 0, shadow: opts.shadow !== false, tex: opts.tex || null, visible: true };
  }

  texture(canvas) {
    const gl = this.gl, t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  resize(w, h, dpr) {
    this.w = w; this.h = h; this.dpr = dpr;
    this.canvas.width = Math.max(1, Math.round(w * dpr)); this.canvas.height = Math.max(1, Math.round(h * dpr));
  }

  setCamera(eye, target, fovy) {
    this.eye = eye; this.target = target; this.fovy = fovy;
    this.view = M4.lookAt(eye, target);
    this.proj = M4.perspective(fovy, this.w / this.h, 0.1, 400);
    this.viewProj = M4.mul(this.proj, this.view);
  }
  /// world -> screen (CSS px from the top-left); also the depth w
  project(p) {
    const c = M4.apply(this.viewProj, p);
    return { x: (c[0] * 0.5 + 0.5) * this.w, y: (0.5 - c[1] * 0.5) * this.h, w: c[3] };
  }
  /// CSS pixels per world unit at a point (for sizes on screen)
  pxPerUnit(p) { return this.h / (2 * Math.tan(this.fovy / 2) * Math.max(0.1, M4.apply(this.view, p)[2] * -1)); }

  setLight(env) {
    this.env = env;
    const d = V3.norm(env.sunDir);
    // the shadow camera: looks along the sun over the area of interest
    const c = env.shadowCenter, r = env.shadowRadius;
    const eye = V3.add(c, V3.scale(d, r * 2));
    const up = Math.abs(d[1]) > 0.95 ? [0, 0, 1] : [0, 1, 0];
    this.lightVP = M4.mul(M4.ortho(-r, r, -r, r, 0.1, r * 4), M4.lookAt(eye, c, up));
  }

  setCommon(prog, time) {
    const gl = this.gl, u = prog.u, e = this.env;
    const v3 = (name, x) => { if (u[name]) gl.uniform3fv(u[name], x); };
    v3('uSunDir', V3.norm(e.sunDir)); v3('uSunCol', e.sunCol); v3('uSkyAmb', e.skyAmb); v3('uGroundAmb', e.groundAmb);
    v3('uCam', this.eye); v3('uFogCol', e.fogCol); v3('uFogSun', e.fogSun);
    if (u.uFogDen) gl.uniform1f(u.uFogDen, e.fogDen);
    if (u.uExposure) gl.uniform1f(u.uExposure, e.exposure);
    if (u.uTime) gl.uniform1f(u.uTime, time);
    const pts = e.points || [];
    if (u.uPts) gl.uniform1i(u.uPts, pts.length);
    if (u.uPtPos && pts.length) {
      const pos = new Float32Array(9), col = new Float32Array(9), spot = new Float32Array(3);
      pts.forEach((p, i) => { pos.set(p.pos, i * 3); col.set(p.col, i * 3); spot[i] = p.spot ? 1 : 0; });
      gl.uniform3fv(u.uPtPos, pos); gl.uniform3fv(u.uPtCol, col);
      if (u.uPtSpot) gl.uniform1fv(u.uPtSpot, spot);
    }
    if (u.uShadow) { gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.shadowTex); gl.uniform1i(u.uShadow, 1); }
    if (u.uShadowOn) gl.uniform4f(u.uShadowOn, e.shadows === false ? 0 : 1, 0, 0, 0);
    if (u.uLightVP) gl.uniformMatrix4fv(u.uLightVP, false, this.lightVP);
    if (u.uViewProj) gl.uniformMatrix4fv(u.uViewProj, false, this.viewProj);
    const s = e.sky;
    if (s && u.uZenith) {
      v3('uZenith', s.zenith); v3('uHorizon', s.horizon); v3('uBelow', s.below); v3('uSunGlow', s.sunGlow); v3('uSunDisc', s.sunDisc);
      v3('uCloudLit', s.cloudLit || [1, 1, 1]); v3('uCloudDark', s.cloudDark || [0, 0, 0]);
      gl.uniform1f(u.uSunSize, s.sunSize); gl.uniform1f(u.uStars, s.stars || 0); gl.uniform1f(u.uClouds, s.clouds || 0);
    }
  }

  /// draws everything: shadows, sky, water, meshes, then added light (cones, glows)
  render(time, scene) {
    const gl = this.gl;
    if (!gl) return;
    const meshes = scene.meshes;
    // 1. shadow map
    if (this.env.shadows !== false) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFb);
      gl.viewport(0, 0, this.shadowSize, this.shadowSize);
      gl.clear(gl.DEPTH_BUFFER_BIT);
      gl.enable(gl.DEPTH_TEST);
      gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(2, 4);
      const d = this.progs.depth; gl.useProgram(d.p);
      gl.uniformMatrix4fv(d.u.uLightVP, false, this.lightVP);
      for (const m of meshes) if (m.visible && m.shadow) {
        gl.uniformMatrix4fv(d.u.uModel, false, m.model);
        gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
      }
      gl.disable(gl.POLYGON_OFFSET_FILL);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
    // 2. sky
    gl.disable(gl.CULL_FACE);
    const sky = this.progs.sky; gl.useProgram(sky.p); this.setCommon(sky, time);
    gl.uniformMatrix4fv(sky.u.uInvVP, false, M4.invert(this.viewProj));
    gl.depthMask(false); gl.bindVertexArray(this.quad); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.depthMask(true);
    // 3. water
    if (scene.water) {
      const w = this.progs.water; gl.useProgram(w.p); this.setCommon(w, time);
      gl.uniform3fv(w.u.uDeep, scene.water.deep);
      gl.bindVertexArray(scene.water.vao); gl.drawElements(gl.TRIANGLES, scene.water.count, gl.UNSIGNED_INT, 0);
    }
    // 4. meshes
    const lit = this.progs.lit; gl.useProgram(lit.p); this.setCommon(lit, time);
    gl.uniform1i(lit.u.uTex, 0);
    for (const m of meshes) {
      if (!m.visible) continue;
      gl.uniformMatrix4fv(lit.u.uModel, false, m.model);
      gl.uniform1f(lit.u.uSpec, m.spec); gl.uniform1f(lit.u.uRough, m.rough); gl.uniform1f(lit.u.uEmissive, m.emissive);
      gl.uniform1i(lit.u.uMat, m.mat);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, m.tex || this.white);
      gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0);
    }
    // 5. added light
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false);
    if (scene.cones && scene.cones.length) {
      gl.disable(gl.CULL_FACE);
      const a = this.progs.add; gl.useProgram(a.p); gl.uniformMatrix4fv(a.u.uViewProj, false, this.viewProj);
      for (const m of scene.cones) { gl.uniformMatrix4fv(a.u.uModel, false, m.model); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, gl.UNSIGNED_INT, 0); }
    }
    if (scene.glows) {
      const g = this.progs.glow; gl.useProgram(g.p); gl.uniformMatrix4fv(g.u.uViewProj, false, this.viewProj);
      gl.uniform1f(g.u.uPx, this.canvas.height / (2 * Math.tan(this.fovy / 2)));
      gl.bindVertexArray(scene.glows.vao); gl.drawArrays(gl.POINTS, 0, scene.glows.points);
    }
    gl.depthMask(true); gl.disable(gl.BLEND);
  }

  /// glow points: [{ pos, col, size (world), intensity }]
  glowMesh(list) {
    const geo = new Geo();
    for (const g of list) geo.vert(g.pos, [0, 1, 0], g.col, [g.size, g.intensity]);
    return this.mesh(geo, { shadow: false });
  }
  /// a big flat water surface (y = 0)
  waterMesh(x0, x1, z0, z1, n = 60, deep = [0.05, 0.03, 0.08]) {
    const geo = new Geo();
    for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
      // denser near the camera (z1), sparser far
      const t = Math.pow(j / n, 2.2);
      geo.vert([x0 + (x1 - x0) * i / n, 0, z1 + (z0 - z1) * t], [0, 1, 0], [0, 0, 0]);
    }
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const a = j * (n + 1) + i; geo.quad(a, a + n + 1, a + n + 2, a + 1); }
    const m = this.mesh(geo, { shadow: false });
    m.deep = deep;
    return m;
  }
}
