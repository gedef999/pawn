// Pièces d'échecs vectorielles Staunton modernes haute finition (style Maestro / Chess.com Neo)
// Courbes organiques lisses, volume bicolore doux et lisibilité instantanée sur mobile & desktop

const SVG_ATTRS = 'viewBox="0 0 45 45" xmlns="http://www.w3.org/2000/svg" aria-hidden="true" focusable="false"';

const DEFS = {
  w: id => `<defs>
    <linearGradient id="${id}" x1="0.18" y1="0.08" x2="0.88" y2="0.95">
      <stop offset="0%" stop-color="#ffffff"/>
      <stop offset="55%" stop-color="#f4f1e8"/>
      <stop offset="100%" stop-color="#d7d0be"/>
    </linearGradient>
  </defs>`,
  b: id => `<defs>
    <linearGradient id="${id}" x1="0.15" y1="0.08" x2="0.88" y2="0.95">
      <stop offset="0%" stop-color="#525866"/>
      <stop offset="45%" stop-color="#30353e"/>
      <stop offset="100%" stop-color="#181b20"/>
    </linearGradient>
  </defs>`,
};

const WS = '#1e2126';
const BS = '#101216';
const BH = '#d8d5cc';

function buildPiece(color, type) {
  const gid = `pg-${color}${type}`;
  const fill = `url(#${gid})`;
  const isW = color === 'w';
  const stroke = isW ? WS : BS;
  const detail = isW ? WS : BH;
  const defs = DEFS[color](gid);

  if (type === 'p') {
    return `${defs}
      <g fill="${fill}" stroke="${stroke}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
        <path d="M22.5 8.5c-2.6 0-4.7 2.1-4.7 4.7 0 1.1.38 2.1 1.02 2.9-2.1 1.15-3.42 3.25-3.42 5.65 0 2.1 1.05 3.95 2.75 5.1-3.45 1.35-6.95 5.35-6.95 11.65h22.6c0-6.3-3.5-10.3-6.95-11.65 1.7-1.15 2.75-3 2.75-5.1 0-2.4-1.32-4.5-3.42-5.65.64-.8 1.02-1.8 1.02-2.9 0-2.6-2.1-4.7-4.7-4.7z"/>
        <path d="M17.8 26.8h9.4M13.2 35.4h18.6" fill="none" stroke="${detail}" stroke-width="1.25" opacity="${isW ? '.45' : '.72'}"/>
      </g>`;
  }

  if (type === 'r') {
    return `${defs}
      <g fill="${fill}" stroke="${stroke}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9.5 39h26v-3.2h-26V39zM12.2 35.8l1.6-3.3h17.4l1.6 3.3H12.2z"/>
        <path d="M14.2 32.5V17.2h16.6v15.3H14.2z"/>
        <path d="M11.2 14l3 3.2h16.6l3-3.2H11.2z"/>
        <path d="M11.2 14V8.8h4.6v2.6h4.4V8.8h4.6v2.6h4.4V8.8h4.6V14H11.2z"/>
        <path d="M14.2 17.2h16.6M13.8 32.5h17.4${isW ? '' : 'M12.2 35.8h20.6'}" fill="none" stroke="${detail}" stroke-width="1.2" opacity="${isW ? '.45' : '.75'}"/>
      </g>`;
  }

  if (type === 'n') {
    return `${defs}
      <g fill="${fill}" stroke="${stroke}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
        <path d="M22 9.8c10.6 1.1 16.4 8.2 15.8 29.2H14.5c0-8.8 9.8-6.4 8-20.8"/>
        <path d="M23.8 17.8c.35 2.85-5.4 7.25-7.85 8.85-2.9 1.9-2.75 4.25-4.9 3.9-1-.9 1.38-2.95 0-2.95-.98 0 .18 1.2-1 1.95-.98 0-3.92.95-3.92-3.95 0-1.95 5.88-11.8 5.88-11.8s1.85-1.85 1.96-3.4c-.7-.98-.48-1.96-.48-2.94.98-.98 2.94 2.45 2.94 2.45h1.96s.78-1.95 2.45-2.94c.98 0 .98 2.94.98 2.94"/>
        <circle cx="9.6" cy="25.3" r=".85" fill="${detail}" stroke="none"/>
        <ellipse cx="15.1" cy="15.4" rx=".95" ry="1.45" transform="rotate(28 15.1 15.4)" fill="${detail}" stroke="none"/>
        <path d="M16.2 35.8h19.8" fill="none" stroke="${detail}" stroke-width="1.2" opacity="${isW ? '.4' : '.72'}"/>
        ${isW ? '' : `<path d="M24.8 11.4c5.8 1.6 10.2 7.8 10.3 23.8" fill="none" stroke="${BH}" stroke-width="1.3" opacity=".68"/>`}
      </g>`;
  }

  if (type === 'b') {
    return `${defs}
      <g fill="${fill}" stroke="${stroke}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9 36.2c3.4-.95 10.1.42 13.5-1.95 3.4 2.37 10.1 1 13.5 1.95 0 0 1.65.54 3 1.95-.68.96-1.65.98-3 .49-3.4-.95-10.1.45-13.5-.98-3.4 1.43-10.1.03-13.5.98-1.35.49-2.32.47-3-.49 1.35-1.41 3-1.95 3-1.95z"/>
        <path d="M15 32.1c2.5 2.45 12.5 2.45 15 0 .5-1.48 0-1.98 0-1.98 0-2.46-2.5-3.94-2.5-3.94 5.5-1.48 6-11.35-5-15.3-11 3.95-10.5 13.82-5 15.3 0 0-2.5 1.48-2.5 3.94 0 0-.5.5 0 1.98z"/>
        <circle cx="22.5" cy="7.9" r="2.5"/>
        <path d="M17.5 26.1h10M15.2 30.1h14.6M22.5 15.6v5.2M19.9 18.2h5.2" fill="none" stroke="${detail}" stroke-width="1.35" opacity="${isW ? '.75' : '.86'}"/>
      </g>`;
  }

  if (type === 'q') {
    return `${defs}
      <g fill="${fill}" stroke="${stroke}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9 26c8.5-1.5 21-1.5 27 0l2.2-12.2L31 24.8l-.3-13.9-5.2 13.5-3-14.6-3 14.6-5.2-13.5L14 24.8 6.8 13.8 9 26z"/>
        <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/>
        <circle cx="6.4" cy="12.2" r="2.3"/>
        <circle cx="14.1" cy="9.2" r="2.3"/>
        <circle cx="22.5" cy="8.1" r="2.4"/>
        <circle cx="30.9" cy="9.2" r="2.3"/>
        <circle cx="38.6" cy="12.2" r="2.3"/>
        <path d="M11.5 29.8c4-1.1 18-1.1 22 0M12 33.6c6-1 15-1 21 0${isW ? '' : 'M11 37.2c6.5.9 16.5.9 23 0'}" fill="none" stroke="${detail}" stroke-width="1.25" opacity="${isW ? '.6' : '.82'}"/>
      </g>`;
  }

  // Roi (k)
  return `${defs}
    <g fill="${fill}" stroke="${stroke}" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
      <path d="M22.5 11.6V5.8M19.8 8.3h5.4" fill="none" stroke="${stroke}" stroke-width="2.1"/>
      ${isW ? '' : `<path d="M22.5 11.2V6.2M20.2 8.3h4.6" fill="none" stroke="${BH}" stroke-width="1.05"/>`}
      <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/>
      <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/>
      <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 36.8c5.5-2.8 15.5-2.8 21 0" fill="none" stroke="${detail}" stroke-width="1.25" opacity="${isW ? '.6' : '.82'}"/>
    </g>`;
}

const CACHE = {};
for (const c of ['w', 'b']) {
  for (const t of ['p', 'r', 'n', 'b', 'q', 'k']) {
    CACHE[c + t] = buildPiece(c, t);
  }
}

export function renderPieceSVG(color, type, className = 'piece-svg') {
  return `<svg class="${className}" ${SVG_ATTRS}>${CACHE[color + type] || CACHE.wp}</svg>`;
}
