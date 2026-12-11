// Docktave Web: the realistic scenes, in 3D. Seen from behind and above: the camera stands behind the row
// and looks out over it, so the depth of the pier (or the skatepark) opens up in front.
//   Sunset Pier: a long wooden pier running out to a low sun over the sea, lamps along its railings. On
//     its end stand stacks of life rings; each stack is one icon of the Dock, and dances with the same
//     physics: it leaps, its rings spread apart as they rise and close up as they land.
//   Night Skatepark: a concrete plaza under floodlights, a quarter pipe, a grind rail, a graffiti wall,
//     the city glowing behind. On a skateboard stand skate wheels, one per icon, spinning as they fly.

import { Engine3D, Geo, M4, V3, hex, rng } from './engine3d.js';

const RING_COLORS = ['#e63946', '#ff8c1a', '#f6c90e', '#2ec4b6', '#3a86ff', '#ff5d8f', '#8ac926', '#9b5de5', '#f15bb5', '#00bbf9', '#fb5607', '#06d6a0'];
const WHEEL_COLORS = ['#ff3d7f', '#00e5ff', '#c6ff00', '#ffea00', '#ff7a00', '#b388ff', '#f5f5f5', '#ff5252', '#1de9b6', '#ff80ab', '#40c4ff', '#ffd740'];

export class World3D {
  constructor(canvas, kind) {
    this.kind = kind;
    this.e = new Engine3D(canvas);
    this.ok = !!this.e.gl;
    this.count = -1;
    this.rects = [];
  }

  /// (Re)build for a number of icons and a screen size (CSS px).
  build(count, W, H, rowFrac) {
    if (!this.ok) return;
    this.e.resize(W, H, Math.min(2, window.devicePixelRatio || 1));
    this.W = W; this.H = H; this.rowFrac = rowFrac;
    if (count !== this.count) {
      this.count = count;
      this.spacing = this.kind === 'pier' ? 0.92 : 0.86;
      this.rowW = (count - 1) * this.spacing;
      this.scene = this.kind === 'pier' ? buildPier(this) : buildSkate(this);
    }
    this.fitCamera();
  }

  /// The camera: behind the row and above it, far enough back that the whole row fits the width, pitched
  /// so the row sits where the Dock would be.
  fitCamera() {
    const e = this.e, aspect = this.W / this.H;
    const vf = 0.78, el = this.kind === 'pier' ? 0.43 : 0.47;            // vertical field of view; height angle
    const hf = 2 * Math.atan(Math.tan(vf / 2) * aspect);
    const want = 1 - 2 * this.rowFrac;                                     // the row's screen height, in NDC
    const pitch = el - Math.atan(-want * Math.tan(vf / 2));
    const half = this.rowW / 2 + this.spacing * 0.75;
    const d = half / (Math.tan(hf / 2) * Math.cos(el - pitch));
    const row = [0, this.scene.rowY, 0];
    const eye = [0, row[1] + d * Math.sin(el), d * Math.cos(el)];
    const target = V3.add(eye, [0, -Math.sin(pitch), -Math.cos(pitch)]);
    e.setCamera(eye, target, vf);
    this.unitPerPx = 1 / e.pxPerUnit(row);
    this.scene.env.shadowCenter = [0, row[1], -this.rowW * 0.2 - 1];
    this.scene.env.shadowRadius = Math.max(6, this.rowW * 0.75 + 3);
    e.setLight(this.scene.env);
  }

  /// Screen x of each icon's place (for touch and for the liquid).
  restX(i) { return this.e.project([this.tileX(i), this.scene.rowY, 0]).x; }
  tileX(i) { return -this.rowW / 2 + i * this.spacing; }

  /// Moves every icon's model to its tile's physics state, then draws. tiles: the app's Tile objects.
  render(time, tiles, S) {
    if (!this.ok || !this.scene) return;
    const sc = this.scene;
    tiles.forEach((t, i) => {
      if (i >= sc.tiles.length) return;
      const lift = t.y * this.unitPerPx * 1.15;
      const vyW = t.vy * this.unitPerPx;
      sc.tiles[i].pose(lift, vyW, t.squash, t.angle, t.hold > 0 ? 1 : 0, time);
      // where it is on screen now (and where it rests): a touch on either counts
      const x = this.tileX(i);
      const top = this.e.project([x, sc.rowY + lift + sc.tileH, 0]), bottom = this.e.project([x, sc.rowY + lift, 0]);
      const rest = this.e.project([x, sc.rowY, 0]);
      const half = this.e.pxPerUnit([x, sc.rowY, 0]) * this.spacing * 0.5;
      this.rects[i] = { x: bottom.x, top: top.y, bottom: bottom.y, restY: rest.y, half };
    });
    this.e.render(time, sc);
  }
}

// ---------------------------------------------------------------- Sunset Pier

function buildPier(world) {
  const e = world.e, R = rng(5);
  const rowW = world.rowW;
  const pw = rowW + 2.2, deckY = 1.4, zNear = 4, zFar = -150;
  const meshes = [];
  const wood = (k) => { const b = hex(['#8a5a3b', '#7d5033', '#946342', '#6f4a31', '#86573a'][k % 5]); const j = 0.9 + R() * 0.2; return b.map((v) => v * j); };

  // the deck: planks across the pier, with small gaps
  const deck = new Geo();
  let k = 0;
  for (let z = zNear; z > zFar; z -= 0.26, k++) {
    const h = 0.07 + R() * 0.012;
    deck.box(M4.translate(R() * 0.04 - 0.02, deckY - h / 2 + (R() - 0.5) * 0.008, z), pw + (R() - 0.5) * 0.06, h, 0.235, wood(k));
  }
  meshes.push(e.mesh(deck, { mat: 1, spec: 0.12, rough: 0.8 }));
  // beams, piles, railings, lamps
  const frame = new Geo(), dark = hex('#3a2418'), wet = hex('#2a1a14');
  for (const side of [-1, 1]) {
    frame.box(M4.translate(side * (pw / 2 - 0.2), deckY - 0.22, (zNear + zFar) / 2), 0.25, 0.3, zNear - zFar, dark);
    for (let z = zNear - 1; z > zFar; z -= 3) {
      frame.cylinder(M4.translate(side * (pw / 2 - 0.2), (deckY - 0.3 - 1.2) / 2 + 0.0, z), 0.15, deckY + 0.9, 10, wet);
    }
    for (let z = zNear - 0.5; z > zFar + 1; z -= 2.5) {
      frame.box(M4.translate(side * (pw / 2 - 0.06), deckY + 0.5, z), 0.1, 1.0, 0.1, hex('#5a3a26'));
    }
    for (let z0 = zNear; z0 > zFar; z0 -= 20) {
      const len = Math.min(20, z0 - zFar);
      frame.box(M4.translate(side * (pw / 2 - 0.06), deckY + 1.02, z0 - len / 2), 0.13, 0.08, len, hex('#6b4630'), hex('#9a6a48'));
      frame.box(M4.translate(side * (pw / 2 - 0.06), deckY + 0.55, z0 - len / 2), 0.06, 0.06, len, hex('#5a3a26'));
    }
  }
  const glowList = [];
  for (let i = 0, z = -6; z > zFar + 4; z -= 11, i++) {
    const side = i % 2 ? 1 : -1, x = side * (pw / 2 - 0.06);
    frame.box(M4.translate(x, deckY + 1.3, z), 0.08, 2.6, 0.08, hex('#2b2b30'));
    frame.box(M4.translate(x - side * 0.25, deckY + 2.6, z), 0.55, 0.05, 0.05, hex('#2b2b30'));
    frame.box(M4.translate(x - side * 0.5, deckY + 2.52, z), 0.16, 0.14, 0.16, hex('#1d1d22'));
    glowList.push({ pos: [x - side * 0.5, deckY + 2.42, z], col: [1.0, 0.68, 0.36], size: 1.3, intensity: 0.9 });
    glowList.push({ pos: [x - side * 0.5, deckY + 2.42, z], col: [1.0, 0.85, 0.6], size: 0.25, intensity: 1.2 });
  }
  meshes.push(e.mesh(frame, { mat: 1, spec: 0.1, rough: 0.85 }));
  // a moored rowboat and a sailboat further out
  const boats = new Geo();
  boats.lathe(M4.chain(M4.translate(-pw / 2 - 2.2, 0.15, -9), M4.rotZ(Math.PI / 2), M4.scale(1, 1, 0.45)),
    [[0.0001, -1.5], [0.35, -1.2], [0.48, 0], [0.35, 1.2], [0.0001, 1.5]], 14, () => hex('#e9e4da'));
  boats.box(M4.translate(-pw / 2 - 2.2, 0.38, -9), 0.08, 0.06, 0.9, hex('#6b4630'));
  const sx = 16, sz = -55;
  boats.lathe(M4.chain(M4.translate(sx, 0.4, sz), M4.rotZ(Math.PI / 2), M4.scale(1, 1, 0.35)),
    [[0.0001, -3], [0.7, -2.4], [0.9, 0], [0.7, 2.4], [0.0001, 3]], 14, () => hex('#f2efe8'));
  boats.box(M4.translate(sx, 4.2, sz), 0.12, 7.5, 0.12, hex('#cfcac0'));
  const sail = new Geo();
  sail.face(M4.translate(sx, 0, sz), [[0.1, 1.2, 0], [2.6, 1.2, 0], [0.1, 7.6, 0], [0.1, 7.6, 0]], [0, 0, 1], hex('#f6efe2'));
  sail.face(M4.translate(sx, 0, sz), [[0.1, 7.6, 0], [0.1, 7.6, 0], [2.6, 1.2, 0], [0.1, 1.2, 0]], [0, 0, -1], hex('#f6efe2'));
  meshes.push(e.mesh(boats, { spec: 0.3, rough: 0.5 }));
  meshes.push(e.mesh(sail, { spec: 0.1, rough: 0.9, shadow: false }));
  // far headlands, melting into the haze
  const land = new Geo();
  for (const [x, z, w, h] of [[-90, -230, 70, 9], [-40, -260, 50, 5], [110, -250, 80, 7], [60, -300, 40, 4]]) {
    land.lathe(M4.chain(M4.translate(x, -0.5, z), M4.scale(w, h, w * 0.35)), [[1, 0], [0.9, 0.4], [0.6, 0.8], [0.25, 1], [0.0001, 1.02]], 24, () => hex('#4a2a4a'));
  }
  meshes.push(e.mesh(land, { spec: 0, rough: 1, shadow: false }));

  // the stacks of life rings: one stack per icon
  const tiles = [];
  const r = 0.12, Rr = 0.36, gap = 2 * r * 0.93;
  for (let i = 0; i < world.count; i++) {
    const rings = [];
    for (let k = 0; k < 3; k++) {
      const col = hex(RING_COLORS[(i + k * 5) % RING_COLORS.length]), white = hex('#f4efe4');
      const g = new Geo();
      const twist = R() * Math.PI;
      g.torus(M4.ident(), Rr, r, 36, 12, (t) => { const f = ((t * 4 + twist) % 1 + 1) % 1; return f < 0.2 ? white : col; });
      // the rope around the outside
      g.torus(M4.ident(), Rr + r * 0.98, r * 0.12, 36, 5, () => hex('#d9c7a0'));
      const m = e.mesh(g, { spec: 0.45, rough: 0.35 });
      meshes.push(m);
      rings.push({ m, rot: R() * Math.PI * 2, dx: (R() - 0.5) * 0.05, dz: (R() - 0.5) * 0.05, tilt: (R() - 0.5) * 0.06 });
    }
    const x = world.tileX(i);
    tiles.push({
      pose(lift, vy, squash, angle, held, time) {
        const spread = Math.max(0.55, Math.min(1.7, 1 - 2.4 * squash));
        rings.forEach((ring, k) => {
          // in flight the top ring leads and the lower ones trail (a slinky), on landing they close up
          const lag = -k * vy * 0.009;
          const y = deckY + lift + r + k * gap * spread + Math.max(-k * gap * 0.4, lag * (k ? 1 : 0)) + (k ? 0.002 : 0);
          const sxz = 1 + Math.max(-0.1, squash) * 0.5;
          ring.m.model = M4.chain(M4.translate(x + ring.dx, y, ring.dz), M4.rotY(ring.rot + angle * 0.004 * (k + 1)), M4.rotX(ring.tilt * (lift > 0.02 ? 3 : 1)), M4.scale(sxz, 1 - squash * 0.4, sxz));
          ring.m.emissive = held ? 0.12 : 0;
        });
      },
    });
  }

  const water = e.waterMesh(-300, 300, -350, 30, 90, [0.035, 0.02, 0.06]);
  const glows = e.glowMesh(glowList);
  const sunDir = V3.norm([0.06, 0.05, -1]);
  return {
    rowY: deckY, tileH: gap * 3, meshes, tiles, water, glows, cones: [],
    env: {
      sunDir, sunCol: [2.4, 1.1, 0.5], skyAmb: [0.26, 0.16, 0.3], groundAmb: [0.1, 0.05, 0.05],
      fogCol: [0.42, 0.17, 0.22], fogSun: [1.1, 0.45, 0.12], fogDen: 0.0055, exposure: 0.82, shadows: true,
      sky: { zenith: [0.04, 0.035, 0.16], horizon: [0.85, 0.3, 0.24], below: [0.25, 0.1, 0.16], sunGlow: [1.5, 0.6, 0.2],
        sunDisc: [9, 6, 3], sunSize: 0.00045, clouds: 0.9, cloudLit: [1.2, 0.55, 0.42], cloudDark: [0.22, 0.12, 0.26] },
    },
  };
}

// ---------------------------------------------------------------- Night Skatepark

function graffitiTexture() {
  const c = document.createElement('canvas'); c.width = 1536; c.height = 320;
  const g = c.getContext('2d');
  const bg = g.createLinearGradient(0, 0, 0, 320); bg.addColorStop(0, '#6d6880'); bg.addColorStop(1, '#4a465c');
  g.fillStyle = bg; g.fillRect(0, 0, 1536, 320);
  const R = rng(9);
  for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},${(R() * 0.08).toFixed(3)})`; g.fillRect(R() * 1536, R() * 320, 2, 2); }
  for (const x of [384, 768, 1152]) { g.fillStyle = 'rgba(20,18,30,0.55)'; g.fillRect(x, 0, 3, 320); }
  const neon = ['#00e5ff', '#c6ff00', '#ff3d7f', '#ffea00', '#b388ff'];
  for (let i = 0; i < 40; i++) { g.globalAlpha = 0.25 + R() * 0.35; g.fillStyle = neon[i % 5]; g.beginPath(); g.arc(R() * 1536, R() * 320, 2 + R() * 12, 0, 7); g.fill(); }
  g.globalAlpha = 1;
  g.save(); g.translate(768, 190); g.rotate(-0.06);
  g.font = '900 150px "Arial Black", "Helvetica Neue", Helvetica, Arial, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
  const grad = g.createLinearGradient(-500, -120, 500, 20); grad.addColorStop(0, '#ff3d7f'); grad.addColorStop(0.5, '#ff7a00'); grad.addColorStop(1, '#ffea00');
  g.lineJoin = 'round'; g.lineWidth = 22; g.strokeStyle = '#16081f'; g.strokeText('DOCKTAVE', 0, 0);
  g.fillStyle = grad; g.fillText('DOCKTAVE', 0, 0);
  for (let i = 0; i < 14; i++) { const x = -480 + R() * 960; g.fillStyle = grad; g.beginPath(); g.roundRect ? g.roundRect(x, -10, 8 + R() * 5, 20 + R() * 60, 5) : g.rect(x, -10, 9, 40); g.fill(); }
  g.lineWidth = 3; g.strokeStyle = 'rgba(255,255,255,0.55)'; g.strokeText('DOCKTAVE', -6, -6);
  g.restore();
  g.save(); g.translate(1330, 290); g.rotate(-0.08); g.font = 'italic 700 46px "Marker Felt", "Bradley Hand", cursive'; g.fillStyle = '#00e5ff'; g.textAlign = 'right'; g.fillText('by Tomash', 0, 0); g.restore();
  return c;
}

function buildSkate(world) {
  const e = world.e, R = rng(13);
  const rowW = world.rowW;
  const meshes = [];
  // the plaza
  const ground = new Geo();
  ground.face(M4.ident(), [[-80, 0, 30], [80, 0, 30], [80, 0, -90], [-80, 0, -90]], [0, 1, 0], hex('#77748a'));
  meshes.push(e.mesh(ground, { mat: 2, spec: 0.15, rough: 0.7, shadow: false }));
  // the graffiti wall, with the city behind
  const wallZ = -26, wallW = 46, wallH = 6.5;
  const wall = new Geo();
  wall.face(M4.translate(0, wallH / 2, wallZ), [[-wallW / 2, -wallH / 2, 0], [wallW / 2, -wallH / 2, 0], [wallW / 2, wallH / 2, 0], [-wallW / 2, wallH / 2, 0]], [0, 0, 1], [1, 1, 1],
    [[0, 1], [1, 1], [1, 0], [0, 0]]);
  meshes.push(e.mesh(wall, { mat: 4, spec: 0.05, rough: 0.9, tex: e.texture(graffitiTexture()) }));
  const walls = new Geo();
  walls.box(M4.translate(0, wallH / 2, wallZ - 0.3), wallW, wallH, 0.55, hex('#57536a'), hex('#7a7690'));
  walls.box(M4.translate(0, wallH + 0.08, wallZ), wallW, 0.16, 0.7, hex('#8a86a0'));
  // a box ledge with a steel edge, a quarter pipe on the left, a grind rail on the right
  walls.box(M4.translate(-0.5, 0.28, -15), 4.5, 0.56, 1.3, hex('#8f8ca2'));
  walls.box(M4.translate(-0.5, 0.57, -14.36), 4.5, 0.04, 0.05, hex('#d9dde4'));
  meshes.push(e.mesh(walls, { mat: 2, spec: 0.1, rough: 0.8 }));
  const qp = new Geo(), qx0 = -11.5, qx1 = -5.5, qz0 = -16, qz1 = -8, qh = 2.4;
  // the concave face: a quarter circle from the deck down to the plaza
  const N = 16;
  for (let i = 0; i < N; i++) {
    const a0 = i / N * Math.PI / 2, a1 = (i + 1) / N * Math.PI / 2;
    const c0 = [qx0 + 1.5 + (qx1 - qx0 - 1.5) * (1 - Math.cos(a0)), qh * (1 - Math.sin(a0))];
    const c1 = [qx0 + 1.5 + (qx1 - qx0 - 1.5) * (1 - Math.cos(a1)), qh * (1 - Math.sin(a1))];
    const dx = c1[0] - c0[0], dy = c1[1] - c0[1], l = Math.hypot(dx, dy);
    const nn = [-dy / l, dx / l, 0];
    qp.face(M4.ident(), [[c0[0], c0[1], qz1], [c1[0], c1[1], qz1], [c1[0], c1[1], qz0], [c0[0], c0[1], qz0]], nn[1] < 0 ? V3.scale(nn, -1) : nn, hex('#9c98b0'));
  }
  qp.box(M4.translate(qx0 + 0.75, qh / 2, (qz0 + qz1) / 2), 1.5, qh, qz1 - qz0, hex('#6e6a82'), hex('#8a86a0'));
  meshes.push(e.mesh(qp, { mat: 2, spec: 0.2, rough: 0.6 }));
  const steel = new Geo();
  steel.cylinder(M4.chain(M4.translate(qx0 + 1.5, qh, (qz0 + qz1) / 2), M4.rotX(Math.PI / 2)), 0.07, qz1 - qz0, 12, hex('#d8dce4'));
  steel.cylinder(M4.chain(M4.translate(6.5, 0.48, -7.5), M4.rotZ(Math.PI / 2)), 0.05, 7, 12, hex('#cfd4dc'));
  for (const x of [3.6, 6.5, 9.4]) steel.box(M4.translate(x, 0.22, -7.5), 0.06, 0.44, 0.06, hex('#5c616c'));
  meshes.push(e.mesh(steel, { spec: 1.0, rough: 0.15 }));
  // floodlights: poles, heads, glowing bulbs, light cones, and the light itself
  const lights = [[-4.2, 8.5, -17], [4.8, 8.5, -20]];
  const poles = new Geo(), glowList = [], cones = [];
  for (const [x, y, z] of lights) {
    poles.box(M4.translate(x, y / 2, z), 0.22, y, 0.22, hex('#26252e'));
    poles.box(M4.translate(x, y + 0.2, z + 0.25), 1.4, 0.45, 0.5, hex('#1c1b22'));
    glowList.push({ pos: [x, y - 0.05, z + 0.3], col: [1.0, 0.92, 0.72], size: 5, intensity: 0.8 });
    glowList.push({ pos: [x, y - 0.05, z + 0.3], col: [1.0, 1.0, 0.9], size: 0.9, intensity: 1.5 });
    const cone = new Geo();
    const seg = 24, rad = 7.5;
    const apex = cone.vert([0, 0, 0], [0, 1, 0], [0.11, 0.1, 0.08]);
    const ring = [];
    for (let s = 0; s <= seg; s++) { const a = s / seg * Math.PI * 2; ring.push(cone.vert([Math.cos(a) * rad, -y, Math.sin(a) * rad], [0, 1, 0], [0, 0, 0])); }
    for (let s = 0; s < seg; s++) cone.tri(apex, ring[s], ring[s + 1]);
    const cm = e.mesh(cone, { shadow: false });
    cm.model = M4.translate(x, y - 0.1, z + 0.3);
    cones.push(cm);
  }
  meshes.push(e.mesh(poles, { spec: 0.3, rough: 0.5 }));
  // the city skyline, windows lit
  const city = new Geo();
  for (let i = 0; i < 26; i++) {
    const x = -140 + i * 11 + R() * 6, w = 6 + R() * 8, h = 6 + R() * 16, z = -120 - R() * 40;
    city.box(M4.translate(x, h / 2, z), w, h, 5, hex('#151226'));
    for (let k = 0; k < 6; k++) if (R() < 0.6) glowList.push({ pos: [x + (R() - 0.5) * w * 0.8, R() * h, z + 2.6], col: [1.0, 0.75, 0.45], size: 0.6, intensity: 0.45 });
  }
  meshes.push(e.mesh(city, { spec: 0, rough: 1, shadow: false }));

  // the skateboard: deck (griptape on top, maple plies at the edge), trucks and wheels
  const len = rowW + 1.7, hw = 0.47, deckY = 0.34, th = 0.05;
  const U = 70, Vn = 6;
  const shape = (u, v) => {
    const a = Math.abs(u);
    const w = a < 0.8 ? hw : hw * Math.sqrt(Math.max(0, 1 - Math.pow((a - 0.8) / 0.2, 2)));
    const kick = a > 0.74 ? Math.pow((a - 0.74) / 0.26, 2) * 0.22 : 0;
    return [u * len / 2, deckY + kick, v * Math.max(0.0001, w)];
  };
  const top = new Geo(), edge = new Geo();
  const base = top.count;
  for (let i = 0; i <= U; i++) for (let j = 0; j <= Vn; j++) {
    const u = -1 + 2 * i / U, v = -1 + 2 * j / Vn;
    const p = shape(u, v), pu = shape(Math.min(1, u + 0.01), v), pv = shape(u, Math.min(1, v + 0.05));
    const n = V3.norm(V3.cross(V3.sub(pv, p), V3.sub(pu, p)));
    top.vert(p, n[1] < 0 ? V3.scale(n, -1) : n, hex('#1b1b20'));
  }
  for (let i = 0; i < U; i++) for (let j = 0; j < Vn; j++) { const a = base + i * (Vn + 1) + j; top.quad(a, a + 1, a + Vn + 2, a + Vn + 1); }
  // the edge all round, in maple plies, and the bottom with a graphic's colours
  const plies = ['#d9b27a', '#e05a8a', '#d9b27a', '#3fa7ff', '#c99a5c'].map(hex);
  for (const side of [-1, 1]) for (let i = 0; i < U; i++) {
    const u0 = -1 + 2 * i / U, u1 = -1 + 2 * (i + 1) / U;
    const a = shape(u0, side), b = shape(u1, side);
    for (let p = 0; p < plies.length; p++) {
      const y0 = -th * p / plies.length, y1 = -th * (p + 1) / plies.length;
      edge.face(M4.ident(), [[a[0], a[1] + y1, a[2]], [b[0], b[1] + y1, b[2]], [b[0], b[1] + y0, b[2]], [a[0], a[1] + y0, a[2]]], [0, 0, side], plies[p]);
    }
    edge.face(M4.ident(), [[a[0], a[1] - th, 0], [b[0], b[1] - th, 0], [b[0], b[1] - th, a[2]], [a[0], a[1] - th, a[2]]], [0, -1, 0], hex(i % 10 < 5 ? '#ff3d7f' : '#ffd23f'));
  }
  meshes.push(e.mesh(top, { mat: 3, spec: 0.05, rough: 0.95 }));
  meshes.push(e.mesh(edge, { spec: 0.2, rough: 0.6 }));
  const trucks = new Geo();
  for (const s of [-1, 1]) {
    const x = s * (len / 2 - 0.62);
    trucks.box(M4.translate(x, deckY - th - 0.03, 0), 0.32, 0.05, 0.22, hex('#2a2c33'));
    trucks.box(M4.translate(x, deckY - th - 0.11, 0), 0.14, 0.12, 0.5, hex('#aeb4be'));
    trucks.cylinder(M4.chain(M4.translate(x, 0.09, 0), M4.rotX(Math.PI / 2)), 0.018, 0.82, 8, hex('#c9ced6'));
    for (const z of [-0.36, 0.36]) trucks.cylinder(M4.chain(M4.translate(x, 0.09, z), M4.rotX(Math.PI / 2)), 0.09, 0.09, 18, hex('#efe6cf'));
  }
  meshes.push(e.mesh(trucks, { spec: 0.7, rough: 0.3 }));

  // the icons: skate wheels standing on the board, facing the camera
  const tiles = [];
  const wr = 0.31, ww = 0.22;
  for (let i = 0; i < world.count; i++) {
    const col = hex(WHEEL_COLORS[i % WHEEL_COLORS.length]);
    const g = new Geo();
    const prof = [[0.0001, ww / 2], [0.1, ww / 2], [0.1, ww / 2 + 0.004], [wr - 0.04, ww / 2], [wr - 0.008, ww / 2 - 0.02], [wr, ww / 2 - 0.05],
      [wr, -ww / 2 + 0.05], [wr - 0.008, -ww / 2 + 0.02], [wr - 0.04, -ww / 2], [0.1, -ww / 2 - 0.004], [0.1, -ww / 2], [0.0001, -ww / 2]];
    const hub = hex('#d4d8de'), core = hex('#2a2c33');
    g.lathe(M4.rotX(Math.PI / 2), prof, 40, (t, j) => (j <= 1 || j >= 10 ? (j === 0 || j === 11 ? core : hub) : col));
    // a printed stripe on the face, so the spin shows
    g.box(M4.translate(0, wr * 0.62, ww / 2 + 0.002), 0.05, 0.11, 0.004, hex('#ffffff'));
    const m = e.mesh(g, { mat: 0, spec: 0.6, rough: 0.28, emissive: 0.04 });
    meshes.push(m);
    const x = world.tileX(i);
    tiles.push({
      pose(lift, vy, squash, angle, held) {
        m.model = M4.chain(M4.translate(x, deckY + wr + lift, 0), M4.rotZ(-angle * Math.PI / 180), M4.scale(1 + squash * 0.5, 1 - squash * 0.6, 1));
        m.emissive = held ? 0.2 : 0.04;
      },
    });
  }

  const glows = e.glowMesh(glowList);
  return {
    rowY: deckY, tileH: wr * 2, meshes, tiles, water: null, glows, cones,
    env: {
      sunDir: V3.norm([-0.35, 0.8, 0.45]), sunCol: [0.22, 0.24, 0.42], skyAmb: [0.035, 0.035, 0.07], groundAmb: [0.02, 0.016, 0.025],
      fogCol: [0.035, 0.022, 0.055], fogSun: [0, 0, 0], fogDen: 0.022, exposure: 1.35, shadows: true,
      points: [{ pos: lights[0], col: [3.6, 3.0, 2.1], spot: true }, { pos: lights[1], col: [3.6, 3.0, 2.1], spot: true }, { pos: [0, 3.2, 5], col: [2.2, 2.0, 2.3] }],
      sky: { zenith: [0.015, 0.015, 0.06], horizon: [0.3, 0.14, 0.26], below: [0.05, 0.03, 0.06], sunGlow: [0, 0, 0], sunDisc: [0, 0, 0], sunSize: 0.0004, stars: 1.0, clouds: 0 },
    },
  };
}
