// Generates clearly-labelled SAMPLE placeholder images (Ajrakh-inspired geometric patterns).
// These are NOT product photographs. Replace via Admin > Products > Images once real photography exists.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const out = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../client/public/samples');
fs.mkdirSync(out, { recursive: true });

const P = { ivory: '#F8F1E7', indigo: '#263B5A', maroon: '#702D32', gold: '#B18A55', beige: '#E8DCCB' };

const palettes = {
  indigo: { bg: P.indigo, fg: P.ivory, accent: P.gold },
  maroon: { bg: P.maroon, fg: P.beige, accent: P.gold },
  ivory: { bg: P.ivory, fg: P.indigo, accent: P.maroon },
  beige: { bg: P.beige, fg: P.maroon, accent: P.indigo },
  gold: { bg: P.gold, fg: P.ivory, accent: P.indigo }
};

// Ajrakh-inspired tile: lattice, central rosette, small dots
function tile(id, c, variant) {
  const s = 80;
  const shapes = [
    // variant 0: rosette in diamond lattice
    `<path d="M40 4 L76 40 L40 76 L4 40 Z" fill="none" stroke="${c.accent}" stroke-width="1.5"/>
     <circle cx="40" cy="40" r="11" fill="none" stroke="${c.fg}" stroke-width="1.5"/>
     <circle cx="40" cy="40" r="4" fill="${c.accent}"/>
     ${[0, 45, 90, 135].map((a) => `<ellipse cx="40" cy="40" rx="17" ry="5" fill="none" stroke="${c.fg}" stroke-width="1" transform="rotate(${a} 40 40)"/>`).join('')}
     <circle cx="4" cy="4" r="2.5" fill="${c.fg}"/><circle cx="76" cy="4" r="2.5" fill="${c.fg}"/><circle cx="4" cy="76" r="2.5" fill="${c.fg}"/><circle cx="76" cy="76" r="2.5" fill="${c.fg}"/>`,
    // variant 1: concentric circles with petals
    `<circle cx="40" cy="40" r="30" fill="none" stroke="${c.accent}" stroke-width="1.5"/>
     <circle cx="40" cy="40" r="20" fill="none" stroke="${c.fg}" stroke-width="1.5" stroke-dasharray="3 3"/>
     ${[0, 60, 120, 180, 240, 300].map((a) => `<path d="M40 40 Q46 26 40 12 Q34 26 40 40" fill="${c.fg}" opacity=".55" transform="rotate(${a} 40 40)"/>`).join('')}
     <circle cx="40" cy="40" r="4" fill="${c.accent}"/>`,
    // variant 2: trellis with dots (jaali)
    `<path d="M0 0 L80 80 M80 0 L0 80" stroke="${c.fg}" stroke-width="1" opacity=".7"/>
     <path d="M40 0 V80 M0 40 H80" stroke="${c.accent}" stroke-width="1.2"/>
     <rect x="28" y="28" width="24" height="24" fill="none" stroke="${c.fg}" stroke-width="1.5" transform="rotate(45 40 40)"/>
     <circle cx="40" cy="40" r="5" fill="${c.accent}"/>
     <circle cx="20" cy="20" r="2" fill="${c.fg}"/><circle cx="60" cy="20" r="2" fill="${c.fg}"/><circle cx="20" cy="60" r="2" fill="${c.fg}"/><circle cx="60" cy="60" r="2" fill="${c.fg}"/>`
  ];
  return `<pattern id="${id}" width="${s}" height="${s}" patternUnits="userSpaceOnUse">${shapes[variant % 3]}</pattern>`;
}

// Simple garment silhouettes drawn over the pattern (flat illustration, not a photograph)
const silhouettes = {
  saree: `<path d="M150 90 Q200 60 250 90 L285 230 Q295 420 270 590 L130 590 Q105 420 115 230 Z" />
          <path d="M250 90 Q310 150 320 330 Q322 440 300 560" fill="none" stroke-width="10" />`,
  kurta: `<path d="M140 80 L180 60 Q200 85 220 60 L260 80 L330 200 L290 225 L270 180 L275 520 L125 520 L130 180 L110 225 L70 200 Z" />`,
  dupatta: `<path d="M70 110 Q200 40 330 110 L350 520 Q200 570 50 520 Z" />`,
  dress: `<path d="M165 70 L235 70 L248 200 Q330 320 345 540 L55 540 Q70 320 152 200 Z" />`,
  fusion: `<path d="M150 70 L250 70 L275 210 L255 220 L260 380 L140 380 L145 220 L125 210 Z"/><path d="M140 380 L110 560 L190 560 L200 420 L210 560 L290 560 L260 380 Z" />`,
  festive: `<path d="M160 60 L240 60 L255 190 Q345 310 360 560 L40 560 Q55 310 145 190 Z" /><circle cx="200" cy="130" r="10" />`,
  custom: `<path d="M150 80 L250 80 L270 200 L330 280 L290 330 L260 280 L275 540 L125 540 L140 280 L110 330 L70 280 L130 200 Z" />`
};

function svg({ kind, palette, variant, label, angle = 0 }) {
  const c = palettes[palette];
  const sil = silhouettes[kind];
  const zoom = angle === 1 ? 'transform="translate(-120 -160) scale(1.6)"' : angle === 2 ? 'transform="translate(30 20) scale(0.9)"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 600" role="img" aria-label="Sample placeholder illustration: ${label}">
  <defs>${tile('t', c, variant)}
    <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${P.ivory}"/><stop offset="1" stop-color="${P.beige}"/></linearGradient>
  </defs>
  <rect width="400" height="600" fill="url(#g)"/>
  <g ${zoom}>
    <g fill="url(#t)" stroke="${c.accent}" stroke-width="3" stroke-linejoin="round">${sil}</g>
  </g>
  <rect x="0" y="0" width="400" height="600" fill="none" stroke="${P.gold}" stroke-width="2" opacity=".5"/>
  <rect x="110" y="566" width="180" height="22" rx="2" fill="${P.ivory}" opacity=".92"/>
  <text x="200" y="581" text-anchor="middle" font-family="Georgia,serif" font-size="11" letter-spacing="2" fill="${P.maroon}">SAMPLE IMAGE</text>
</svg>`;
}

const items = [
  ['saree', 'indigo', 0], ['saree', 'maroon', 1], ['saree', 'ivory', 2],
  ['kurta', 'indigo', 1], ['kurta', 'ivory', 0], ['kurta', 'maroon', 2],
  ['dupatta', 'maroon', 0], ['dupatta', 'beige', 1], ['dupatta', 'indigo', 2],
  ['dress', 'indigo', 2], ['dress', 'ivory', 1], ['dress', 'maroon', 0],
  ['fusion', 'beige', 2], ['fusion', 'indigo', 0],
  ['festive', 'maroon', 1], ['festive', 'gold', 2], ['festive', 'indigo', 1],
  ['custom', 'ivory', 0], ['custom', 'maroon', 2]
];

let n = 0;
for (const [kind, palette, variant] of items) {
  for (let angle = 0; angle < 3; angle++) {
    const name = `${kind}-${palette}-${angle + 1}.svg`;
    fs.writeFileSync(path.join(out, name), svg({ kind, palette, variant, angle, label: `${kind} ${palette}` }));
    n++;
  }
}

// Hero / editorial / gallery placeholders (wide)
function wide(name, palette, variant, w, h, text) {
  const c = palettes[palette];
  fs.writeFileSync(
    path.join(out, name),
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="xMidYMid slice" role="img" aria-label="Sample placeholder artwork">
  <defs>${tile('t', c, variant)}</defs>
  <rect width="${w}" height="${h}" fill="${c.bg}"/>
  <rect width="${w}" height="${h}" fill="url(#t)" opacity=".55"/>
  <rect x="${w - 190}" y="${h - 34}" width="170" height="22" rx="2" fill="${P.ivory}" opacity=".92"/>
  <text x="${w - 105}" y="${h - 19}" text-anchor="middle" font-family="Georgia,serif" font-size="11" letter-spacing="2" fill="${P.maroon}">${text}</text>
</svg>`
  );
  n++;
}
wide('hero-1.svg', 'indigo', 0, 1600, 900, 'SAMPLE IMAGE');
wide('hero-2.svg', 'maroon', 1, 1600, 900, 'SAMPLE IMAGE');
wide('story.svg', 'beige', 2, 900, 1100, 'SAMPLE IMAGE');
wide('founder.svg', 'ivory', 1, 800, 1000, 'SAMPLE IMAGE');
for (let i = 1; i <= 6; i++) wide(`insta-${i}.svg`, ['indigo', 'maroon', 'beige', 'ivory', 'gold', 'indigo'][i - 1], i % 3, 600, 600, 'SAMPLE IMAGE');
for (const [slug, pal, v] of [['sarees', 'indigo', 0], ['suits-kurtas', 'maroon', 1], ['dupattas-stoles', 'beige', 2], ['dresses', 'ivory', 0], ['contemporary', 'gold', 1], ['festive', 'maroon', 2], ['custom', 'indigo', 1]])
  wide(`cat-${slug}.svg`, pal, v, 800, 1000, 'SAMPLE IMAGE');

console.log(`Generated ${n} sample images in ${out}`);
