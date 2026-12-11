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
  <radialGradient id="s${i}" cx="0.36" cy="0.3" r="0.8"><stop offset="0" stop-color="#fff" stop-opacity="0.55"/><stop offset="0.35" stop-color="#fff" stop-opacity="0.08"/><stop offset="0.75" stop-color="#000" stop-opacity="0.12"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient>
  <radialGradient id="t${i}" cx="0.5" cy="0.5" r="0.5"><stop offset="0.42" stop-color="#000" stop-opacity="0.45"/><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="0.86" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></radialGradient>
  <mask id="m${i}"><circle cx="50" cy="50" r="45" fill="#fff"/><circle cx="50" cy="50" r="21" fill="#000"/></mask>
</defs>
<g mask="url(#m${i})">
  <circle cx="50" cy="50" r="33" fill="none" stroke="${color}" stroke-width="24"/>
  <circle cx="50" cy="50" r="33" fill="none" stroke="#f6f1e6" stroke-width="24" stroke-dasharray="${band.toFixed(2)} ${gap.toFixed(2)}" stroke-dashoffset="${(band / 2).toFixed(2)}" transform="rotate(-45 50 50)"/>
  <rect width="100" height="100" fill="url(#t${i})"/>
  <rect width="100" height="100" fill="url(#s${i})"/>
</g>
${[0, 90, 180, 270].map((a) => `<path d="M50 5 Q 72 9 82 24" transform="rotate(${a + 22} 50 50)" fill="none" stroke="#5c4a2e" stroke-width="3.6" stroke-linecap="round" opacity="0.5"/><path d="M50 5 Q 72 9 82 24" transform="rotate(${a + 22} 50 50)" fill="none" stroke="#efe0bd" stroke-width="2.8" stroke-linecap="round" stroke-dasharray="2.4 1.3"/>`).join('')}
${[0, 90, 180, 270].map((a) => `<rect x="47.5" y="2.5" width="5" height="10" rx="1.8" fill="#e6d3a8" stroke="#8a7650" stroke-width="0.6" transform="rotate(${a + 22} 50 50)"/>`).join('')}
</svg>`);
}

/// Standing at the end of a long pier at sunset: the pier runs out toward the sun, its lamps lit, gulls
/// overhead. Drawn in perspective (one vanishing point on the horizon), with procedural clouds, waves,
/// glitter and haze. Static: drawn once into an image; only the gulls and the glints move.
function pierScene(W, H) {
  const hz = Math.round(H * 0.47), vx = W * 0.5;
  const sunR = Math.min(W, H) * 0.12, sunX = W * 0.58, sunY = hz + sunR * 0.3;
  const y0 = H * 0.87, y1 = hz + H * 0.03;                       // the pier: near end, far end
  const hw0 = W * 0.47;
  const hw = (y) => hw0 * (y - hz) / (y0 - hz);                  // half-width at a height (perspective)
  const R = rng(17);
  // planks across the pier, evenly spaced in depth
  let planks = '';
  const zMax = (y0 - hz) / (y1 - hz);
  for (let z = 1, k = 0; z < zMax; z *= 1.045, k++) {
    const ya = hz + (y0 - hz) / z, yb = hz + (y0 - hz) / (z * 1.045);
    const shade = k % 3 === 0 ? 0.10 : k % 3 === 1 ? 0.0 : 0.05;
    planks += `<path d="M ${vx - hw(ya)} ${ya} L ${vx + hw(ya)} ${ya} L ${vx + hw(yb)} ${yb} L ${vx - hw(yb)} ${yb} Z" fill="#000" opacity="${shade}"/>`;
    if (ya - yb > 1.2) planks += `<path d="M ${vx - hw(yb)} ${yb} L ${vx + hw(yb)} ${yb}" stroke="#1e0f10" stroke-width="${Math.max(0.4, (ya - yb) * 0.12).toFixed(2)}" opacity="0.7"/>`;
  }
  // posts, rails, lamps along both edges
  let rails = '', lamps = '', piles = '', reflections = '';
  const posts = [];
  for (let z = 1.08; z < zMax * 0.98; z *= 1.32) posts.push(hz + (y0 - hz) / z);
  const top = (y) => y - (y - hz) * 0.34;                         // a railing's top at a deck height
  for (const side of [-1, 1]) {
    const pts = posts.map((y) => [vx + side * hw(y), y]);
    rails += `<path d="M ${pts.map(([x, y]) => `${x.toFixed(1)} ${top(y).toFixed(1)}`).join(' L ')}" fill="none" stroke="#2a1416" stroke-width="2.2" stroke-linejoin="round"/>`;
    rails += `<path d="M ${pts.map(([x, y]) => `${x.toFixed(1)} ${(top(y) - 0.8).toFixed(1)}`).join(' L ')}" fill="none" stroke="#ffb27a" stroke-width="0.7" opacity="0.55"/>`;
    rails += `<path d="M ${pts.map(([x, y]) => `${x.toFixed(1)} ${((y + top(y)) / 2).toFixed(1)}`).join(' L ')}" fill="none" stroke="#2a1416" stroke-width="1.3"/>`;
    pts.forEach(([x, y], i) => {
      const s = (y - hz) / (y0 - hz);
      const w = Math.max(1.2, 9 * s);
      rails += `<rect x="${(x - w / 2).toFixed(1)}" y="${top(y).toFixed(1)}" width="${w.toFixed(1)}" height="${(y - top(y)).toFixed(1)}" fill="#24110f"/>`;
      rails += `<rect x="${(x - w / 2 + (side < 0 ? w * 0.6 : 0)).toFixed(1)}" y="${top(y).toFixed(1)}" width="${(w * 0.4).toFixed(1)}" height="${(y - top(y)).toFixed(1)}" fill="#ff9a62" opacity="0.28"/>`;
      // the piles under the deck, down into the water, and their wobbling reflections
      const dh = (y - hz) * 0.16;
      piles += `<rect x="${(x - w * 0.45).toFixed(1)}" y="${y.toFixed(1)}" width="${(w * 0.9).toFixed(1)}" height="${dh.toFixed(1)}" fill="#1a0c10"/>`;
      reflections += `<path d="M ${x.toFixed(1)} ${(y + dh).toFixed(1)} q ${(w * 0.4).toFixed(1)} ${(dh * 0.2).toFixed(1)} 0 ${(dh * 0.4).toFixed(1)} t 0 ${(dh * 0.4).toFixed(1)} t 0 ${(dh * 0.4).toFixed(1)}" stroke="#1a0c10" stroke-width="${(w * 0.8).toFixed(1)}" fill="none" opacity="0.45"/>`;
      if (i % 2 === 1) {
        const lh = (y - top(y)) * 1.5, lx = x, ly = top(y) - lh;
        lamps += `<rect x="${(lx - w * 0.18).toFixed(1)}" y="${ly.toFixed(1)}" width="${(w * 0.36).toFixed(1)}" height="${lh.toFixed(1)}" fill="#24110f"/>`;
        lamps += `<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="${(w * 2.6).toFixed(1)}" fill="url(#pLampGlow)"/>`;
        lamps += `<circle cx="${lx.toFixed(1)}" cy="${ly.toFixed(1)}" r="${(w * 0.42).toFixed(1)}" fill="#fff4d0"/>`;
        reflections += `<ellipse cx="${lx.toFixed(1)}" cy="${(y + (y - ly) * 1.1).toFixed(1)}" rx="${(w * 0.6).toFixed(1)}" ry="${(w * 2.4).toFixed(1)}" fill="#ffd59a" opacity="0.35"/>`;
      }
    });
  }
  const deckSide = (side) => {
    const a = [vx + side * hw(y0), y0], b = [vx + side * hw(y1), y1];
    const ta = (y0 - hz) * 0.05, tb = (y1 - hz) * 0.05;
    return `<path d="M ${a[0]} ${a[1]} L ${b[0]} ${b[1]} L ${b[0]} ${b[1] + tb} L ${a[0]} ${a[1] + ta} Z" fill="#1d0d0f"/>`;
  };
  const boatX = W * 0.17, boatY = hz + (y0 - hz) * 0.42, bs = W * 0.07;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="pSky" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#171230"/><stop offset="0.38" stop-color="#43275c"/><stop offset="0.68" stop-color="#b44f78"/>
      <stop offset="0.86" stop-color="#ee8259"/><stop offset="1" stop-color="#ffcb7c"/>
    </linearGradient>
    <linearGradient id="pSea" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#f0956a"/><stop offset="0.12" stop-color="#c5627a"/><stop offset="0.45" stop-color="#6d3366"/><stop offset="1" stop-color="#160d28"/>
    </linearGradient>
    <linearGradient id="pDeck" x1="0" y1="${y0}" x2="0" y2="${y1}" gradientUnits="userSpaceOnUse">
      <stop offset="0" stop-color="#6e4029"/><stop offset="0.55" stop-color="#9a5a45"/><stop offset="1" stop-color="#d88a72"/>
    </linearGradient>
    <radialGradient id="pSun"><stop offset="0" stop-color="#fffbe6"/><stop offset="0.55" stop-color="#ffe08f"/><stop offset="1" stop-color="#ffab55"/></radialGradient>
    <radialGradient id="pGlow"><stop offset="0" stop-color="#ffd58a" stop-opacity="0.9"/><stop offset="0.25" stop-color="#ff9d62" stop-opacity="0.45"/><stop offset="1" stop-color="#ff6f6f" stop-opacity="0"/></radialGradient>
    <radialGradient id="pLampGlow"><stop offset="0" stop-color="#ffe3a8" stop-opacity="0.9"/><stop offset="1" stop-color="#ffb070" stop-opacity="0"/></radialGradient>
    <radialGradient id="pSheen" cx="${sunX / W}" cy="${hz / H}" r="0.6" gradientTransform="translate(${sunX / W} ${hz / H}) scale(0.6 1.6) translate(${-sunX / W} ${-hz / H})"><stop offset="0" stop-color="#ffd59a" stop-opacity="0.7"/><stop offset="1" stop-color="#ffd59a" stop-opacity="0"/></radialGradient>
    <linearGradient id="pHaze" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffb08a" stop-opacity="0"/><stop offset="0.5" stop-color="#ffc39a" stop-opacity="0.55"/><stop offset="1" stop-color="#ffb08a" stop-opacity="0"/></linearGradient>
    <linearGradient id="pColumn" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff" stop-opacity="0"/><stop offset="0.5" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <linearGradient id="pFadeDown" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0.25"/></linearGradient>
    <linearGradient id="pCloudMask" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.2"/><stop offset="0.45" stop-color="#fff" stop-opacity="1"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <mask id="pCloudM"><rect width="${W}" height="${hz}" fill="url(#pCloudMask)"/></mask>
    <mask id="pGlitM"><rect x="${sunX - sunR * 2}" y="${hz}" width="${sunR * 4}" height="${H - hz}" fill="url(#pColumn)"/></mask>
    <mask id="pSeaM"><rect y="${hz}" width="${W}" height="${H - hz}" fill="url(#pFadeDown)"/></mask>
    <clipPath id="pAbove"><rect width="${W}" height="${hz}"/></clipPath>
    <filter id="pCloudsLit" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="${(1.4 / W).toFixed(5)} ${(5.5 / H).toFixed(5)}" numOctaves="5" seed="4"/>
      <feColorMatrix values="0 0 0 0 1  0 0 0 0 0.66  0 0 0 0 0.58  2.6 0 0 0 -1.25"/><feGaussianBlur stdDeviation="0.6"/></filter>
    <filter id="pCloudsDark" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="${(1.4 / W).toFixed(5)} ${(5.5 / H).toFixed(5)}" numOctaves="5" seed="4"/>
      <feColorMatrix values="0 0 0 0 0.24  0 0 0 0 0.13  0 0 0 0 0.3  2.8 0 0 0 -1.2"/><feOffset dy="5"/></filter>
    <filter id="pWavesFar" x="0" y="0" width="1" height="1"><feTurbulence type="turbulence" baseFrequency="0.03 0.45" numOctaves="2" seed="8"/>
      <feColorMatrix values="0 0 0 0 1  0 0 0 0 0.8  0 0 0 0 0.65  2.2 0 0 0 -1.0"/></filter>
    <filter id="pWavesNear" x="0" y="0" width="1" height="1"><feTurbulence type="turbulence" baseFrequency="0.009 0.075" numOctaves="3" seed="9"/>
      <feColorMatrix values="0 0 0 0 1  0 0 0 0 0.78  0 0 0 0 0.62  2.0 0 0 0 -0.95"/></filter>
    <filter id="pWavesDark" x="0" y="0" width="1" height="1"><feTurbulence type="turbulence" baseFrequency="0.012 0.11" numOctaves="2" seed="12"/>
      <feColorMatrix values="0 0 0 0 0.08  0 0 0 0 0.03  0 0 0 0 0.12  1.8 0 0 0 -0.7"/></filter>
    <filter id="pGlitter" x="0" y="0" width="1" height="1"><feTurbulence type="turbulence" baseFrequency="0.05 0.6" numOctaves="2" seed="3"/>
      <feColorMatrix values="0 0 0 0 1  0 0 0 0 0.95  0 0 0 0 0.78  4.0 0 0 0 -2.0"/></filter>
    <filter id="pGrain"><feTurbulence type="fractalNoise" baseFrequency="0.004 0.35" numOctaves="2" seed="5"/>
      <feColorMatrix values="0 0 0 0 0.12  0 0 0 0 0.05  0 0 0 0 0.04  0 0 0 0.55 -0.1"/><feComposite in2="SourceGraphic" operator="in"/></filter>
    <radialGradient id="pVignette" cx="0.5" cy="0.45" r="0.75"><stop offset="0.6" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient>
  </defs>
  <rect width="${W}" height="${hz}" fill="url(#pSky)"/>
  <circle cx="${sunX}" cy="${sunY}" r="${sunR * 6}" fill="url(#pGlow)" clip-path="url(#pAbove)"/>
  <g mask="url(#pCloudM)">
    <rect y="${H * 0.04}" width="${W}" height="${hz - H * 0.04}" filter="url(#pCloudsDark)"/>
    <rect y="${H * 0.04}" width="${W}" height="${hz - H * 0.04}" filter="url(#pCloudsLit)"/>
  </g>
  <circle cx="${sunX}" cy="${sunY}" r="${sunR}" fill="url(#pSun)" clip-path="url(#pAbove)"/>
  <path d="M 0 ${hz} L 0 ${hz - H * 0.03} C ${W * 0.06} ${hz - H * 0.05}, ${W * 0.14} ${hz - H * 0.04}, ${W * 0.22} ${hz - H * 0.018} C ${W * 0.27} ${hz - H * 0.008}, ${W * 0.31} ${hz - H * 0.004}, ${W * 0.36} ${hz} Z" fill="#6a3560" opacity="0.9"/>
  <path d="M ${W * 0.8} ${hz} C ${W * 0.85} ${hz - H * 0.012}, ${W * 0.93} ${hz - H * 0.016}, ${W} ${hz - H * 0.01} L ${W} ${hz} Z" fill="#7a3f62" opacity="0.8"/>
  <rect y="${hz}" width="${W}" height="${H - hz}" fill="url(#pSea)"/>
  <g mask="url(#pSeaM)">
    <rect y="${hz}" width="${W}" height="${(H - hz) * 0.25}" filter="url(#pWavesFar)" opacity="0.55"/>
    <rect y="${hz + (H - hz) * 0.18}" width="${W}" height="${(H - hz) * 0.82}" filter="url(#pWavesDark)" opacity="0.6"/>
    <rect y="${hz + (H - hz) * 0.15}" width="${W}" height="${(H - hz) * 0.85}" filter="url(#pWavesNear)" opacity="0.45"/>
  </g>
  <rect x="${sunX - sunR * 2}" y="${hz}" width="${sunR * 4}" height="${H - hz}" filter="url(#pGlitter)" mask="url(#pGlitM)"/>
  <rect y="${hz - H * 0.035}" width="${W}" height="${H * 0.07}" fill="url(#pHaze)"/>
  <g transform="translate(${boatX} ${boatY})">
    <path d="M ${-bs} 0 Q 0 ${bs * 0.35} ${bs} 0 L ${bs * 0.85} ${-bs * 0.18} L ${-bs * 0.9} ${-bs * 0.18} Z" fill="#1d0e14"/>
    <path d="M ${-bs * 0.1} ${-bs * 0.18} L ${-bs * 0.1} ${-bs * 1.9}" stroke="#1d0e14" stroke-width="1.6"/>
    <path d="M ${-bs * 0.1} ${-bs * 1.8} L ${bs * 0.7} ${-bs * 0.3} L ${-bs * 0.1} ${-bs * 0.3} Z" fill="#2a1520" opacity="0.85"/>
    <path d="M ${-bs} ${bs * 0.25} Q 0 ${bs * 0.5} ${bs} ${bs * 0.25}" stroke="#1d0e14" stroke-width="${bs * 0.25}" opacity="0.3" fill="none"/>
  </g>
  ${reflections}
  ${piles}
  ${deckSide(-1)}${deckSide(1)}
  <path d="M ${vx - hw(y0)} ${y0} L ${vx + hw(y0)} ${y0} L ${vx + hw(y1)} ${y1} L ${vx - hw(y1)} ${y1} Z" fill="url(#pDeck)"/>
  <path d="M ${vx - hw(y0)} ${y0} L ${vx + hw(y0)} ${y0} L ${vx + hw(y1)} ${y1} L ${vx - hw(y1)} ${y1} Z" fill="#000" filter="url(#pGrain)"/>
  ${planks}
  <path d="M ${vx - hw(y0)} ${y0} L ${vx + hw(y0)} ${y0} L ${vx + hw(y1)} ${y1} L ${vx - hw(y1)} ${y1} Z" fill="url(#pSheen)" style="mix-blend-mode:screen"/>
  <path d="M ${vx - hw(y1)} ${y1} L ${vx + hw(y1)} ${y1}" stroke="#2a1416" stroke-width="1.5"/>
  ${rails}
  ${lamps}
  <rect width="${W}" height="${H}" fill="url(#pVignette)"/>
</svg>`;
}

/// What moves over the pier scene: gulls, and glints on the water under the sun.
function pierLive(W, H) {
  const hz = Math.round(H * 0.47), sunR = Math.min(W, H) * 0.12, sunX = W * 0.58;
  const R = rng(7);
  let glints = '';
  for (let i = 0; i < 18; i++) {
    const t = Math.pow(R(), 1.4), y = hz + 4 + t * (H - hz) * 0.75;
    const spread = sunR * (0.4 + t * 1.6), len = 4 + t * 26 * R();
    glints += `<rect class="glitter" style="animation-delay:-${(R() * 3).toFixed(2)}s; animation-duration:${(0.9 + R() * 1.4).toFixed(2)}s" x="${(sunX + (R() - 0.5) * spread * 1.4 - len / 2).toFixed(0)}" y="${y.toFixed(0)}" width="${len.toFixed(0)}" height="${(1 + t * 2).toFixed(1)}" rx="1" fill="#fff8dc"/>`;
  }
  let gulls = '';
  for (let i = 0; i < 7; i++) {
    const depth = R();                                  // 0 far … 1 near
    const top = H * (0.06 + R() * 0.32), scale = 0.45 + depth * 1.1, dur = 34 - depth * 14 + R() * 8, delay = -R() * dur;
    const flap = 0.35 + R() * 0.35, dir = R() < 0.5 ? 'gull-ltr' : 'gull-rtl';
    gulls += `<div class="gull ${dir}" style="top:${top.toFixed(0)}px; animation-duration:${dur.toFixed(1)}s; animation-delay:${delay.toFixed(1)}s; --s:${scale.toFixed(2)}; opacity:${(0.55 + depth * 0.45).toFixed(2)}">
      <svg viewBox="0 0 40 16" style="animation-duration:${flap.toFixed(2)}s"><path d="M2 12 Q 8 3 14 6 Q 18 8 20 10 Q 22 8 26 6 Q 32 3 38 12" fill="none" stroke="#24111f" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></div>`;
  }
  return `<svg class="scene live" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">${glints}</svg>${gulls}`;
}

/// The near end of the pier: the Dock. Boards running across, a front beam, piles going down into the
/// sea, a rope, and a cleat. Wood grain from noise; warm light from the sunset behind.
function pierSkin(w, h) {
  const top = h * 0.6, front = h * 0.9, beam = h * 1.1, bottom = h * 2.4;
  const posts = Math.max(3, Math.round(w / 85));
  const px = (i) => (i / posts) * (w - 22) + 11;
  let piles = '';
  for (let i = 0; i <= posts; i++) {
    const x = px(i);
    piles += `<rect x="${x - 9}" y="${front}" width="18" height="${bottom - front}" fill="url(#dkPile)"/>`;
    piles += `<rect x="${x - 9}" y="${beam + h * 0.35}" width="18" height="${bottom - beam - h * 0.35}" fill="#1a1024" opacity="0.55"/>`;
    piles += `<ellipse cx="${x}" cy="${beam + h * 0.36}" rx="15" ry="2.4" fill="none" stroke="#ffcf9a" stroke-width="1" opacity="0.45"/>`;
  }
  let rope = `M 11 ${front + 7}`;
  for (let i = 1; i <= posts; i++) rope += ` Q ${(px(i - 1) + px(i)) / 2} ${beam + h * 0.22} ${px(i)} ${front + 7}`;
  const boards = 3, bh = (front - top) / boards;
  let deck = '';
  for (let b = 0; b < boards; b++) {
    const y = top + b * bh;
    const inset = (1 - b / boards) * w * 0.012;              // a touch of perspective: the far board is shorter
    deck += `<path d="M ${inset} ${y} L ${w - inset} ${y} L ${w - inset * 0.6} ${y + bh - 1} L ${inset * 0.6} ${y + bh - 1} Z" fill="${['#a8704a', '#9a6441', '#8c5a3a'][b]}"/>`;
    deck += `<path d="M ${inset} ${y} L ${w - inset} ${y}" stroke="#ffcf9a" stroke-width="0.9" opacity="${0.55 - b * 0.12}"/>`;
    deck += `<path d="M ${inset * 0.6} ${y + bh - 1} L ${w - inset * 0.6} ${y + bh - 1}" stroke="#2a160c" stroke-width="1.4" opacity="0.8"/>`;
    for (let k = 1; k < 4; k++) {
      const x = ((k + b * 0.41) / 4) * w;
      deck += `<rect x="${x.toFixed(0)}" y="${y}" width="1.2" height="${bh - 1}" fill="#2a160c" opacity="0.6"/>`;
      deck += `<circle cx="${(x + 5).toFixed(0)}" cy="${(y + bh / 2).toFixed(1)}" r="0.9" fill="#3a2a22"/><circle cx="${(x - 4).toFixed(0)}" cy="${(y + bh / 2).toFixed(1)}" r="0.9" fill="#3a2a22"/>`;
    }
  }
  return `<svg class="pier" viewBox="0 ${-h * 0.2} ${w} ${h * 2.6}" width="${w}" height="${h * 2.6}" style="top:${-h * 0.2}px" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="dkPile" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1c0f0a"/><stop offset="0.35" stop-color="#6b4026"/><stop offset="0.55" stop-color="#8a5634"/><stop offset="1" stop-color="#1a0d08"/></linearGradient>
    <linearGradient id="dkBeam" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5e3820"/><stop offset="1" stop-color="#341d10"/></linearGradient>
    <linearGradient id="dkShade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity="0.35"/><stop offset="0.2" stop-color="#000" stop-opacity="0"/><stop offset="0.8" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.35"/></linearGradient>
    <filter id="dkGrain" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.006 0.6" numOctaves="3" seed="2"/>
      <feColorMatrix values="0 0 0 0 0.16  0 0 0 0 0.08  0 0 0 0 0.04  0 0 0 0.9 -0.15"/></filter>
    <clipPath id="dkDeck"><rect x="0" y="${top}" width="${w}" height="${beam - top}"/></clipPath>
  </defs>
  ${piles}
  <path d="${rope}" fill="none" stroke="#3a2a1a" stroke-width="4" stroke-linecap="round" opacity="0.5" transform="translate(0 1.5)"/>
  <path d="${rope}" fill="none" stroke="#e9d6ab" stroke-width="3" stroke-linecap="round" stroke-dasharray="3 1.6"/>
  ${deck}
  <rect x="0" y="${front}" width="${w}" height="${beam - front}" fill="url(#dkBeam)"/>
  <rect x="0" y="${front}" width="${w}" height="1.2" fill="#ffcf9a" opacity="0.45"/>
  <g clip-path="url(#dkDeck)"><rect x="0" y="${top}" width="${w}" height="${beam - top}" filter="url(#dkGrain)"/></g>
  <rect x="0" y="${top}" width="${w}" height="${beam - top}" fill="url(#dkShade)"/>
  ${Array.from({ length: posts + 1 }, (_, i) => `<circle cx="${px(i)}" cy="${(front + beam) / 2}" r="2.2" fill="#cdb896"/><circle cx="${px(i) - 0.6}" cy="${(front + beam) / 2 - 0.6}" r="0.8" fill="#fff6e0"/>`).join('')}
  <g transform="translate(${w / 2} ${front - 2})"><rect x="-16" y="-3" width="32" height="5" rx="2.5" fill="#2b2a2e"/><rect x="-5" y="-1" width="10" height="5" fill="#2b2a2e"/><rect x="-15" y="-3" width="30" height="1.3" rx="0.6" fill="#8b8a92"/></g>
</svg>`;
}

const pier = {
  id: 'pier',
  band: '#160d28',
  name: 'Sunset Pier',
  base: '#160d28',
  palette: [[1.0, 0.55, 0.30], [1.0, 0.36, 0.46], [0.98, 0.78, 0.38], [0.72, 0.38, 0.78], [1.0, 0.86, 0.62]],
  liquidOpacity: 0.22,
  is3D: 'pier',
  liquidTint: [0.01, 0.005, 0.003],
  round: true,
  spin: 0.12,
  icons: RING_COLORS.map(lifeRing),
  art: (W, H) => ({ scene: pierScene(W, H), live: pierLive(W, H) }),
  skin: pierSkin,
};

// ---------------------------------------------------------------- Night Skatepark

const WHEEL_COLORS = ['#ff3d7f', '#00e5ff', '#c6ff00', '#ffea00', '#ff7a00', '#b388ff', '#f5f5f5', '#ff5252', '#1de9b6', '#ff80ab', '#40c4ff', '#ffd740'];

function wheel(color, i) {
  return svgUrl(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs>
  <radialGradient id="w${i}" cx="0.4" cy="0.34" r="0.75"><stop offset="0" stop-color="#fff" stop-opacity="0.45"/><stop offset="0.4" stop-color="#fff" stop-opacity="0.05"/><stop offset="0.8" stop-color="#000" stop-opacity="0.15"/><stop offset="1" stop-color="#000" stop-opacity="0.45"/></radialGradient>
  <radialGradient id="h${i}" cx="0.4" cy="0.35" r="0.8"><stop offset="0" stop-color="#ffffff"/><stop offset="0.6" stop-color="#b9bec6"/><stop offset="1" stop-color="#6c727c"/></radialGradient>
</defs>
<circle cx="50" cy="50" r="45" fill="${color}"/>
<circle cx="50" cy="50" r="45" fill="url(#w${i})"/>
<circle cx="50" cy="50" r="44" fill="none" stroke="rgba(0,0,0,0.25)" stroke-width="1.5"/>
<circle cx="50" cy="50" r="36" fill="none" stroke="rgba(255,255,255,0.25)" stroke-width="1"/>
<path d="M 22 36 A 31 31 0 0 1 48 19" fill="none" stroke="rgba(255,255,255,0.9)" stroke-width="4.5" stroke-linecap="round"/>
<path d="M 30 72 A 31 31 0 0 0 44 79" fill="none" stroke="rgba(0,0,0,0.4)" stroke-width="3" stroke-linecap="round"/>
<circle cx="50" cy="50" r="21" fill="url(#h${i})"/>
<circle cx="50" cy="50" r="21" fill="none" stroke="rgba(0,0,0,0.35)" stroke-width="1"/>
<circle cx="50" cy="50" r="13" fill="#24262c"/>
<circle cx="50" cy="50" r="13" fill="none" stroke="#7a808a" stroke-width="2" stroke-dasharray="3 2.6"/>
<circle cx="50" cy="50" r="5.5" fill="#d4d8de"/>
<circle cx="48" cy="48" r="1.8" fill="#fff"/>
</svg>`);
}

/// A skatepark at night, seen from the deck: a concrete plaza running back to a graffiti wall, a quarter
/// pipe and a grind rail, floodlights pouring cones of light, and the city glowing behind the fence.
function skateScene(W, H) {
  const hz = Math.round(H * 0.44), vx = W * 0.52;
  const wallTop = hz - H * 0.17;
  const R = rng(21);
  let stars = '';
  for (let i = 0; i < 46; i++) stars += `<circle cx="${(R() * W).toFixed(0)}" cy="${(R() * (wallTop - H * 0.1)).toFixed(0)}" r="${(0.4 + R() * 1.1).toFixed(1)}" fill="#fff" opacity="${(0.25 + R() * 0.6).toFixed(2)}"/>`;
  // expansion joints of the plaza, converging on the vanishing point
  let joints = '';
  for (let k = -9; k <= 9; k++) {
    const xb = vx + k * W * 0.32;
    joints += `<path d="M ${vx + k * W * 0.012} ${hz} L ${xb} ${H}" stroke="#0d0b16" stroke-width="1.4" opacity="0.55"/>`;
  }
  for (let z = 1.15; z < 30; z *= 1.55) {
    const y = hz + (H - hz) / z;
    joints += `<path d="M 0 ${y.toFixed(1)} L ${W} ${y.toFixed(1)}" stroke="#0d0b16" stroke-width="${Math.max(0.5, 2.2 / z).toFixed(2)}" opacity="0.55"/>`;
  }
  // the graffiti on the far wall
  const tagW = W * 0.72, fs = Math.min(tagW / 4.9, (hz - wallTop) * 0.5);
  const cx = W * 0.47, cy = wallTop + (hz - wallTop) * 0.62;
  let drips = '';
  for (let i = 0; i < 10; i++) drips += `<rect x="${(cx - tagW * 0.42 + R() * tagW * 0.84).toFixed(0)}" y="${(cy - fs * 0.05).toFixed(0)}" width="${(1.5 + R() * 2).toFixed(1)}" height="${(4 + R() * fs * 0.45).toFixed(0)}" rx="1.2" fill="url(#sTag)"/>`;
  let splats = '';
  const neon = ['#00e5ff', '#c6ff00', '#ff3d7f', '#ffea00', '#b388ff'];
  for (let i = 0; i < 14; i++) splats += `<circle cx="${(R() * W).toFixed(0)}" cy="${(wallTop + 6 + R() * (hz - wallTop - 12)).toFixed(0)}" r="${(1 + R() * 5).toFixed(1)}" fill="${neon[i % 5]}" opacity="${(0.25 + R() * 0.35).toFixed(2)}"/>`;
  // a quarter pipe on the left, a grind rail on the right
  const qpTop = hz + H * 0.035, qpX = W * 0.34, qpBase = hz + H * 0.13;
  const railY = (x) => hz + (H - hz) * 0.18 + (x - W * 0.62) * 0.25;
  const lamp = (x, y, s) => `
    <rect x="${x - 1.6 * s}" y="${y}" width="${3.2 * s}" height="${hz - y}" fill="#0b0a12"/>
    <rect x="${x - 9 * s}" y="${y - 3 * s}" width="${18 * s}" height="${6 * s}" rx="${1.5 * s}" fill="#1a1824"/>
    <circle cx="${x}" cy="${y}" r="${W * 0.16 * s}" fill="url(#sLamp)"/>
    <ellipse cx="${x}" cy="${y + 1}" rx="${8 * s}" ry="${2.2 * s}" fill="#fffbe8"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
  <defs>
    <linearGradient id="sSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#06051a"/><stop offset="0.7" stop-color="#1c1240"/><stop offset="1" stop-color="#4a2350"/></linearGradient>
    <linearGradient id="sCity" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff7a45" stop-opacity="0"/><stop offset="1" stop-color="#ff8a55" stop-opacity="0.45"/></linearGradient>
    <linearGradient id="sWall" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4a4562"/><stop offset="1" stop-color="#2c2840"/></linearGradient>
    <linearGradient id="sFloor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a3650"/><stop offset="0.5" stop-color="#55506c"/><stop offset="1" stop-color="#2a2638"/></linearGradient>
    <linearGradient id="sQP" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#8f8aa8"/><stop offset="0.45" stop-color="#5d5878"/><stop offset="1" stop-color="#47425f"/></linearGradient>
    <linearGradient id="sTag" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#ff3d7f"/><stop offset="0.5" stop-color="#ff7a00"/><stop offset="1" stop-color="#ffea00"/></linearGradient>
    <linearGradient id="sCone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff4d8" stop-opacity="0.30"/><stop offset="1" stop-color="#fff4d8" stop-opacity="0.02"/></linearGradient>
    <radialGradient id="sLamp"><stop offset="0" stop-color="#fffbe8"/><stop offset="0.12" stop-color="#fff1c0" stop-opacity="0.85"/><stop offset="1" stop-color="#ffe08a" stop-opacity="0"/></radialGradient>
    <radialGradient id="sPool"><stop offset="0" stop-color="#fff2d0" stop-opacity="0.35"/><stop offset="1" stop-color="#fff2d0" stop-opacity="0"/></radialGradient>
    <radialGradient id="sVignette" cx="0.5" cy="0.5" r="0.75"><stop offset="0.55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity="0.55"/></radialGradient>
    <pattern id="sFence" width="14" height="14" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="14" height="14" fill="none" stroke="#c8c3e0" stroke-opacity="0.18" stroke-width="1"/></pattern>
    <filter id="sConcrete" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" seed="3"/>
      <feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.7 0.45"/></filter>
    <filter id="sStains" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="0.012 0.03" numOctaves="3" seed="7"/>
      <feColorMatrix values="0 0 0 0 0.05  0 0 0 0 0.04  0 0 0 0 0.08  1.6 0 0 0 -0.75"/></filter>
  </defs>
  <rect width="${W}" height="${hz}" fill="url(#sSky)"/>
  ${stars}
  <rect y="${wallTop - H * 0.1}" width="${W}" height="${H * 0.1}" fill="url(#sCity)"/>
  ${Array.from({ length: 18 }, (_, i) => { const x = i * W / 17 + (R() - 0.5) * 12, bw = W * (0.04 + R() * 0.06), bh = H * (0.02 + R() * 0.07); return `<rect x="${x.toFixed(0)}" y="${(wallTop - bh).toFixed(0)}" width="${bw.toFixed(0)}" height="${bh.toFixed(0)}" fill="#120d24" opacity="0.9"/>`; }).join('')}
  <rect y="${wallTop - H * 0.12}" width="${W}" height="${H * 0.12}" fill="url(#sFence)"/>
  <rect y="${wallTop - H * 0.12}" width="${W}" height="1.5" fill="#8a85a8" opacity="0.5"/>
  ${lamp(W * 0.12, H * 0.07, 1)}${lamp(W * 0.9, H * 0.09, 0.9)}
  <rect y="${wallTop}" width="${W}" height="${hz - wallTop}" fill="url(#sWall)"/>
  <rect y="${wallTop}" width="${W}" height="${hz - wallTop}" filter="url(#sConcrete)"/>
  ${[0.22, 0.5, 0.78].map((f) => `<rect x="${W * f}" y="${wallTop}" width="1.2" height="${hz - wallTop}" fill="#16131f" opacity="0.7"/>`).join('')}
  <rect y="${wallTop}" width="${W}" height="2" fill="#7a7596" opacity="0.6"/>
  ${splats}
  <g transform="rotate(-5 ${cx} ${cy})">
    ${drips}
    <text x="${cx}" y="${cy}" text-anchor="middle" font-family="'Arial Black','Helvetica Neue',Arial,sans-serif" font-weight="900" font-size="${fs.toFixed(0)}" letter-spacing="-1"
      fill="url(#sTag)" stroke="#16081f" stroke-width="${(fs * 0.12).toFixed(1)}" stroke-linejoin="round" paint-order="stroke">DOCKTAVE</text>
    <text x="${cx - fs * 0.04}" y="${cy - fs * 0.05}" text-anchor="middle" font-family="'Arial Black','Helvetica Neue',Arial,sans-serif" font-weight="900" font-size="${fs.toFixed(0)}" letter-spacing="-1"
      fill="none" stroke="#fff" stroke-opacity="0.5" stroke-width="1.1">DOCKTAVE</text>
  </g>
  <text x="${W * 0.9}" y="${hz - 6}" text-anchor="end" font-family="'Marker Felt','Bradley Hand',cursive" font-style="italic" font-weight="700" font-size="${(fs * 0.34).toFixed(0)}" fill="#00e5ff" opacity="0.85" transform="rotate(-6 ${W * 0.9} ${hz - 6})">by Tomash</text>
  <rect y="${hz}" width="${W}" height="${H - hz}" fill="url(#sFloor)"/>
  <rect y="${hz}" width="${W}" height="${H - hz}" filter="url(#sStains)" opacity="0.8"/>
  <rect y="${hz}" width="${W}" height="${H - hz}" filter="url(#sConcrete)" opacity="0.8"/>
  ${joints}
  <ellipse cx="${W * 0.2}" cy="${hz + (H - hz) * 0.35}" rx="${W * 0.45}" ry="${(H - hz) * 0.22}" fill="url(#sPool)" style="mix-blend-mode:screen"/>
  <ellipse cx="${W * 0.86}" cy="${hz + (H - hz) * 0.3}" rx="${W * 0.4}" ry="${(H - hz) * 0.18}" fill="url(#sPool)" style="mix-blend-mode:screen"/>
  <!-- a quarter pipe: a deck on top, then a concave face sweeping down into the plaza -->
  <path d="M 0 ${qpTop - H * 0.035} L ${qpX * 0.3} ${qpTop - H * 0.03} L ${qpX * 0.3} ${qpTop} L 0 ${qpTop} Z" fill="#3a3652"/>
  <path d="M 0 ${qpTop} L ${qpX * 0.3} ${qpTop} Q ${qpX * 0.36} ${qpBase} ${qpX} ${qpBase} L 0 ${qpBase} Z" fill="url(#sQP)"/>
  <path d="M 0 ${qpTop} L ${qpX * 0.3} ${qpTop} Q ${qpX * 0.36} ${qpBase} ${qpX} ${qpBase} L 0 ${qpBase} Z" filter="url(#sConcrete)" opacity="0.7"/>
  <path d="M ${qpX * 0.3} ${qpTop} Q ${qpX * 0.36} ${qpBase} ${qpX} ${qpBase}" fill="none" stroke="#c8c6da" stroke-width="1" opacity="0.45"/>
  <path d="M 0 ${qpTop} L ${qpX * 0.3} ${qpTop}" stroke="#dfe2ea" stroke-width="3.2" stroke-linecap="round"/>
  <path d="M 0 ${qpTop - 1.3} L ${qpX * 0.3} ${qpTop - 1.3}" stroke="#fff" stroke-width="0.8" opacity="0.85"/>
  <path d="M 0 ${qpBase} L ${qpX} ${qpBase}" stroke="#16131f" stroke-width="1.2" opacity="0.6"/>
  <ellipse cx="${qpX * 0.55}" cy="${qpBase + 3}" rx="${qpX * 0.55}" ry="4" fill="#000" opacity="0.25"/>
  <g>
    <path d="M ${W * 0.62} ${railY(W * 0.62)} L ${W * 1.05} ${railY(W * 1.05)}" stroke="#0c0a12" stroke-width="6" opacity="0.35" transform="translate(4 10)"/>
    ${[0.66, 0.84, 1.0].map((f) => `<rect x="${W * f - 2}" y="${railY(W * f)}" width="4" height="${(H - hz) * 0.05 + (W * f - W * 0.62) * 0.08}" fill="#3a3d48"/>`).join('')}
    <path d="M ${W * 0.62} ${railY(W * 0.62)} L ${W * 1.05} ${railY(W * 1.05)}" stroke="#9aa1ad" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M ${W * 0.62} ${railY(W * 0.62) - 1.4} L ${W * 1.05} ${railY(W * 1.05) - 1.4}" stroke="#fff" stroke-width="1.1" opacity="0.85"/>
  </g>
  <g style="mix-blend-mode:screen">
    <path d="M ${W * 0.12 - 6} ${H * 0.07} L ${-W * 0.25} ${H} L ${W * 0.6} ${H} Z" fill="url(#sCone)"/>
    <path d="M ${W * 0.9 - 5} ${H * 0.09} L ${W * 0.45} ${H} L ${W * 1.3} ${H} Z" fill="url(#sCone)"/>
  </g>
  <rect width="${W}" height="${H}" fill="url(#sVignette)"/>
</svg>`;
}

/// The Dock: a skateboard. Black griptape on top, the maple plies at its edge, kicktails at both ends,
/// trucks and wheels underneath, and its shadow on the concrete.
function skateSkin(w, h) {
  const gripTop = h * 0.79, gripFront = h * 0.87, edge = h * 0.94, tail = w * 0.1, lift = h * 0.2;
  // the board's outline: flat middle, both ends curving up into kicktails
  const topLine = `M 0 ${gripTop - lift} Q ${tail * 0.35} ${gripTop - lift * 0.15} ${tail} ${gripTop} L ${w - tail} ${gripTop} Q ${w - tail * 0.35} ${gripTop - lift * 0.15} ${w} ${gripTop - lift}`;
  const frontLine = `L ${w} ${gripTop - lift + (gripFront - gripTop)} Q ${w - tail * 0.35} ${gripFront - lift * 0.15} ${w - tail} ${gripFront} L ${tail} ${gripFront} Q ${tail * 0.35} ${gripFront - lift * 0.15} 0 ${gripTop - lift + (gripFront - gripTop)} Z`;
  const edgeTop = (y) => `M 0 ${y - lift} Q ${tail * 0.35} ${y - lift * 0.15} ${tail} ${y} L ${w - tail} ${y} Q ${w - tail * 0.35} ${y - lift * 0.15} ${w} ${y - lift}`;
  const plies = ['#e0b77a', '#3fa7ff', '#e0b77a', '#ff3d7f', '#e0b77a', '#ffd23f', '#c99a5c'];
  const plyH = (edge - gripFront) / plies.length;
  let plyBands = '';
  plies.forEach((c, i) => {
    const y = gripFront + i * plyH;
    plyBands += `<path d="${edgeTop(y)} L ${w} ${y + plyH - lift} Q ${w - tail * 0.35} ${y + plyH - lift * 0.15} ${w - tail} ${y + plyH} L ${tail} ${y + plyH} Q ${tail * 0.35} ${y + plyH - lift * 0.15} 0 ${y + plyH - lift} Z" fill="${c}"/>`;
  });
  const truck = (x) => `
    <rect x="${x - w * 0.05}" y="${edge}" width="${w * 0.1}" height="${h * 0.05}" rx="2" fill="#2a2c33"/>
    <path d="M ${x - w * 0.075} ${edge + h * 0.05} L ${x + w * 0.075} ${edge + h * 0.05} L ${x + w * 0.05} ${edge + h * 0.15} L ${x - w * 0.05} ${edge + h * 0.15} Z" fill="url(#bTruck)"/>
    <rect x="${x - w * 0.085}" y="${edge + h * 0.11}" width="${w * 0.17}" height="${h * 0.04}" rx="${h * 0.02}" fill="#c9ced6"/>
    ${[-1, 1].map((sd) => `<circle cx="${x + sd * w * 0.075}" cy="${edge + h * 0.17}" r="${h * 0.15}" fill="url(#bWheel)"/>
      <circle cx="${x + sd * w * 0.075}" cy="${edge + h * 0.17}" r="${h * 0.15}" fill="none" stroke="#000" stroke-opacity="0.35" stroke-width="1"/>
      <circle cx="${x + sd * w * 0.075}" cy="${edge + h * 0.17}" r="${h * 0.055}" fill="#9aa0aa"/>`).join('')}`;
  return `<svg class="board" viewBox="0 ${-h * 0.2} ${w} ${h * 1.8}" width="${w}" height="${h * 1.8}" style="top:${-h * 0.2}px" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bTruck" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#eef1f5"/><stop offset="0.5" stop-color="#9aa1ad"/><stop offset="1" stop-color="#5b616c"/></linearGradient>
    <radialGradient id="bWheel" cx="0.4" cy="0.35" r="0.7"><stop offset="0" stop-color="#fffbe8"/><stop offset="0.7" stop-color="#e8dcc0"/><stop offset="1" stop-color="#a89c84"/></radialGradient>
    <radialGradient id="bShadow"><stop offset="0" stop-color="#000" stop-opacity="0.55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
    <linearGradient id="bGripLight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.16"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
    <filter id="bGrit" x="0" y="0" width="1" height="1"><feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="11"/>
      <feColorMatrix values="0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 1.2 -0.62"/><feComposite in2="SourceGraphic" operator="in"/></filter>
  </defs>
  <ellipse cx="${w / 2}" cy="${edge + h * 0.36}" rx="${w * 0.5}" ry="${h * 0.1}" fill="url(#bShadow)"/>
  ${truck(w * 0.2)}${truck(w * 0.8)}
  ${plyBands}
  <path d="${topLine} ${frontLine}" fill="#17171c"/>
  <path d="${topLine} ${frontLine}" fill="#000" filter="url(#bGrit)"/>
  <path d="${topLine} ${frontLine}" fill="url(#bGripLight)"/>
  <path d="${topLine}" fill="none" stroke="#fff" stroke-opacity="0.35" stroke-width="1"/>
  <path d="${edgeTop(gripFront)}" fill="none" stroke="#000" stroke-opacity="0.5" stroke-width="0.8"/>
  ${[0.2, 0.8].map((f) => [-1, 1].map((s) => `<circle cx="${w * f + s * w * 0.025}" cy="${(gripTop + gripFront) / 2}" r="1.3" fill="#3a3a44"/>`).join('')).join('')}
</svg>`;
}

const skate = {
  id: 'skate',
  band: '#1c1828',
  name: 'Night Skatepark',
  base: '#1c1828',
  palette: [[1.0, 0.24, 0.62], [0.1, 0.9, 1.0], [0.78, 1.0, 0.12], [1.0, 0.9, 0.1], [0.68, 0.42, 1.0]],
  liquidOpacity: 0.3,
  is3D: 'skate',
  liquidTint: [0.008, 0.006, 0.02],
  round: true,
  spin: 1,
  icons: WHEEL_COLORS.map(wheel),
  art: (W, H) => ({ scene: skateScene(W, H), live: '' }),
  skin: skateSkin,
};

export const THEMES = [glass, pier, skate];
