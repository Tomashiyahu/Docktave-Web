// Docktave Web: the icon set that comes with the app. Original drawings, made of plain shapes:
// a rounded-square tile with a gradient and a white glyph.

const G = '#fff';
const glyphs = {
  note: `<path d="M41 26 L70 20 V60" stroke="${G}" stroke-width="6" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M41 26 V66" stroke="${G}" stroke-width="6" stroke-linecap="round"/><ellipse cx="33" cy="68" rx="10" ry="8" fill="${G}"/><ellipse cx="62" cy="62" rx="10" ry="8" fill="${G}"/>`,
  wave: `<path d="M18 50 C26 30 34 30 42 50 S58 70 66 50 S78 34 84 44" stroke="${G}" stroke-width="7" fill="none" stroke-linecap="round"/>`,
  sun: `<circle cx="50" cy="50" r="14" fill="${G}"/>${[0, 45, 90, 135, 180, 225, 270, 315].map((a) => `<rect x="47" y="18" width="6" height="12" rx="3" fill="${G}" transform="rotate(${a} 50 50)"/>`).join('')}`,
  moon: `<path d="M62 24 A28 28 0 1 0 76 62 A22 22 0 1 1 62 24 Z" fill="${G}"/>`,
  star: `<path d="M50 20 L58.8 38 L78.5 40.7 L64.2 54.5 L67.6 74.3 L50 65 L32.4 74.3 L35.8 54.5 L21.5 40.7 L41.2 38 Z" fill="${G}" stroke="${G}" stroke-width="3" stroke-linejoin="round"/>`,
  heart: `<path d="M50 76 C30 62 20 52 20 40 C20 30 28 24 36 24 C42 24 47 28 50 33 C53 28 58 24 64 24 C72 24 80 30 80 40 C80 52 70 62 50 76 Z" fill="${G}"/>`,
  drop: `<path d="M50 20 C60 36 70 48 70 60 A20 20 0 0 1 30 60 C30 48 40 36 50 20 Z" fill="${G}"/>`,
  bolt: `<path d="M56 18 L30 54 H48 L42 82 L70 44 H52 Z" fill="${G}" stroke="${G}" stroke-width="3" stroke-linejoin="round"/>`,
  leaf: `<path d="M26 74 C24 44 44 24 76 24 C76 56 56 76 26 74 Z" fill="${G}"/><path d="M30 70 L60 40" stroke="rgba(0,0,0,0.18)" stroke-width="4" stroke-linecap="round"/>`,
  cloud: `<path d="M32 70 A14 14 0 0 1 30 42 A18 18 0 0 1 64 36 A14 14 0 0 1 72 70 Z" fill="${G}"/>`,
  spark: `<path d="M50 18 C53 40 60 47 82 50 C60 53 53 60 50 82 C47 60 40 53 18 50 C40 47 47 40 50 18 Z" fill="${G}"/>`,
  ring: `<circle cx="50" cy="50" r="22" stroke="${G}" stroke-width="8" fill="none"/><circle cx="50" cy="50" r="7" fill="${G}"/>`,
};

const iconTiles = [
  ['note', '#ff7a59', '#ff3d77'],
  ['wave', '#36d1dc', '#3a7bd5'],
  ['sun', '#ffd452', '#ff8a00'],
  ['moon', '#5b5fc7', '#2b2a6b'],
  ['star', '#f7b733', '#fc4a1a'],
  ['heart', '#ff6fa8', '#d6246e'],
  ['drop', '#4facfe', '#00c6fb'],
  ['bolt', '#a18cd1', '#6a3de8'],
  ['leaf', '#56d67a', '#11998e'],
  ['cloud', '#89f7fe', '#66a6ff'],
  ['spark', '#f093fb', '#f5576c'],
  ['ring', '#43e97b', '#38a1d8'],
];

function svg(name, a, b, i) {
  const id = `g${i}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<defs><linearGradient id="${id}" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient>
<linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity="0.35"/><stop offset="0.5" stop-color="#fff" stop-opacity="0"/></linearGradient></defs>
<rect x="4" y="4" width="92" height="92" rx="22" fill="url(#${id})"/>
<rect x="4" y="4" width="92" height="92" rx="22" fill="url(#${id}h)"/>
<rect x="4.5" y="4.5" width="91" height="91" rx="21.5" fill="none" stroke="rgba(255,255,255,0.28)"/>
<g>${glyphs[name]}</g></svg>`;
}

export const ICONS = iconTiles.map(([name, a, b], i) => ({
  name,
  url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg(name, a, b, i)),
}));
