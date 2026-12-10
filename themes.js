// Docktave Web: the themes. Swipe sideways to change. Each theme is a scene behind the liquid (art), a Dock
// (skin), the things that dance on it (icons), and the liquid's colours. Everything is drawn here, as SVG.

import { ICONS } from './icons.js';

const svgUrl = (s) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);

/// a small seeded random, so a scene looks the same every time
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

// ---------------------------------------------------------------- Glass (the Mac's look)

const glass = {
  id: 'glass',
  band: '#24215a',
  name: 'Glass',
  base: '#0b0a18',
  palette: [[0.33, 0.56, 1.00], [0.64, 0.46, 1.00], [1.00, 0.48, 0.72], [1.00, 0.68, 0.42], [0.40, 0.84, 1.00]],
  liquidOpacity: 0.9,
  liquidTint: [0.012, 0.014, 0.03],
  round: false,
  spin: 0,
  icons: ICONS.map((i) => i.url),
  art: () => `
    <div class="glass-bg">
      <div class="blob b1"></div><div class="blob b2"></div><div class="blob b3"></div><div class="blob b4"></div>
      <div class="pulse"></div>
    </div>`,
  skin: (w, h, r) => `<div class="glass-skin" style="border-radius:${r}px"></div>`,
};

// ---------------------------------------------------------------- Sunset Pier

const RING_COLORS = ['#e63946', '#ff8c1a', '#ffd23f', '#2ec4b6', '#3a86ff', '#ff5d8f', '#8ac926', '#9b5de5', '#f15bb5', '#00bbf9', '#fb5607', '#06d6a0'];

function lifeRing(color, i) {
  const c = 2 * Math.PI * 33;
  const band = c / 4 * 0.42, gap = c / 4 - band;
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs>
  <radialGradient id="s${i}" cx="0.38" cy="0.32" r="0.75"><stop offset="0" stop-color="#fff" stop-opacity="0.45"/><stop offset="0.45" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></radialGradient>
  <mask id="m${i}"><circle cx="50" cy="50" r="45" fill="#fff"/><circle cx="50" cy="50" r="21" fill="#000"/></mask>
</defs>
<circle cx="50" cy="50" r="33" fill="none" stroke="${color}" stroke-width="23"/>
<circle cx="50" cy="50" r="33" fill="none" stroke="#fbf7ee" stroke-width="23" stroke-dasharray="${band.toFixed(2)} ${gap.toFixed(2)}" stroke-dashoffset="${(band / 2).toFixed(2)}" transform="rotate(-45 50 50)"/>
<rect x="0" y="0" width="100" height="100" fill="url(#s${i})" mask="url(#m${i})"/>
<circle cx="50" cy="50" r="44.6" fill="none" stroke="rgba(0,0,0,0.25)" stroke-width="1"/>
<circle cx="50" cy="50" r="21.4" fill="none" stroke="rgba(0,0,0,0.3)" stroke-width="1"/>
${[0, 90, 180, 270].map((a) => `<path d="M50 5 Q 72 10 82 25" transform="rotate(${a + 20} 50 50)" fill="none" stroke="#e8d6ad" stroke-width="2.6" stroke-linecap="round" stroke-dasharray="3 1.6"/>`).join('')}
${[0, 90, 180, 270].map((a) => `<rect x="47.5" y="3" width="5" height="9" rx="1.5" fill="#d9c49a" transform="rotate(${a + 20} 50 50)"/>`).join('')}
</svg>`);
}

function pierArt(W, H) {
  const hz = Math.round(H * 0.56);
  const sunR = Math.min(W, H) * 0.2, sunX = W * 0.64, sunY = hz + sunR * 0.18;
  const R = rng(7);
  let ripples = '';
  for (let i = 0; i < 26; i++) {
    const y = hz + 6 + Math.pow(i / 26, 1.5) * (H - hz);
    const len = 20 + R() * 70 * (1 + i / 10), x = R() * W;
    ripples += `<rect class="ripple" style="animation-delay:-${(R() * 6).toFixed(2)}s" x="${x.toFixed(0)}" y="${y.toFixed(0)}" width="${len.toFixed(0)}" height="${(1 + i / 14).toFixed(1)}" rx="1" fill="#ffd7a8" opacity="0.25"/>`;
  }
  let glitter = '';
  for (let i = 0; i < 22; i++) {
    const y = hz + 4 + Math.pow(i / 22, 1.3) * (H - hz) * 0.9;
    const spread = sunR * (0.5 + i / 12);
    const len = spread * (0.3 + R() * 0.6);
    glitter += `<rect class="glitter" style="animation-delay:-${(R() * 3).toFixed(2)}s" x="${(sunX - len / 2 + (R() - 0.5) * spread * 0.6).toFixed(0)}" y="${y.toFixed(0)}" width="${len.toFixed(0)}" height="${(1.5 + i / 9).toFixed(1)}" rx="1.5" fill="#fff1b8"/>`;
  }
  let gulls = '';
  for (let i = 0; i < 7; i++) {
    const top = H * (0.08 + R() * 0.38), scale = 0.6 + R() * 0.9, dur = 22 + R() * 26, delay = -R() * dur;
    const flap = 0.5 + R() * 0.5, dir = R() < 0.5 ? 'gull-ltr' : 'gull-rtl';
    gulls += `<div class="gull ${dir}" style="top:${top.toFixed(0)}px; animation-duration:${dur.toFixed(1)}s; animation-delay:${delay.toFixed(1)}s; --s:${scale.toFixed(2)}">
      <svg viewBox="0 0 40 16" style="animation-duration:${flap.toFixed(2)}s"><path d="M2 12 Q 11 1 20 10 Q 29 1 38 12" fill="none" stroke="#2a1530" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;
  }
  return `
  <svg class="scene" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="pSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#21163f"/><stop offset="0.35" stop-color="#5a2a6e"/>
        <stop offset="0.7" stop-color="#d9557a"/><stop offset="0.88" stop-color="#ff9150"/><stop offset="1" stop-color="#ffc56b"/>
      </linearGradient>
      <linearGradient id="pSea" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#e97a5c"/><stop offset="0.25" stop-color="#9c3f6c"/><stop offset="1" stop-color="#1c1233"/>
      </linearGradient>
      <radialGradient id="pSun"><stop offset="0" stop-color="#fff6c8"/><stop offset="0.6" stop-color="#ffd27a"/><stop offset="1" stop-color="#ff9a4d"/></radialGradient>
      <radialGradient id="pGlow"><stop offset="0" stop-color="#ffcf7a" stop-opacity="0.75"/><stop offset="1" stop-color="#ff6f61" stop-opacity="0"/></radialGradient>
      <clipPath id="pAbove"><rect x="0" y="0" width="${W}" height="${hz}"/></clipPath>
    </defs>
    <rect width="${W}" height="${hz}" fill="url(#pSky)"/>
    <circle cx="${sunX}" cy="${sunY}" r="${sunR * 3.2}" fill="url(#pGlow)" clip-path="url(#pAbove)"/>
    <ellipse cx="${W * 0.25}" cy="${hz * 0.45}" rx="${W * 0.35}" ry="5" fill="#ff8fa3" opacity="0.28"/>
    <ellipse cx="${W * 0.7}" cy="${hz * 0.33}" rx="${W * 0.28}" ry="4" fill="#ffb3a1" opacity="0.22"/>
    <ellipse cx="${W * 0.45}" cy="${hz * 0.72}" rx="${W * 0.4}" ry="6" fill="#ffa27a" opacity="0.3"/>
    <circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="url(#pSun)" clip-path="url(#pAbove)"/>
    <path d="M0 ${hz} L0 ${hz - 18} Q ${W * 0.08} ${hz - 34} ${W * 0.18} ${hz - 22} Q ${W * 0.26} ${hz - 14} ${W * 0.34} ${hz - 6} L ${W * 0.38} ${hz} Z" fill="#3a1d48" opacity="0.9"/>
    <g fill="#2b1636">
      <path d="M${W * 0.2} ${hz - 1} l18 0 l-3 4 l-12 0 z"/><path d="M${W * 0.2 + 9} ${hz - 2} l0 -22 l9 20 z"/>
      <path d="M${W * 0.86} ${hz - 1} l12 0 l-2 3 l-8 0 z"/><path d="M${W * 0.86 + 6} ${hz - 2} l0 -14 l6 13 z"/>
    </g>
    <rect y="${hz}" width="${W}" height="${H - hz}" fill="url(#pSea)"/>
    <rect y="${hz}" width="${W}" height="1.5" fill="#ffe0a0" opacity="0.7"/>
    ${glitter}
    ${ripples}
  </svg>
  ${gulls}`;
}

function pierSkin(w, h) {
  const deckTop = h * 0.56, deckFront = h * 0.9, beamBottom = h * 1.12, postBottom = h * 2.2;
  const posts = Math.max(3, Math.round(w / 70));
  let s = `<svg class="pier" viewBox="0 ${-h * 0.2} ${w} ${h * 2.4}" width="${w}" height="${h * 2.4}" style="top:${-h * 0.2}px" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="dk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#b9824f"/><stop offset="1" stop-color="#8a5a33"/></linearGradient>
    <linearGradient id="bm" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#6e4325"/><stop offset="1" stop-color="#4a2b17"/></linearGradient>
    <linearGradient id="ps" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3b2414"/><stop offset="0.4" stop-color="#7a4e2c"/><stop offset="1" stop-color="#2e1b0e"/></linearGradient>
    <linearGradient id="wet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#1c1233" stop-opacity="0.85"/></linearGradient>
  </defs>`;
  for (let i = 0; i <= posts; i++) {
    const x = (i / posts) * (w - 16) + 8;
    s += `<rect x="${x - 7}" y="${deckFront}" width="14" height="${postBottom - deckFront}" rx="3" fill="url(#ps)"/>`;
  }
  s += `<rect x="0" y="${beamBottom}" width="${w}" height="${postBottom - beamBottom}" fill="url(#wet)"/>`;
  // the deck: three boards running along it, seen a little from above
  const boards = 3, bh = (deckFront - deckTop) / boards;
  for (let b = 0; b < boards; b++) {
    const y = deckTop + b * bh;
    const shade = ['#c48d58', '#b47f4c', '#a87444'][b];
    s += `<rect x="0" y="${y}" width="${w}" height="${bh - 1.2}" fill="${shade}"/>`;
    const R = rng(11 + b);
    for (let k = 0; k < 5; k++) s += `<rect x="${(R() * w).toFixed(0)}" y="${(y + 1 + R() * (bh - 4)).toFixed(1)}" width="${(20 + R() * 40).toFixed(0)}" height="0.8" fill="#6b4224" opacity="0.35"/>`;
    for (let k = 1; k < 4; k++) s += `<rect x="${((k + b * 0.37) / 4 * w).toFixed(0)}" y="${y}" width="1.2" height="${bh - 1.2}" fill="#5a3619" opacity="0.5"/>`;
  }
  s += `<rect x="0" y="${deckTop - 1}" width="${w}" height="2" fill="#e2b37a" opacity="0.8"/>`;
  s += `<rect x="0" y="${deckFront}" width="${w}" height="${beamBottom - deckFront}" fill="url(#bm)"/>`;
  for (let i = 0; i <= posts; i++) {
    const x = (i / posts) * (w - 16) + 8;
    s += `<circle cx="${x}" cy="${(deckFront + beamBottom) / 2}" r="2.2" fill="#c9b08a"/>`;
  }
  // a rope swagging between the posts
  let rope = `M 8 ${deckFront + 6}`;
  for (let i = 1; i <= posts; i++) {
    const x0 = ((i - 1) / posts) * (w - 16) + 8, x1 = (i / posts) * (w - 16) + 8;
    rope += ` Q ${(x0 + x1) / 2} ${beamBottom + 16} ${x1} ${deckFront + 6}`;
  }
  s += `<path d="${rope}" fill="none" stroke="#e8d6ad" stroke-width="2.6" stroke-dasharray="3 1.4" stroke-linecap="round"/>`;
  s += `<rect x="${w * 0.02}" y="${deckTop - 9}" width="9" height="10" rx="3" fill="#2f2a30"/><rect x="${w * 0.98 - 9}" y="${deckTop - 9}" width="9" height="10" rx="3" fill="#2f2a30"/>`;
  s += `</svg>`;
  return s;
}

const pier = {
  id: 'pier',
  band: '#1c1233',
  name: 'Sunset Pier',
  base: '#1c1233',
  palette: [[1.0, 0.55, 0.30], [1.0, 0.36, 0.46], [0.98, 0.78, 0.38], [0.72, 0.38, 0.78], [1.0, 0.86, 0.62]],
  liquidOpacity: 0.55,
  liquidTint: [0.012, 0.006, 0.004],
  round: true,
  spin: 0.12,
  icons: RING_COLORS.map(lifeRing),
  art: pierArt,
  skin: pierSkin,
};

// ---------------------------------------------------------------- Night Skatepark

const WHEEL_COLORS = ['#ff3d7f', '#00e5ff', '#c6ff00', '#ffea00', '#ff7a00', '#b388ff', '#f5f5f5', '#ff5252', '#1de9b6', '#ff80ab', '#40c4ff', '#ffd740'];

function wheel(color, i) {
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs>
  <radialGradient id="w${i}" cx="0.42" cy="0.38" r="0.7"><stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="0.55" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.3"/></radialGradient>
  <radialGradient id="h${i}" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#9aa0a8"/></radialGradient>
</defs>
<circle cx="50" cy="50" r="45" fill="${color}"/>
<circle cx="50" cy="50" r="45" fill="url(#w${i})"/>
<circle cx="50" cy="50" r="40" fill="none" stroke="rgba(255,255,255,0.35)" stroke-width="1.2"/>
<path d="M 24 34 A 30 30 0 0 1 50 20" fill="none" stroke="rgba(255,255,255,0.9)" stroke-width="4" stroke-linecap="round"/>
<path d="M 76 66 A 30 30 0 0 1 58 79" fill="none" stroke="rgba(0,0,0,0.35)" stroke-width="3" stroke-linecap="round"/>
<circle cx="50" cy="50" r="21" fill="url(#h${i})"/>
<circle cx="50" cy="50" r="13" fill="#2b2d33"/>
<circle cx="50" cy="50" r="13" fill="none" stroke="#6b6f78" stroke-width="2" stroke-dasharray="3 2.6"/>
<circle cx="50" cy="50" r="5" fill="#c9cdd3"/>
<circle cx="47.5" cy="47.5" r="1.6" fill="#fff"/>
</svg>`);
}

function skateArt(W, H) {
  const R = rng(21);
  const wallTop = H * 0.3, wallBottom = H * 0.66;
  let stars = '';
  for (let i = 0; i < 40; i++) stars += `<circle cx="${(R() * W).toFixed(0)}" cy="${(R() * wallTop * 0.9).toFixed(0)}" r="${(0.5 + R() * 1.2).toFixed(1)}" fill="#fff" opacity="${(0.3 + R() * 0.6).toFixed(2)}"/>`;
  const fs = Math.min(W * 0.16, (wallBottom - wallTop) * 0.42);
  let splats = '';
  const neon = ['#00e5ff', '#c6ff00', '#ff3d7f', '#ffea00', '#b388ff'];
  for (let i = 0; i < 18; i++) {
    const x = R() * W, y = wallTop + 10 + R() * (wallBottom - wallTop - 20), r = 2 + R() * 9;
    splats += `<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${r.toFixed(1)}" fill="${neon[i % 5]}" opacity="${(0.35 + R() * 0.4).toFixed(2)}"/>`;
  }
  const cx = W / 2, cy = (wallTop + wallBottom) / 2 + fs * 0.1;
  let drips = '';
  for (let i = 0; i < 9; i++) {
    const x = cx - fs * 2.6 + R() * fs * 5.2, len = 10 + R() * 30;
    drips += `<rect x="${x.toFixed(0)}" y="${(cy + fs * 0.05).toFixed(0)}" width="${(3 + R() * 3).toFixed(1)}" height="${len.toFixed(0)}" rx="2.5" fill="url(#gTag)"/>`;
  }
  return `
  <svg class="scene" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="sSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#07061a"/><stop offset="1" stop-color="#231445"/></linearGradient>
      <linearGradient id="sWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3d3a56"/><stop offset="1" stop-color="#2a2740"/></linearGradient>
      <linearGradient id="sFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4660"/><stop offset="1" stop-color="#1e1b2e"/></linearGradient>
      <linearGradient id="gTag" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff3d7f"/><stop offset="0.5" stop-color="#ff7a00"/><stop offset="1" stop-color="#ffea00"/></linearGradient>
      <linearGradient id="cone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff8e0" stop-opacity="0.32"/><stop offset="1" stop-color="#fff8e0" stop-opacity="0"/></linearGradient>
      <radialGradient id="lamp"><stop offset="0" stop-color="#fffbe8"/><stop offset="0.3" stop-color="#fff1b8" stop-opacity="0.8"/><stop offset="1" stop-color="#ffe08a" stop-opacity="0"/></radialGradient>
      <pattern id="fence" width="16" height="16" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <rect width="16" height="16" fill="none" stroke="#c8c3e0" stroke-opacity="0.16" stroke-width="1.2"/></pattern>
      <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="3"/><feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.09 0"/></filter>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#sSky)"/>
    ${stars}
    <rect y="${wallTop - H * 0.13}" width="${W}" height="${H * 0.13}" fill="url(#fence)"/>
    <rect y="${wallTop - H * 0.13}" width="${W}" height="2" fill="#8a85a8" opacity="0.5"/>
    <rect y="${wallTop}" width="${W}" height="${wallBottom - wallTop}" fill="url(#sWall)"/>
    ${[0.25, 0.5, 0.75].map((f) => `<rect x="${W * f}" y="${wallTop}" width="1.5" height="${wallBottom - wallTop}" fill="#1c1a2c" opacity="0.6"/>`).join('')}
    ${splats}
    <g transform="rotate(-6 ${cx} ${cy})">
      ${drips}
      <text x="${cx}" y="${cy}" text-anchor="middle" font-family="'Arial Black', 'Helvetica Neue', Arial, sans-serif" font-weight="900" font-size="${fs.toFixed(0)}" letter-spacing="-1"
        fill="url(#gTag)" stroke="#16081f" stroke-width="${(fs * 0.12).toFixed(1)}" stroke-linejoin="round" paint-order="stroke">DOCKTAVE</text>
      <text x="${cx - fs * 0.04}" y="${cy - fs * 0.05}" text-anchor="middle" font-family="'Arial Black', 'Helvetica Neue', Arial, sans-serif" font-weight="900" font-size="${fs.toFixed(0)}" letter-spacing="-1"
        fill="none" stroke="#fff" stroke-opacity="0.55" stroke-width="1.4">DOCKTAVE</text>
      <path d="M ${cx - fs * 1.2} ${cy - fs * 0.95} l ${fs * 0.15} ${-fs * 0.3} l ${fs * 0.15} ${fs * 0.18} l ${fs * 0.15} ${-fs * 0.3} l ${fs * 0.15} ${fs * 0.3} z" fill="#ffea00" stroke="#16081f" stroke-width="3" stroke-linejoin="round"/>
    </g>
    <text x="${W * 0.86}" y="${wallBottom - 14}" text-anchor="end" font-family="'Marker Felt', 'Bradley Hand', cursive" font-style="italic" font-weight="700" font-size="${(fs * 0.36).toFixed(0)}"
      fill="#00e5ff" transform="rotate(-8 ${W * 0.86} ${wallBottom - 14})" opacity="0.9">by Tomash</text>
    <rect y="${wallBottom}" width="${W}" height="${H - wallBottom}" fill="url(#sFloor)"/>
    <path d="M ${W * 0.62} ${H} L ${W * 0.62} ${H * 0.98} Q ${W} ${H * 0.97} ${W} ${wallBottom + 6} L ${W} ${H} Z" fill="#57526e"/>
    <path d="M ${W * 0.62} ${H * 0.98} Q ${W} ${H * 0.97} ${W} ${wallBottom + 6}" fill="none" stroke="#c9cbd6" stroke-width="3"/>
    <path d="M ${W * 0.1} ${H * 0.8} l ${W * 0.08} 6 l ${W * 0.05} -3 M ${W * 0.4} ${H * 0.88} l ${W * 0.06} -4" stroke="#14111f" stroke-width="1.5" fill="none" opacity="0.7"/>
    <rect width="${W}" height="${H}" filter="url(#grain)"/>
    <g style="mix-blend-mode:screen">
      <path d="M ${W * 0.1} ${H * 0.06} L ${W * -0.25} ${H} L ${W * 0.55} ${H} Z" fill="url(#cone)"/>
      <path d="M ${W * 0.9} ${H * 0.06} L ${W * 0.45} ${H} L ${W * 1.25} ${H} Z" fill="url(#cone)"/>
    </g>
    <rect x="${W * 0.1 - 1.5}" y="${H * 0.06}" width="3" height="${wallTop - H * 0.06}" fill="#15131f"/>
    <rect x="${W * 0.9 - 1.5}" y="${H * 0.06}" width="3" height="${wallTop - H * 0.06}" fill="#15131f"/>
    <circle cx="${W * 0.1}" cy="${H * 0.06}" r="${W * 0.12}" fill="url(#lamp)"/>
    <circle cx="${W * 0.9}" cy="${H * 0.06}" r="${W * 0.12}" fill="url(#lamp)"/>
  </svg>`;
}

function skateSkin(w, h) {
  const top = h * 0.84;
  return `<svg class="ledge" viewBox="0 0 ${w} ${h * 2.2}" width="${w}" height="${h * 2.2}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="cc" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8d8aa0"/><stop offset="0.5" stop-color="#6c6982"/><stop offset="1" stop-color="#3a374c"/></linearGradient>
    <linearGradient id="cp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f4f6fa"/><stop offset="0.35" stop-color="#a9afba"/><stop offset="0.7" stop-color="#5d636e"/><stop offset="1" stop-color="#c3c8d0"/></linearGradient>
    <filter id="cgrain"><feTurbulence type="fractalNoise" baseFrequency="1.2" numOctaves="2" seed="5"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.35 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
  </defs>
  <rect x="0" y="${top}" width="${w}" height="${h * 2.2 - top}" fill="url(#cc)"/>
  <rect x="0" y="${top}" width="${w}" height="${h * 2.2 - top}" fill="#000" filter="url(#cgrain)"/>
  <rect x="0" y="${top + 10}" width="${w}" height="3" fill="#000" opacity="0.18"/>
  <path d="M ${w * 0.15} ${top + 18} q 30 6 60 2 M ${w * 0.6} ${top + 24} q 22 -4 50 3" stroke="#2a2838" stroke-width="2" fill="none" opacity="0.35"/>
  <rect x="0" y="${top - 5}" width="${w}" height="10" rx="5" fill="url(#cp)"/>
  <rect x="0" y="${top - 4}" width="${w}" height="1.5" fill="#fff" opacity="0.8"/>
  ${[0.12, 0.5, 0.88].map((f) => `<circle cx="${w * f}" cy="${top + 8}" r="2" fill="#3a3d45"/>`).join('')}
</svg>`;
}

const skate = {
  id: 'skate',
  band: '#1e1b2e',
  name: 'Night Skatepark',
  base: '#1e1b2e',
  palette: [[1.0, 0.24, 0.62], [0.1, 0.9, 1.0], [0.78, 1.0, 0.12], [1.0, 0.9, 0.1], [0.68, 0.42, 1.0]],
  liquidOpacity: 0.72,
  liquidTint: [0.008, 0.006, 0.02],
  round: true,
  spin: 1,
  icons: WHEEL_COLORS.map(wheel),
  art: skateArt,
  skin: skateSkin,
};

export const THEMES = [glass, pier, skate];
