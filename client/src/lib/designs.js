// Designed post templates for the image generator and the social images.
// Each design draws two images with the site's own font (Cairo):
//   cover(ctx, W, H, o) - the photo post: photo, type, date, title, summary
//   card(ctx, W, H, o)  - the details card: date, type, title, team, details
// Every function adapts to the three generator sizes (portrait 4:5,
// square 1:1 and wide 16:9). `o` carries:
//   photo, logo, zoom, posX, posY          - the photo and its crop
//   line1, line3, phone, instagramHandle  - identity from the settings
//   title, typeLabel, dateLabel, summary, team, body
//   photoH                                - details card: photo height (share of H)

import { teamsLabel, teamsTile, teamsWord } from './teams.js';

const FONT = '"Cairo", "Segoe UI", Tahoma, sans-serif';
const C = { green: '#1f8a3b', deep: '#0d3b22', ink: '#0c1f15', red: '#d62a2f', gold: '#c9a45c', cream: '#f7f2e8', paper: '#f5f4ef', mute: '#6b746e' };

/* ------------------------------------------------------------------ helpers */

const f = (weight, px) => `${weight} ${Math.round(px)}px ${FONT}`;

// Scale unit: 1 at 1080 px wide portrait/square, smaller for the wide size.
const unit = (W, H) => Math.min(W / 1080, H / 1080);
const isWide = (W, H) => W / H > 1.3;

function photoIn(ctx, o, x, y, w, h) {
  if (!o.photo) {
    ctx.fillStyle = '#d9ded9';
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = '#8a938e';
    ctx.font = f(700, Math.min(w, h) * 0.06);
    ctx.textAlign = 'center';
    ctx.fillText('ارفع صورة للبدء', x + w / 2, y + h / 2);
    return;
  }
  const img = o.photo;
  const scale = Math.max(w / img.width, h / img.height) * (o.zoom || 1);
  const dw = img.width * scale;
  const dh = img.height * scale;
  const px = o.posX || 0;
  const py = o.posY || 0;
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.drawImage(img, x + (w - dw) * (0.5 + px * 0.5), y + (h - dh) * (0.5 + py * 0.5), dw, dh);
  ctx.restore();
}

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else {
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}

// A single word wider than the line (a long hashtag or link) is cut into
// pieces that fit, so it never runs off the image.
function splitLong(ctx, word, maxW) {
  if (ctx.measureText(word).width <= maxW) return [word];
  const parts = [];
  let cur = '';
  for (const ch of word) {
    if (cur && ctx.measureText(cur + ch).width > maxW) { parts.push(cur); cur = ch; } else cur += ch;
  }
  if (cur) parts.push(cur);
  return parts;
}

// One line, cut with an ellipsis when wider than maxW (font must be set).
function clip(ctx, text, maxW) {
  let t = String(text || '');
  if (ctx.measureText(t).width <= maxW) return t;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxW) t = t.slice(0, -1);
  return `${t.trim()}…`;
}

// Word-wraps text, keeping blank-line paragraphs ('' marks a paragraph gap).
// The last kept line gets an ellipsis when the text didn't fully fit.
function wrap(ctx, text, maxW, maxLines = 99) {
  const out = [];
  String(text || '').trim().split(/\n\s*\n/).forEach((para, i) => {
    if (!para.trim()) return;
    if (i && out.length) out.push('');
    let cur = '';
    for (const word of para.trim().split(/\s+/).flatMap((w) => splitLong(ctx, w, maxW))) {
      const t = cur ? `${cur} ${word}` : word;
      if (cur && ctx.measureText(t).width > maxW) { out.push(cur); cur = word; } else cur = t;
    }
    if (cur) out.push(cur);
  });
  let lines = out;
  if (lines.length > maxLines) {
    lines = lines.slice(0, maxLines);
    while (lines.length && lines[lines.length - 1] === '') lines.pop();
    let last = lines[lines.length - 1] || '';
    while (last.length > 1 && ctx.measureText(`${last}…`).width > maxW) last = last.slice(0, -1).trim();
    lines[lines.length - 1] = `${last}…`;
  }
  return lines;
}
const linesHeight = (lines, lh, gap) => lines.reduce((h, l) => h + (l === '' ? gap : lh), 0);
function drawLines(ctx, lines, x, y, lh, gap = lh * 0.45) {
  for (const l of lines) {
    if (l === '') { y += gap; continue; }
    ctx.fillText(l, x, y);
    y += lh;
  }
  return y;
}

// Shrinks the font until the text fits in maxLines lines (down to minPx).
function fitWrap(ctx, text, weight, px, minPx, maxW, maxLines) {
  let size = px;
  for (;;) {
    ctx.font = f(weight, size);
    const all = wrap(ctx, text, maxW, 99);
    if (all.length <= maxLines || size <= minPx) return { size, lines: wrap(ctx, text, maxW, maxLines) };
    size -= 2;
  }
}

// Latin / number text (phone, handle, digits) laid out left-to-right so the
// groups never swap order inside the right-to-left canvas.
function ltr(ctx, text, x, y, align) {
  ctx.save();
  ctx.direction = 'ltr';
  ctx.textAlign = align;
  ctx.fillText(text, x, y);
  ctx.restore();
}
const textW = (ctx, text, font) => { ctx.font = font; return ctx.measureText(text).width; };

function logoDisc(ctx, logo, cx, cy, r, ring) {
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#fff';
  ctx.fill();
  if (logo) {
    ctx.clip();
    const k = (r * 1.62) / Math.max(logo.width, logo.height);
    ctx.drawImage(logo, cx - (logo.width * k) / 2, cy - (logo.height * k) / 2, logo.width * k, logo.height * k);
  }
  ctx.restore();
  if (ring) {
    ctx.strokeStyle = ring;
    ctx.lineWidth = Math.max(2, r * 0.06);
    ctx.beginPath();
    ctx.arc(cx, cy, r + r * 0.12, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function star8(ctx, cx, cy, r) {
  ctx.beginPath();
  for (let i = 0; i < 16; i++) {
    const a = (i * Math.PI) / 8;
    const rad = i % 2 ? r * 0.72 : r;
    ctx.lineTo(cx + rad * Math.cos(a), cy + rad * Math.sin(a));
  }
  ctx.closePath();
}
function starPattern(ctx, x, y, w, h, cell, color) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();
  ctx.strokeStyle = color;
  ctx.lineWidth = Math.max(1, cell * 0.012);
  for (let yy = y; yy < y + h + cell; yy += cell) {
    for (let xx = x; xx < x + w + cell; xx += cell) { star8(ctx, xx, yy, cell * 0.34); ctx.stroke(); }
  }
  ctx.restore();
}

// The field team as one pill with a coloured dot. Returns the bottom y.
function teamPill(ctx, team, right, top, maxW, s, st) {
  const h = 58 * s;
  ctx.font = f(800, 27 * s);
  const text = clip(ctx, team, maxW - 70 * s);
  const w = ctx.measureText(text).width + 74 * s;
  rr(ctx, right - w, top, w, h, h / 2);
  ctx.fillStyle = st.bg; ctx.fill();
  if (st.stroke) { ctx.strokeStyle = st.stroke; ctx.lineWidth = 1.5 * s; ctx.stroke(); }
  ctx.fillStyle = st.accent; ctx.beginPath(); ctx.arc(right - 28 * s, top + h / 2, 8 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = st.fg; ctx.textAlign = 'right'; ctx.fillText(text, right - 48 * s, top + h * 0.66);
  return top + h;
}
const teamOf = (o) => teamsLabel(o.team);

// "5 تشرين الأول 2026" -> { day: '5', rest: 'تشرين الأول 2026' }. A weekday
// before the day ("الأحد، 5 ...") is dropped from the big date blocks.
function dateParts(label) {
  const t = String(label || '').trim().split(/\s+/).filter(Boolean);
  const i = t.findIndex((w) => /^[0-9]{1,2}[،,]?$/.test(w));
  if (i >= 0 && i < t.length - 1) return { day: t[i].replace(/[،,]/, ''), rest: t.slice(i + 1).join(' ') };
  return { day: '', rest: t.join(' ') };
}
const contact = (o) => [o.phone, o.instagramHandle].filter(Boolean);

// Dates are shown with English digits (٥ -> 5).
const latinDigits = (v) => String(v || '').replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x6f0));
// Big day number, always two digits: "5" -> "05".
const bigDay = (day) => (/^\d$/.test(day) ? `0${day}` : day);

// The mission type's colour (from Mission Types), or the brand red. Very
// light colours get dark text on top of them.
const typeAccent = (o) => (/^#[0-9a-f]{6}$/i.test(o.typeColor || '') ? o.typeColor : C.red);
function onAccent(hex) {
  const n = parseInt(hex.slice(1), 16);
  const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
  return lum > 0.7 ? C.ink : '#fff';
}

/* =================================================================== */
/* 1. Editorial - magazine cover: photo, diagonal dark panel, red edge   */
/* =================================================================== */

function editorialCover(ctx, W, H, o) {
  const s = unit(W, H), wide = isWide(W, H), accent = typeAccent(o);
  ctx.direction = 'rtl';
  ctx.fillStyle = C.ink;
  ctx.fillRect(0, 0, W, H);
  let box; // content box: right edge, left edge, top, bottom
  const footH = contact(o).length ? 92 * s : 30 * s;
  if (wide) {
    const px = W * 0.5;
    photoIn(ctx, o, 0, 0, px + 80 * s, H);
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.moveTo(px + 80 * s, 0); ctx.lineTo(W, 0); ctx.lineTo(W, H); ctx.lineTo(px - 40 * s, H); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = accent; ctx.lineWidth = 10 * s;
    ctx.beginPath(); ctx.moveTo(px + 80 * s, 0); ctx.lineTo(px - 40 * s, H); ctx.stroke();
    box = { r: W - 64 * s, l: px + 120 * s, top: 190 * s, bottom: H - footH };
  } else {
    const y0 = H * (H / W > 1.1 ? 0.5 : 0.47), y1 = y0 + W * 0.075;
    photoIn(ctx, o, 0, 0, W, y1 + 20 * s);
    const g = ctx.createLinearGradient(0, 0, 0, 260 * s);
    g.addColorStop(0, 'rgba(12,31,21,.8)'); g.addColorStop(1, 'rgba(12,31,21,0)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, 260 * s);
    ctx.fillStyle = C.ink;
    ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(W, y1); ctx.lineTo(W, H); ctx.lineTo(0, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath(); ctx.moveTo(0, y0); ctx.lineTo(W, y1); ctx.lineTo(W, y1 + 12 * s); ctx.lineTo(0, y0 + 12 * s); ctx.closePath(); ctx.fill();
    box = { r: W - 70 * s, l: 70 * s, top: y1 + 56 * s, bottom: H - footH };
  }
  // identity
  const idR = wide ? box.r : W - 70 * s, idY = 92 * s;
  logoDisc(ctx, o.logo, idR - 46 * s, idY, 46 * s);
  ctx.textAlign = 'right'; ctx.fillStyle = '#fff';
  ctx.font = f(800, 30 * s); if (o.line1) ctx.fillText(o.line1, idR - 112 * s, idY - 2 * s);
  ctx.font = f(400, 22 * s); ctx.fillStyle = 'rgba(255,255,255,.82)'; if (o.line3) ctx.fillText(o.line3, idR - 112 * s, idY + 32 * s);
  // type tag + date
  let y = box.top;
  const maxW = box.r - box.l;
  if (o.typeLabel || o.dateLabel) {
    let x = box.r;
    if (o.typeLabel) {
      ctx.font = f(800, 26 * s);
      const label = clip(ctx, o.typeLabel, maxW * 0.55);
      const tw = ctx.measureText(label).width + 44 * s;
      ctx.fillStyle = accent; rr(ctx, x - tw, y, tw, 52 * s, 8 * s); ctx.fill();
      ctx.fillStyle = onAccent(accent); ctx.textAlign = 'right'; ctx.fillText(label, x - 22 * s, y + 36 * s);
      x -= tw + 22 * s;
    }
    if (o.dateLabel) { ctx.font = f(700, 26 * s); ctx.fillStyle = C.gold; ctx.textAlign = 'right'; ctx.fillText(clip(ctx, o.dateLabel, x - box.l), x, y + 36 * s); }
    y += 52 * s + 34 * s;
  }
  // title + summary sized to the room left
  const t = fitWrap(ctx, o.title || '', 800, (wide ? 58 : 62) * s, 34 * s, maxW, 3);
  const tlh = t.size * 1.38;
  ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.font = f(800, t.size);
  y = drawLines(ctx, t.lines, box.r, y + t.size * 0.95, tlh) - tlh + t.size * 0.55;
  if (o.summary) {
    ctx.font = f(400, 27 * s); ctx.fillStyle = 'rgba(255,255,255,.8)';
    const lh = 44 * s;
    const n = Math.max(0, Math.floor((box.bottom - 20 * s - y - 10 * s) / lh));
    if (n) drawLines(ctx, wrap(ctx, o.summary, maxW, Math.min(3, n)), box.r, y + 44 * s, lh);
  }
  // footer
  if (contact(o).length) {
    ctx.fillStyle = 'rgba(255,255,255,.14)'; ctx.fillRect(box.l, H - 92 * s, maxW, 1.5 * s);
    ctx.font = f(700, 26 * s);
    if (o.phone) { ctx.fillStyle = '#fff'; ltr(ctx, o.phone, box.r, H - 44 * s, 'right'); }
    if (o.instagramHandle) { ctx.fillStyle = C.gold; ltr(ctx, o.instagramHandle, box.l, H - 44 * s, 'left'); }
  }
}

function editorialCard(ctx, W, H, o) {
  const s = unit(W, H), wide = isWide(W, H), accent = typeAccent(o);
  ctx.direction = 'rtl';
  ctx.fillStyle = C.ink; ctx.fillRect(0, 0, W, H);
  let box;
  if (wide) {
    const pw = W * Math.min(0.6, (o.photoH || 0.3) * 1.13);
    if (o.photo) {
      photoIn(ctx, o, 0, 0, pw, H);
      const g = ctx.createLinearGradient(pw * 0.55, 0, pw, 0);
      g.addColorStop(0, 'rgba(12,31,21,0)'); g.addColorStop(1, C.ink);
      ctx.fillStyle = g; ctx.fillRect(0, 0, pw + 1, H);
    }
    box = { r: W - 64 * s, l: (o.photo ? pw : 0) + 64 * s, top: 70 * s };
  } else {
    const ph = H * (o.photoH || (H / W > 1.1 ? 0.3 : 0.24));
    if (o.photo) {
      photoIn(ctx, o, 0, 0, W, ph);
      const g = ctx.createLinearGradient(0, ph * 0.35, 0, ph);
      g.addColorStop(0, 'rgba(12,31,21,0)'); g.addColorStop(1, C.ink);
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, ph + 1);
    }
    box = { r: W - 70 * s, l: 70 * s, top: o.photo ? ph - 90 * s : 80 * s };
  }
  const maxW = box.r - box.l;
  const bottom = H - 130 * s;
  let y = box.top;
  // big date block
  const d = dateParts(o.dateLabel);
  if (d.day || d.rest || o.typeLabel) {
    ctx.fillStyle = accent; ctx.fillRect(box.r - 8 * s, y, 8 * s, 128 * s);
    let x = box.r - 30 * s;
    if (d.day) {
      ctx.font = f(800, 112 * s); ctx.fillStyle = '#fff'; ctx.textAlign = 'right';
      ctx.fillText(bigDay(d.day), x, y + 108 * s);
      x -= ctx.measureText(bigDay(d.day)).width + 26 * s;
    }
    ctx.textAlign = 'right';
    ctx.font = f(800, 32 * s); ctx.fillStyle = C.gold; ctx.fillText(clip(ctx, d.rest || o.typeLabel || '', x - box.l), x, y + 52 * s);
    ctx.font = f(400, 26 * s); ctx.fillStyle = 'rgba(255,255,255,.72)'; ctx.fillText(clip(ctx, d.rest ? (o.typeLabel || '') : '', x - box.l), x, y + 100 * s);
    y += 128 * s + 50 * s;
  }
  if (o.title) {
    const t = fitWrap(ctx, o.title, 800, 50 * s, 32 * s, maxW, 2);
    ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.font = f(800, t.size);
    y = drawLines(ctx, t.lines, box.r, y + t.size, t.size * 1.45) + 10 * s;
  }
  const team = teamOf(o);
  if (team) {
    ctx.font = f(700, 22 * s); ctx.fillStyle = C.gold; ctx.textAlign = 'right';
    ctx.fillText(teamsWord(o.team), box.r, y + 24 * s);
    y = teamPill(ctx, team, box.r, y + 44 * s, maxW, s, { bg: 'rgba(255,255,255,.08)', stroke: 'rgba(255,255,255,.2)', fg: '#fff', accent }) + 38 * s;
    ctx.fillStyle = 'rgba(255,255,255,.12)'; ctx.fillRect(box.l, y, maxW, 1.5 * s);
    y += 26 * s;
  }
  if (o.body) {
    ctx.font = f(400, 28 * s); ctx.fillStyle = 'rgba(255,255,255,.88)'; ctx.textAlign = 'right';
    const lh = 46 * s;
    const n = Math.max(1, Math.floor((bottom - y) / lh));
    drawLines(ctx, wrap(ctx, o.body, maxW, n), box.r, y + 34 * s, lh, 20 * s);
  }
  // footer identity
  logoDisc(ctx, o.logo, box.l + 40 * s, H - 76 * s, 38 * s);
  ctx.textAlign = 'left';
  ctx.font = f(800, 23 * s); ctx.fillStyle = '#fff'; if (o.line3 || o.line1) ctx.fillText(o.line3 || o.line1, box.l + 96 * s, H - 82 * s);
  ctx.font = f(400, 21 * s); ctx.fillStyle = 'rgba(255,255,255,.6)';
  if (contact(o).length) ltr(ctx, contact(o).join('   ·   '), box.l + 96 * s, H - 50 * s, 'left');
}

/* =================================================================== */
/* 2. Minimal - paper background, rounded photo card, floating date tile */
/* =================================================================== */

function minimalHeader(ctx, o, r, l, y, s, kicker) {
  logoDisc(ctx, o.logo, r - 38 * s, y, 38 * s);
  ctx.textAlign = 'right';
  ctx.font = f(800, 26 * s); ctx.fillStyle = C.ink; if (o.line1) ctx.fillText(o.line1, r - 92 * s, y - 4 * s);
  ctx.font = f(400, 21 * s); ctx.fillStyle = C.mute; if (o.line3) ctx.fillText(o.line3, r - 92 * s, y + 28 * s);
  if (kicker) { ctx.font = f(800, 22 * s); ctx.fillStyle = C.green; ctx.textAlign = 'left'; ctx.fillText(kicker, l, y + 8 * s); }
}
function minimalFooter(ctx, o, W, H, s, l) {
  ctx.fillStyle = C.green; ctx.fillRect(0, H - 12 * s, W, 12 * s);
  if (contact(o).length) { ctx.font = f(600, 22 * s); ctx.fillStyle = C.mute; ltr(ctx, contact(o).join('   ·   '), l, H - 44 * s, 'left'); }
}
function dateTile(ctx, o, x, y, s) {
  const d = dateParts(o.dateLabel);
  if (!d.day && !d.rest) return;
  const tw = 172 * s, th = d.day ? 188 * s : 120 * s;
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.18)'; ctx.shadowBlur = 30 * s; ctx.shadowOffsetY = 10 * s;
  rr(ctx, x, y, tw, th, 24 * s); ctx.fillStyle = '#fff'; ctx.fill(); ctx.restore();
  ctx.textAlign = 'center';
  let yy = y;
  if (d.day) { ctx.font = f(800, 84 * s); ctx.fillStyle = C.ink; ctx.fillText(bigDay(d.day), x + tw / 2, y + 96 * s); yy = y + 60 * s; }
  const [month, ...yr] = d.rest.split(/\s+(?=[0-9]{4}$)/);
  ctx.font = f(700, 23 * s); ctx.fillStyle = C.green; ctx.fillText(clip(ctx, month || '', tw - 20 * s), x + tw / 2, yy + 78 * s);
  ctx.font = f(600, 21 * s); ctx.fillStyle = '#8b938d'; ctx.fillText(clip(ctx, yr.join(' '), tw - 20 * s), x + tw / 2, yy + 108 * s);
}
function typePill(ctx, full, r, y, s) {
  ctx.font = f(700, 23 * s);
  const text = clip(ctx, full, 420 * s);
  const kw = ctx.measureText(text).width + 58 * s;
  rr(ctx, r - kw, y, kw, 50 * s, 25 * s); ctx.fillStyle = 'rgba(255,255,255,.94)'; ctx.fill();
  ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(r - 22 * s, y + 25 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.ink; ctx.textAlign = 'right'; ctx.fillText(text, r - 38 * s, y + 34 * s);
}

function minimalCover(ctx, W, H, o) {
  const s = unit(W, H), wide = isWide(W, H), m = 64 * s;
  ctx.direction = 'rtl';
  ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);
  const footH = 80 * s;
  if (wide) {
    const pw = W * 0.5, px = m, py = m, ph = H - m * 2 - 12 * s;
    ctx.save(); rr(ctx, px, py, pw, ph, 32 * s); ctx.clip(); photoIn(ctx, o, px, py, pw, ph); ctx.restore();
    if (o.typeLabel) typePill(ctx, o.typeLabel, px + pw - 26 * s, py + 26 * s, s);
    dateTile(ctx, o, px + 30 * s, py + ph - 218 * s, s);
    const r = W - m, l = px + pw + 60 * s;
    minimalHeader(ctx, o, r, l, 96 * s, s, '');
    let y = 220 * s;
    const t = fitWrap(ctx, o.title || '', 800, 52 * s, 32 * s, r - l, 4);
    ctx.fillStyle = C.ink; ctx.textAlign = 'right'; ctx.font = f(800, t.size);
    y = drawLines(ctx, t.lines, r, y + t.size, t.size * 1.42);
    if (o.summary) { ctx.font = f(400, 25 * s); ctx.fillStyle = '#5d6660'; const n = Math.floor((H - footH - y - 10 * s) / (40 * s)); if (n > 0) drawLines(ctx, wrap(ctx, o.summary, r - l, Math.min(4, n)), r, y + 26 * s, 40 * s); }
    minimalFooter(ctx, o, W, H, s, l);
    return;
  }
  minimalHeader(ctx, o, W - m, m, 92 * s, s, o.kicker || '');
  const py = 160 * s, ph = H * (H / W > 1.1 ? 0.52 : 0.44), pw = W - m * 2;
  ctx.save(); rr(ctx, m, py, pw, ph, 36 * s); ctx.clip(); photoIn(ctx, o, m, py, pw, ph); ctx.restore();
  if (o.typeLabel) typePill(ctx, o.typeLabel, W - m - 28 * s, py + 28 * s, s);
  const hasDate = !!(o.dateLabel || '').trim();
  dateTile(ctx, o, m + 40 * s, py + ph - 94 * s, s);
  let y = py + ph + 30 * s;
  const titleW = pw - (hasDate ? 240 * s : 0);
  const t = fitWrap(ctx, o.title || '', 800, 54 * s, 32 * s, titleW, 3);
  ctx.fillStyle = C.ink; ctx.textAlign = 'right'; ctx.font = f(800, t.size);
  y = drawLines(ctx, t.lines, W - m, y + t.size, t.size * 1.4);
  if (o.summary) {
    y = Math.max(y, hasDate ? py + ph + 120 * s : y);
    ctx.font = f(400, 25 * s); ctx.fillStyle = '#5d6660';
    const n = Math.floor((H - footH - y - 6 * s) / (40 * s));
    if (n > 0) drawLines(ctx, wrap(ctx, o.summary, pw, Math.min(3, n)), W - m, y + 28 * s, 40 * s);
  }
  minimalFooter(ctx, o, W, H, s, m);
}

function minimalCard(ctx, W, H, o) {
  const s = unit(W, H), wide = isWide(W, H), m = 64 * s;
  ctx.direction = 'rtl';
  ctx.fillStyle = C.paper; ctx.fillRect(0, 0, W, H);
  const r = W - m, maxW = W - m * 2;
  let y = 64 * s;
  if (o.photo) {
    const ph = H * Math.min(wide ? 0.45 : 0.6, o.photoH || 0.3);
    ctx.save(); rr(ctx, m, y, maxW, ph, 28 * s); ctx.clip(); photoIn(ctx, o, m, y, maxW, ph); ctx.restore();
    y += ph + 40 * s;
  }
  ctx.textAlign = 'right'; ctx.font = f(800, 22 * s); ctx.fillStyle = C.green; ctx.fillText(o.kicker || 'التفاصيل', r, y + 20 * s);
  y += 34 * s;
  if (o.title) {
    const t = fitWrap(ctx, o.title, 800, 48 * s, 30 * s, maxW, 2);
    ctx.fillStyle = C.ink; ctx.font = f(800, t.size);
    y = drawLines(ctx, t.lines, r, y + t.size * 1.05, t.size * 1.4) + 4 * s;
  }
  // info tiles
  const tiles = [['التاريخ', o.dateLabel], ['النوع', o.typeLabel], teamsTile(o.team)].filter(([, v]) => v);
  if (tiles.length) {
    const gap = 16 * s, cw = (maxW - gap * (tiles.length - 1)) / tiles.length, th = 112 * s;
    tiles.forEach(([k, v], i) => {
      const x = r - (i + 1) * cw - i * gap;
      rr(ctx, x, y, cw, th, 20 * s); ctx.fillStyle = '#fff'; ctx.fill();
      ctx.textAlign = 'right'; ctx.font = f(600, 20 * s); ctx.fillStyle = '#8b938d'; ctx.fillText(k, x + cw - 22 * s, y + 40 * s);
      const vf = fitWrap(ctx, v, 800, 27 * s, 18 * s, cw - 40 * s, 1);
      ctx.font = f(800, vf.size); ctx.fillStyle = C.ink; ctx.fillText(vf.lines[0] || '', x + cw - 22 * s, y + 84 * s);
    });
    y += th + 44 * s;
  }
  if (o.body) {
    ctx.font = f(400, 27 * s); ctx.fillStyle = '#3c443f'; ctx.textAlign = 'right';
    const lh = 46 * s, n = Math.max(1, Math.floor((H - 130 * s - y) / lh));
    drawLines(ctx, wrap(ctx, o.body, maxW, n), r, y + 36 * s, lh, 20 * s);
  }
  logoDisc(ctx, o.logo, r - 34 * s, H - 80 * s, 34 * s);
  ctx.textAlign = 'right'; ctx.font = f(800, 22 * s); ctx.fillStyle = C.ink; if (o.line3 || o.line1) ctx.fillText(o.line3 || o.line1, r - 84 * s, H - 72 * s);
  ctx.fillStyle = C.green; ctx.fillRect(0, H - 12 * s, W, 12 * s);
  if (contact(o).length) { ctx.font = f(600, 22 * s); ctx.fillStyle = C.mute; ltr(ctx, contact(o).join('   ·   '), m, H - 72 * s, 'left'); }
}

/* =================================================================== */
/* 3. Night glass - green duotone photo, frosted glass, gold accents     */
/* =================================================================== */

function duotone(ctx, o, x, y, w, h) {
  ctx.save(); ctx.filter = 'grayscale(1) contrast(1.15) brightness(.9)'; photoIn(ctx, o, x, y, w, h); ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = '#2c7a4b'; ctx.fillRect(x, y, w, h); ctx.restore();
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.fillStyle = '#0b1c13'; ctx.fillRect(x, y, w, h); ctx.restore();
}
// Frosted panel: a blurred, darkened copy of the background photo.
function glass(ctx, o, W, H, x, y, w, h, r, s) {
  ctx.save();
  rr(ctx, x, y, w, h, r); ctx.clip();
  if (o.photo) { ctx.filter = 'blur(30px) brightness(.42) saturate(1.1)'; photoIn(ctx, { ...o, zoom: (o.zoom || 1) * 1.08 }, -40 * s, -40 * s, W + 80 * s, H + 80 * s); ctx.filter = 'none'; }
  else { ctx.fillStyle = 'rgba(20,40,28,.85)'; ctx.fillRect(x, y, w, h); }
  ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(x, y, w, h);
  ctx.restore();
  rr(ctx, x, y, w, h, r); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1.5 * s; ctx.stroke();
}
function nightHeader(ctx, o, r, y, s, color = '#fff') {
  logoDisc(ctx, o.logo, r - 46 * s, y, 44 * s, C.gold);
  ctx.textAlign = 'right';
  ctx.font = f(800, 30 * s); ctx.fillStyle = color; if (o.line1) ctx.fillText(o.line1, r - 116 * s, y - 2 * s);
  ctx.font = f(400, 21 * s); ctx.fillStyle = C.gold; if (o.line3) ctx.fillText(o.line3, r - 116 * s, y + 32 * s);
}
function nightFooter(ctx, o, W, H, s, r, l) {
  ctx.font = f(700, 24 * s);
  if (o.phone) { ctx.fillStyle = '#fff'; ltr(ctx, o.phone, r, H - 40 * s, 'right'); }
  if (o.instagramHandle) { ctx.fillStyle = C.gold; ltr(ctx, o.instagramHandle, l, H - 40 * s, 'left'); }
}
function liveBadge(ctx, full, r, y, s, maxW) {
  ctx.font = f(700, 22 * s);
  const text = clip(ctx, full, maxW - 64 * s);
  const kw = ctx.measureText(text).width + 64 * s;
  rr(ctx, r - kw, y, kw, 46 * s, 23 * s); ctx.fillStyle = 'rgba(214,42,47,.18)'; ctx.fill();
  ctx.strokeStyle = 'rgba(214,42,47,.7)'; ctx.lineWidth = 1.5 * s; ctx.stroke();
  ctx.fillStyle = 'rgba(214,42,47,.35)'; ctx.beginPath(); ctx.arc(r - 22 * s, y + 23 * s, 13 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = C.red; ctx.beginPath(); ctx.arc(r - 22 * s, y + 23 * s, 7 * s, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.fillText(text, r - 42 * s, y + 31 * s);
  return kw;
}

function nightCover(ctx, W, H, o) {
  const s = unit(W, H), wide = isWide(W, H);
  ctx.direction = 'rtl';
  duotone(ctx, o, 0, 0, W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, 'rgba(5,14,9,.6)'); g.addColorStop(0.28, 'rgba(5,14,9,0)'); g.addColorStop(0.6, 'rgba(5,14,9,.2)'); g.addColorStop(1, 'rgba(5,14,9,.9)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  nightHeader(ctx, o, W - 56 * s, 92 * s, s);
  // panel content, measured first so the panel hugs it
  const gw = wide ? W * 0.46 : W - 112 * s;
  const gx = wide ? W - 56 * s - gw : 56 * s;
  const inner = gw - 80 * s;
  const t = fitWrap(ctx, o.title || '', 800, (wide ? 50 : 56) * s, 32 * s, inner, 3);
  const tlh = t.size * 1.42;
  ctx.font = f(400, 26 * s);
  const sum = o.summary ? wrap(ctx, o.summary, inner, wide ? 4 : 3) : [];
  const head = o.typeLabel || o.dateLabel ? 46 * s + 44 * s : 0;
  // Same steps as the drawing below: last title baseline, then the summary.
  const titleEnd = head + t.size * 0.9 + t.lines.length * tlh;
  const lastBase = sum.length ? titleEnd + 46 * s + (sum.length - 1) * 42 * s : titleEnd - tlh;
  const gh = 40 * s + lastBase + 40 * s;
  const footH = contact(o).length ? 90 * s : 40 * s;
  const gy = wide ? Math.max(170 * s, (H - gh) / 2 + 30 * s) : H - footH - gh;
  glass(ctx, o, W, H, gx, gy, gw, gh, 32 * s, s);
  const r = gx + gw - 40 * s;
  let y = gy + 40 * s;
  if (head) {
    let badgeW = 0;
    if (o.typeLabel) badgeW = liveBadge(ctx, o.typeLabel, r, y, s, inner * 0.6);
    if (o.dateLabel) { ctx.font = f(600, 22 * s); ctx.fillStyle = 'rgba(255,255,255,.72)'; ctx.textAlign = 'left'; ctx.fillText(clip(ctx, o.dateLabel, inner - badgeW - 20 * s), gx + 40 * s, y + 31 * s); }
    y += head;
  }
  ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.font = f(800, t.size);
  y = drawLines(ctx, t.lines, r, y + t.size * 0.9, tlh);
  if (sum.length) {
    ctx.fillStyle = C.gold; ctx.fillRect(r - 90 * s, y - 8 * s, 90 * s, 4 * s);
    ctx.font = f(400, 26 * s); ctx.fillStyle = 'rgba(255,255,255,.84)';
    drawLines(ctx, sum, r, y + 46 * s, 42 * s);
  }
  nightFooter(ctx, o, W, H, s, W - 60 * s, 60 * s);
}

function nightCard(ctx, W, H, o) {
  const s = unit(W, H), wide = isWide(W, H), m = 64 * s;
  ctx.direction = 'rtl';
  ctx.fillStyle = '#0b1c13'; ctx.fillRect(0, 0, W, H);
  if (o.photo) { ctx.save(); ctx.filter = 'blur(34px) brightness(.4) saturate(1.3)'; photoIn(ctx, o, -60 * s, -60 * s, W + 120 * s, H + 120 * s); ctx.restore(); }
  ctx.fillStyle = 'rgba(5,14,9,.45)'; ctx.fillRect(0, 0, W, H);
  const r = W - m, maxW = W - m * 2;
  let y = 70 * s;
  if (o.photo) {
    const ph = H * Math.min(wide ? 0.4 : 0.55, o.photoH || 0.3);
    ctx.save(); rr(ctx, m, y, maxW, ph, 28 * s); ctx.clip(); photoIn(ctx, o, m, y, maxW, ph); ctx.restore();
    rr(ctx, m, y, maxW, ph, 28 * s); ctx.strokeStyle = 'rgba(201,164,92,.55)'; ctx.lineWidth = 2 * s; ctx.stroke();
    y += ph + 44 * s;
  }
  ctx.textAlign = 'right'; ctx.font = f(600, 24 * s); ctx.fillStyle = C.gold; ctx.fillText(o.kicker || 'التفاصيل', r, y + 20 * s);
  y += 30 * s;
  if (o.title) {
    const t = fitWrap(ctx, o.title, 800, 50 * s, 30 * s, maxW, 2);
    ctx.fillStyle = '#fff'; ctx.font = f(800, t.size);
    y = drawLines(ctx, t.lines, r, y + t.size * 1.1, t.size * 1.42) + 10 * s;
  }
  const d = dateParts(o.dateLabel);
  const stats = [[d.day ? bigDay(d.day) : d.rest, d.day ? d.rest : 'التاريخ'], [o.typeLabel, 'النوع'], [...teamsTile(o.team)].reverse()].filter(([v]) => v);
  if (stats.length) {
    const gap = 20 * s, sw = (maxW - gap * (stats.length - 1)) / stats.length, sh = 140 * s;
    stats.forEach(([big, small], i) => {
      const x = r - (i + 1) * sw - i * gap;
      glass(ctx, o, W, H, x, y, sw, sh, 24 * s, s);
      const bf = fitWrap(ctx, big, 800, 50 * s, 16 * s, sw - 52 * s, 1);
      ctx.font = f(800, bf.size); ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.fillText(bf.lines[0] || '', x + sw - 26 * s, y + 72 * s);
      ctx.font = f(600, 21 * s); ctx.fillStyle = C.gold; ctx.fillText(small, x + sw - 26 * s, y + 112 * s);
    });
    y += sh + 50 * s;
  }
  if (o.body) {
    const bh = H - 130 * s - y;
    if (bh > 100 * s) {
      glass(ctx, o, W, H, m - 8 * s, y, maxW + 16 * s, bh, 28 * s, s);
      ctx.font = f(400, 26 * s); ctx.fillStyle = 'rgba(255,255,255,.9)'; ctx.textAlign = 'right';
      const lh = 44 * s, n = Math.max(1, Math.floor((bh - 50 * s) / lh));
      drawLines(ctx, wrap(ctx, o.body, maxW - 64 * s, n), r - 32 * s, y + 58 * s, lh, 18 * s);
    }
  }
  logoDisc(ctx, o.logo, r - 32 * s, H - 66 * s, 32 * s, C.gold);
  ctx.textAlign = 'right'; ctx.font = f(800, 24 * s); ctx.fillStyle = '#fff'; if (o.line3 || o.line1) ctx.fillText(o.line3 || o.line1, r - 86 * s, H - 58 * s);
  if (o.instagramHandle || o.phone) { ctx.font = f(700, 22 * s); ctx.fillStyle = C.gold; ltr(ctx, o.instagramHandle || o.phone, m, H - 58 * s, 'left'); }
}

/* =================================================================== */
/* 4. Heritage - cream paper, star pattern, mihrab arch, gold ornaments  */
/* =================================================================== */

function arch(ctx, x, y, w, h, radius = w / 2) {
  const r = Math.min(radius, w / 2, h);
  ctx.beginPath();
  ctx.moveTo(x, y + h); ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + w / 2, y - r * 0.18);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h); ctx.closePath();
}
function ornament(ctx, cx, y, w, s) {
  ctx.strokeStyle = C.gold; ctx.lineWidth = 2 * s;
  ctx.beginPath(); ctx.moveTo(cx - w / 2, y); ctx.lineTo(cx - 22 * s, y); ctx.moveTo(cx + 22 * s, y); ctx.lineTo(cx + w / 2, y); ctx.stroke();
  ctx.fillStyle = C.gold; star8(ctx, cx, y, 13 * s); ctx.fill();
}
function archPhoto(ctx, o, ax, ay, aw, ah, s) {
  arch(ctx, ax - 16 * s, ay - 10 * s, aw + 32 * s, ah + 26 * s); ctx.fillStyle = C.deep; ctx.fill();
  arch(ctx, ax - 6 * s, ay - 2 * s, aw + 12 * s, ah + 12 * s); ctx.strokeStyle = C.gold; ctx.lineWidth = 3 * s; ctx.stroke();
  ctx.save(); arch(ctx, ax, ay, aw, ah); ctx.clip(); photoIn(ctx, o, ax, ay - aw * 0.1, aw, ah + aw * 0.1); ctx.restore();
}
function heritageText(ctx, o, cx, y, maxW, s, bottom) {
  ctx.textAlign = 'center';
  const meta = [o.typeLabel, o.dateLabel].filter(Boolean).join('  ·  ');
  if (meta) { ctx.font = f(700, 24 * s); ctx.fillStyle = C.red; ctx.fillText(clip(ctx, meta, maxW), cx, y); y += 30 * s; }
  const t = fitWrap(ctx, o.title || '', 800, 56 * s, 30 * s, maxW, 3);
  ctx.font = f(800, t.size); ctx.fillStyle = C.deep;
  y = drawLines(ctx, t.lines, cx, y + t.size * 1.15, t.size * 1.4);
  if (o.summary && bottom - y > 80 * s) {
    ctx.font = f(400, 24 * s); ctx.fillStyle = '#5b5444';
    const n = Math.min(2, Math.floor((bottom - y - 50 * s) / (38 * s)));
    if (n > 0) y = drawLines(ctx, wrap(ctx, o.summary, maxW, n), cx, y + 12 * s, 38 * s);
  }
  if (y + 6 * s < bottom) ornament(ctx, cx, y + 6 * s, Math.min(360 * s, maxW), s);
}

function heritageCover(ctx, W, H, o) {
  const s = unit(W, H), wide = isWide(W, H);
  ctx.direction = 'rtl';
  ctx.fillStyle = C.cream; ctx.fillRect(0, 0, W, H);
  starPattern(ctx, 0, 0, W, H, 120 * s, 'rgba(31,138,59,.08)');
  const foot = () => {
    if (!contact(o).length) return;
    ctx.font = f(600, 23 * s); ctx.fillStyle = '#5b5444';
    ltr(ctx, contact(o).join('   |   '), wide ? W * 0.72 : W / 2, H - 40 * s, 'center');
  };
  if (wide) {
    const aw = H * 0.62, ah = H - 200 * s, ax = 90 * s, ay = 150 * s;
    archPhoto(ctx, o, ax, ay, aw, ah, s);
    const cx = W * 0.72, maxW = W * 0.46;
    logoDisc(ctx, o.logo, cx, 120 * s, 50 * s, C.gold);
    ctx.textAlign = 'center'; ctx.font = f(800, 26 * s); ctx.fillStyle = C.deep; if (o.line1) ctx.fillText(o.line1, cx, 214 * s);
    ctx.font = f(400, 21 * s); ctx.fillStyle = '#7a6a45'; if (o.line3) ctx.fillText(o.line3, cx, 248 * s);
    heritageText(ctx, o, cx, 340 * s, maxW, s, H - 110 * s);
    foot();
    return;
  }
  ctx.textAlign = 'center'; ctx.font = f(800, 26 * s); ctx.fillStyle = C.deep; if (o.line1) ctx.fillText(o.line1, W / 2, 84 * s);
  ctx.font = f(400, 22 * s); ctx.fillStyle = '#7a6a45'; if (o.line3) ctx.fillText(o.line3, W / 2, 122 * s);
  const tall = H / W > 1.1;
  const aw = W - (tall ? 260 : 420) * s, ax = (W - aw) / 2, ay = tall ? 290 * s : 270 * s, ah = H * (tall ? 0.41 : 0.32);
  archPhoto(ctx, o, ax, ay, aw, ah, s);
  logoDisc(ctx, o.logo, W / 2, ay + ah + 20 * s, 48 * s, C.gold);
  heritageText(ctx, o, W / 2, ay + ah + 116 * s, W - 200 * s, s, H - 90 * s);
  foot();
}

function heritageCard(ctx, W, H, o) {
  const s = unit(W, H), wide = isWide(W, H);
  ctx.direction = 'rtl';
  ctx.fillStyle = C.cream; ctx.fillRect(0, 0, W, H);
  starPattern(ctx, 0, 0, W, H, 120 * s, 'rgba(31,138,59,.07)');
  ctx.strokeStyle = C.gold; ctx.lineWidth = 3 * s; ctx.strokeRect(36 * s, 36 * s, W - 72 * s, H - 72 * s);
  ctx.lineWidth = 1 * s; ctx.strokeRect(48 * s, 48 * s, W - 96 * s, H - 96 * s);
  const cx = W / 2, side = wide ? 160 * s : 110 * s;
  const aw = W - side * 2, ay = (wide ? 150 : 150) * s;
  const ah = o.photo ? Math.max(wide ? 200 * s : 290 * s, H * Math.min(wide ? 0.45 : 0.55, o.photoH || 0.3)) : (wide ? 200 * s : 290 * s);
  const ar = wide ? 120 * s : 200 * s;
  ctx.fillStyle = C.deep; arch(ctx, side, ay, aw, ah, ar); ctx.fill();
  ctx.save(); arch(ctx, side, ay, aw, ah, ar); ctx.clip();
  if (o.photo) {
    photoIn(ctx, o, side, ay - ar * 0.2, aw, ah + ar * 0.2);
    const g = ctx.createLinearGradient(0, ay - ar * 0.2, 0, ay + ah);
    g.addColorStop(0, 'rgba(13,59,34,.92)'); g.addColorStop(0.55, 'rgba(13,59,34,.35)'); g.addColorStop(1, 'rgba(13,59,34,.1)');
    ctx.fillStyle = g; ctx.fillRect(side, ay - ar * 0.2, aw, ah + ar * 0.2);
  } else starPattern(ctx, side, ay - aw * 0.2, aw, ah + aw * 0.2, 90 * s, 'rgba(201,164,92,.22)');
  ctx.restore();
  arch(ctx, side - 6 * s, ay - 4 * s, aw + 12 * s, ah + 10 * s, ar); ctx.strokeStyle = C.gold; ctx.lineWidth = 3 * s; ctx.stroke();
  ctx.textAlign = 'center';
  const meta = [o.typeLabel, o.dateLabel].filter(Boolean).join('  ·  ');
  const topY = wide ? ay + 30 * s : ay + 70 * s;
  if (meta) { ctx.font = f(700, 24 * s); ctx.fillStyle = C.gold; ctx.fillText(clip(ctx, meta, aw - 200 * s), cx, topY); }
  if (o.title) {
    const t = fitWrap(ctx, o.title, 800, (wide ? 44 : 50) * s, 28 * s, aw - 160 * s, 2);
    ctx.font = f(800, t.size); ctx.fillStyle = '#fff';
    drawLines(ctx, t.lines, cx, topY + t.size * 1.6, t.size * 1.35);
  }
  let y = ay + ah + 56 * s;
  const maxW = W - 260 * s, r = W - 130 * s;
  const team = teamOf(o);
  if (team) {
    ornament(ctx, cx, y, 300 * s, s); y += 50 * s;
    ctx.textAlign = 'center'; ctx.font = f(700, 23 * s); ctx.fillStyle = '#7a6a45'; ctx.fillText(teamsWord(o.team), cx, y);
    ctx.font = f(800, 34 * s); ctx.fillStyle = C.deep; ctx.fillText(clip(ctx, team, maxW), cx, y + 46 * s);
    y += 82 * s;
  }
  ornament(ctx, cx, y, 300 * s, s); y += 30 * s;
  if (o.body) {
    ctx.font = f(400, 27 * s); ctx.fillStyle = '#2f2c24'; ctx.textAlign = 'right';
    const lh = 46 * s, bottom = H - 170 * s, n = Math.floor((bottom - y) / lh);
    if (n > 0) drawLines(ctx, wrap(ctx, o.body, maxW, n), r, y + 36 * s, lh, 18 * s);
  }
  logoDisc(ctx, o.logo, cx, H - 130 * s, 36 * s, C.gold);
  ctx.textAlign = 'center'; ctx.font = f(800, 22 * s); ctx.fillStyle = C.deep; if (o.line3 || o.line1) ctx.fillText(o.line3 || o.line1, cx, H - 68 * s);
}

/* =================================================================== */
/* Photo slides - the post's extra photos, in the chosen design's look   */
/* =================================================================== */

const SLIDE_THEMES = {
  classic: { bg: '#0b2415', full: true, fg: '#fff', sub: '#cfe0d4', accent: '#c5a059', frame: 'rgba(197,160,89,.85)' },
  editorial: { bg: C.ink, full: true, fg: '#fff', sub: 'rgba(255,255,255,.75)', accent: null, edge: true },
  night: { bg: '#0b1c13', full: true, fg: '#fff', sub: C.gold, accent: C.gold, frame: 'rgba(201,164,92,.55)' },
  minimal: { bg: C.paper, full: false, fg: C.ink, sub: C.mute, accent: C.green, bar: C.green },
  heritage: { bg: C.cream, full: false, fg: C.deep, sub: '#7a6a45', accent: C.gold, pattern: true },
};
const themeOf = (key) => SLIDE_THEMES[key] || SLIDE_THEMES.classic;

// One of the post's photos, framed like the rest of the set: identity at the
// top, the photo, and the post's title with the contact line at the bottom.
// The page number is drawn separately (drawPageNumber).
export function drawSlide(ctx, W, H, o, key) {
  const s = unit(W, H), th = themeOf(key), accent = th.accent || typeAccent(o);
  const m = 64 * s;
  ctx.direction = 'rtl';
  ctx.fillStyle = th.bg; ctx.fillRect(0, 0, W, H);
  ctx.font = f(800, 40 * s);
  const titleLines = o.title ? fitWrap(ctx, o.title, 800, 40 * s, 28 * s, W - m * 2, 2) : { lines: [], size: 0 };
  const tlh = titleLines.size * 1.4;
  const foot = contact(o);
  const footH = foot.length ? 64 * s : 24 * s;
  const textH = titleLines.lines.length * tlh;

  if (th.full) {
    photoIn(ctx, o, 0, 0, W, H);
    const gt = ctx.createLinearGradient(0, 0, 0, 240 * s);
    gt.addColorStop(0, 'rgba(8,22,14,.78)'); gt.addColorStop(1, 'rgba(8,22,14,0)');
    ctx.fillStyle = gt; ctx.fillRect(0, 0, W, 240 * s);
    const bh = textH + footH + 150 * s;
    const gb = ctx.createLinearGradient(0, H - bh - 120 * s, 0, H);
    gb.addColorStop(0, 'rgba(8,22,14,0)'); gb.addColorStop(0.45, 'rgba(8,22,14,.78)'); gb.addColorStop(1, 'rgba(8,22,14,.95)');
    ctx.fillStyle = gb; ctx.fillRect(0, H - bh - 120 * s, W, bh + 120 * s);
  } else {
    if (th.pattern) starPattern(ctx, 0, 0, W, H, 120 * s, 'rgba(31,138,59,.07)');
    const top = 150 * s, bottom = H - (textH + footH + 70 * s);
    if (th.pattern) {
      ctx.strokeStyle = C.gold; ctx.lineWidth = 3 * s; ctx.strokeRect(m - 14 * s, top - 14 * s, W - m * 2 + 28 * s, bottom - top + 28 * s);
      ctx.lineWidth = 1 * s; ctx.strokeRect(m - 6 * s, top - 6 * s, W - m * 2 + 12 * s, bottom - top + 12 * s);
      photoIn(ctx, o, m, top, W - m * 2, bottom - top);
    } else {
      ctx.save(); rr(ctx, m, top, W - m * 2, bottom - top, 32 * s); ctx.clip(); photoIn(ctx, o, m, top, W - m * 2, bottom - top); ctx.restore();
    }
  }

  // identity, top right
  const r = W - m;
  logoDisc(ctx, o.logo, r - 40 * s, 86 * s, 40 * s, th.full ? accent : null);
  ctx.textAlign = 'right';
  ctx.font = f(800, 27 * s); ctx.fillStyle = th.fg; if (o.line1) ctx.fillText(clip(ctx, o.line1, W * 0.5), r - 98 * s, 82 * s);
  ctx.font = f(400, 21 * s); ctx.fillStyle = th.sub; if (o.line3) ctx.fillText(clip(ctx, o.line3, W * 0.5), r - 98 * s, 114 * s);

  // title + contact, bottom
  let y = H - footH - textH - 18 * s;
  if (titleLines.lines.length) {
    ctx.fillStyle = accent; ctx.fillRect(r - 70 * s, y - 34 * s, 70 * s, 5 * s);
    ctx.fillStyle = th.fg; ctx.textAlign = 'right'; ctx.font = f(800, titleLines.size);
    drawLines(ctx, titleLines.lines, r, y + titleLines.size * 0.95, tlh);
  }
  if (foot.length) {
    ctx.font = f(600, 22 * s); ctx.fillStyle = th.full ? 'rgba(255,255,255,.78)' : C.mute;
    ltr(ctx, foot.join('   ·   '), th.full ? m : m, H - 34 * s, 'left');
  }
  if (th.edge) { ctx.fillStyle = accent; ctx.fillRect(0, H - 10 * s, W, 10 * s); }
  if (th.bar) { ctx.fillStyle = th.bar; ctx.fillRect(0, H - 10 * s, W, 10 * s); }
  if (th.frame) { ctx.strokeStyle = th.frame; ctx.lineWidth = 4 * s; ctx.strokeRect(16 * s, 16 * s, W - 32 * s, H - 32 * s); }
}

// "02 / 05" in the top-left corner of each image of a numbered set.
export function drawPageNumber(ctx, W, H, n, total, key) {
  const s = unit(W, H), light = key === 'minimal' || key === 'heritage';
  const two = (v) => String(v).padStart(2, '0');
  const big = two(n), rest = ` / ${two(total)}`;
  ctx.save();
  ctx.direction = 'ltr';
  ctx.font = f(800, 32 * s); const bw = ctx.measureText(big).width;
  ctx.font = f(600, 22 * s); const rw = ctx.measureText(rest).width;
  const h = 58 * s, w = bw + rw + 44 * s, x = 56 * s, y = 52 * s;
  if (light) { ctx.shadowColor = 'rgba(0,0,0,.16)'; ctx.shadowBlur = 18 * s; ctx.shadowOffsetY = 6 * s; }
  rr(ctx, x, y, w, h, h / 2);
  ctx.fillStyle = key === 'heritage' ? C.deep : light ? '#fff' : 'rgba(5,14,9,.62)';
  ctx.fill();
  ctx.shadowColor = 'transparent';
  if (!light) { ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 1.5 * s; ctx.stroke(); }
  ctx.textAlign = 'left';
  ctx.font = f(800, 32 * s); ctx.fillStyle = key === 'minimal' ? C.green : C.gold; ctx.fillText(big, x + 22 * s, y + h * 0.7);
  ctx.font = f(600, 22 * s); ctx.fillStyle = key === 'minimal' ? C.mute : 'rgba(255,255,255,.8)'; ctx.fillText(rest, x + 22 * s + bw, y + h * 0.68);
  ctx.restore();
}

/* =================================================================== */
/* 5. Statement - flag background, glass cards, numbered quotes          */
/*    (Alexandria). Drawn on a 1080 x 1350 grid, scaled to fit the size;  */
/*    the background and the bottom band always fill the full width.      */
/* =================================================================== */

const RX = '"Alexandria", "Cairo", "Segoe UI", Tahoma, sans-serif';
const fr = (weight, px) => `${weight} ${Math.round(px)}px ${RX}`;
// Stretched joins (kashida) as in «حـركـة أمـل»: a tatweel after every letter
// that joins the next one. `n` tatweels each, for the thin display words.
const JOINS_NEXT = /[بتثجحخسشصضطظعغفقكلمنهيئىـ]/;
const LETTER = /[\u0621-\u064A]/;
function kashida(text, n = 1) {
  const t = String(text || '');
  let out = '';
  for (let i = 0; i < t.length; i++) {
    out += t[i];
    const next = t[i + 1] || '';
    // never between lam and alef, which form the «لا» ligature
    if (JOINS_NEXT.test(t[i]) && LETTER.test(next) && !(t[i] === 'ل' && /[اأإآ]/.test(next))) out += 'ـ'.repeat(n);
  }
  return out;
}
// Letter spacing for the thin lines (ignored where the browser lacks it).
function spaced(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = `${Math.round(px)}px`; }
const ST = { red: '#df564d' }; // used when the post has no type colour
const ST_SOURCE = 'جمعية الرسالة للإسعاف الصحي - بئر حسن';
// Every colour of the statement design comes from the mission type colour.
const hexRgb = (hex) => { const n = parseInt(hex.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mixRgb = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = (c, a = 1) => `rgba(${c[0]},${c[1]},${c[2]},${a})`;
function stTheme(o) {
  const hex = /^#[0-9a-f]{6}$/i.test(o.typeColor || '') ? o.typeColor : ST.red;
  const a = hexRgb(hex);
  return {
    hex, a,
    accent: (al = 1) => css(a, al),
    deep: css(mixRgb(a, [0, 0, 0], 0.9)),
    deepRgb: mixRgb(a, [0, 0, 0], 0.9),
    cardTop: (al) => css(mixRgb(a, [0, 0, 0], 0.83), al),
    cardBottom: (al) => css(mixRgb(a, [0, 0, 0], 0.92), al),
    light: css(mixRgb(a, [255, 255, 255], 0.9)),
    lightLine: css(mixRgb(a, [255, 255, 255], 0.25)),
    lightLabel: css(mixRgb(a, [150, 150, 150], 0.6)),
    lightText: css(mixRgb(a, [0, 0, 0], 0.75)),
    on: onAccent(hex),
  };
}
let statementBg = null;
let statementBgLoad = null;
let statementEmblem = null;
// The flag photo behind the statement design (client/public/designs).
export function loadStatementAssets() {
  if (!statementBgLoad) {
    statementBgLoad = new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { statementBg = img; resolve(); };
      img.onerror = () => resolve();
      img.src = '/designs/statement-bg.jpg';
    }).then(() => new Promise((resolve) => {
      // The team's emblem, cut out with a white outline (client/public/designs).
      const img = new Image();
      img.onload = () => { statementEmblem = img; resolve(); };
      img.onerror = () => resolve();
      img.src = '/designs/statement-logo.png';
    }));
  }
  return statementBgLoad;
}

function fitWrapR(ctx, text, weight, px, minPx, maxW, maxLines) {
  let size = px;
  for (;;) {
    ctx.font = fr(weight, size);
    const all = wrap(ctx, text, maxW, 99);
    if (all.length <= maxLines || size <= minPx) return { size, lines: wrap(ctx, text, maxW, maxLines) };
    size -= 2;
  }
}

// The post's photo (the flag when there is none) across the top, fading
// into a deep shade of the mission type colour. The cover keeps it sharp,
// the other images blur it and tint it.
function statementBackdrop(ctx, W, H, mode, o, th) {
  const base = mode === 'cover' ? css(mixRgb(th.a, [0, 0, 0], 0.95)) : th.deep;
  ctx.fillStyle = base; ctx.fillRect(0, 0, W, H);
  const bgH = mode === 'cover' ? Math.min(H * 0.64, W * 0.8) : H * 0.8;
  const img = o.bg || statementBg;
  if (img) {
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, W, bgH); ctx.clip();
    if (mode === 'cover' && o.bg) {
      ctx.filter = 'brightness(.85)';
      photoIn(ctx, { ...o, photo: o.bg }, 0, 0, W, bgH);
    } else {
      const k = Math.max(W / img.width, bgH / img.height);
      const dw = img.width * k, dh = img.height * k;
      if (mode !== 'cover') ctx.filter = 'blur(16px) brightness(.72) saturate(1.1)';
      ctx.drawImage(img, (W - dw) / 2, (bgH - dh) / 2, dw, dh);
    }
    ctx.filter = 'none';
    ctx.restore();
    ctx.fillStyle = th.accent(mode === 'cover' ? 0.12 : 0.28); ctx.fillRect(0, 0, W, bgH);
  }
  const from = mode === 'cover' ? 0.5 : 0.55;
  const g = ctx.createLinearGradient(0, bgH * from, 0, bgH);
  g.addColorStop(0, css(mode === 'cover' ? mixRgb(th.a, [0, 0, 0], 0.95) : th.deepRgb, 0));
  g.addColorStop(1, base);
  ctx.fillStyle = g; ctx.fillRect(0, bgH * from - 1, W, bgH * (1 - from) + 2);
}

// Bottom band: "المصدر: …" over a fine diamond lattice.
function statementBand(ctx, W, H, s, th, label, value) {
  const bh = 110 * s, y = H - bh;
  ctx.fillStyle = th.light; ctx.fillRect(0, y, W, bh);
  ctx.save();
  ctx.beginPath(); ctx.rect(0, y, W, bh); ctx.clip();
  ctx.strokeStyle = th.accent(0.16);
  ctx.lineWidth = 1.2 * s;
  const step = 46 * s;
  for (let x = -bh; x < W + bh; x += step) {
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + bh, H); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x + bh, y); ctx.lineTo(x, H); ctx.stroke();
  }
  ctx.restore();
  ctx.fillStyle = th.lightLine; ctx.fillRect(0, y, W, 3 * s);
  if (!value) return;
  ctx.font = fr(700, 27 * s);
  const vw = ctx.measureText(value).width;
  ctx.font = fr(300, 27 * s);
  const lw = ctx.measureText(label).width;
  const gap = label ? 12 * s : 0, total = vw + gap + lw, right = W / 2 + total / 2;
  ctx.textAlign = 'right';
  ctx.fillStyle = th.lightLabel; ctx.fillText(label, right, y + bh * 0.62);
  ctx.font = fr(700, 27 * s); ctx.fillStyle = th.lightText;
  ctx.fillText(value, right - lw - gap, y + bh * 0.62);
}

// Logo in a rounded glass square, with a fading rule under it.
// The emblem inside a rounded glass square with a thin light border, like
// the logo box of the reference statement posts. w x h is the square.
function drawEmblem(ctx, cx, top, w, h, s) {
  const e = statementEmblem, x = cx - w / 2, r = Math.min(w, h) * 0.2;
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,.35)'; ctx.shadowBlur = 22 * s; ctx.shadowOffsetY = 6 * s;
  rr(ctx, x, top, w, h, r); ctx.fillStyle = 'rgba(255,255,255,.16)'; ctx.fill();
  ctx.restore();
  const g = ctx.createLinearGradient(0, top, 0, top + h);
  g.addColorStop(0, 'rgba(255,255,255,.14)'); g.addColorStop(1, 'rgba(255,255,255,.04)');
  rr(ctx, x, top, w, h, r); ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2 * s; ctx.stroke();
  const pad = Math.min(w, h) * 0.07;
  const k = Math.min((w - pad * 2) / e.width, (h - pad * 2) / e.height), dw = e.width * k, dh = e.height * k;
  ctx.drawImage(e, cx - dw / 2, top + (h - dh) / 2, dw, dh);
}

function statementLogo(ctx, o, cx, top, s, rule) {
  const w = 112 * s, h = 118 * s, x = cx - w / 2;
  if (statementEmblem) {
    drawEmblem(ctx, cx, top - 4 * s, 126 * s, 126 * s, s);
  } else {
    rr(ctx, x, top, w, h, 20 * s); ctx.fillStyle = 'rgba(12,10,8,.5)'; ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.2)'; ctx.lineWidth = 1.5 * s; ctx.stroke();
    if (o.logo) {
      const k = Math.min((w - 26 * s) / o.logo.width, (h - 26 * s) / o.logo.height);
      ctx.drawImage(o.logo, cx - (o.logo.width * k) / 2, top + h / 2 - (o.logo.height * k) / 2, o.logo.width * k, o.logo.height * k);
    }
  }
  if (rule) {
    const y = top + h + 22 * s;
    const g = ctx.createLinearGradient(cx - 190 * s, 0, cx + 190 * s, 0);
    g.addColorStop(0, 'rgba(255,255,255,0)'); g.addColorStop(0.5, rule); g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g; ctx.fillRect(cx - 190 * s, y, 380 * s, 1.5 * s);
  }
}

const statementHeading = (o) => String(teamOf(o) || o.line3 || o.line1 || '').trim();
const statementKicker = (o) => String(o.kicker || 'صادر عن').trim();

// Pill + thin kicker + bold heading + one-line topic, right aligned.
function statementTitles(ctx, o, r, top, maxW, s, th) {
  let y = top;
  if (o.typeLabel) {
    ctx.font = fr(700, 25 * s);
    const t = clip(ctx, o.typeLabel, maxW * 0.7);
    const pw = ctx.measureText(t).width + 50 * s, ph = 46 * s;
    rr(ctx, r - pw, y, pw, ph, ph / 2);
    ctx.fillStyle = th.cardTop(0.4); ctx.fill();
    ctx.strokeStyle = th.accent(0.85); ctx.lineWidth = 1.8 * s; ctx.stroke();
    ctx.fillStyle = css(mixRgb(th.a, [255, 255, 255], 0.25)); ctx.textAlign = 'right'; ctx.fillText(t, r - 25 * s, y + ph * 0.68);
    y += ph + 20 * s;
  }
  ctx.textAlign = 'right';
  ctx.font = fr(200, 48 * s); ctx.fillStyle = '#efe9e2'; spaced(ctx, 3 * s);
  ctx.fillText(clip(ctx, statementKicker(o), maxW), r, y + 48 * s); y += 70 * s;
  spaced(ctx, 0);
  const head = fitWrapR(ctx, kashida(statementHeading(o)), 600, 74 * s, 28 * s, maxW, 1);
  ctx.font = fr(600, head.size); ctx.fillStyle = '#fff';
  ctx.fillText(head.lines[0] || '', r, y + head.size * 0.95); y += head.size * 1.15;
  if (o.title) {
    const t = fitWrapR(ctx, o.title, 300, 40 * s, 28 * s, maxW, 2);
    ctx.font = fr(300, t.size); ctx.fillStyle = '#f4efe9';
    y = drawLines(ctx, t.lines, r, y + t.size * 1.15, t.size * 1.4);
  }
  return y;
}

function statementCover(ctx, W, H, o) {
  const s = Math.min(W / 1080, H / 1350), ox = (W - 1080 * s) / 2, cx = W / 2;
  const Y = (v) => H * (v / 1350);
  const th = stTheme(o);
  ctx.direction = 'rtl';
  statementBackdrop(ctx, W, H, 'cover', { ...o, bg: o.bg || o.photo }, th);
  ctx.textAlign = 'center';
  // The post title is the big line; the team and the type sit under it.
  const big = String(o.title || statementHeading(o));
  const head = fitWrapR(ctx, big, 600, 100 * s, 58 * s, 1080 * s - 130 * s, 2);
  ctx.font = fr(600, head.size); ctx.fillStyle = '#fff';
  const hl = head.size * 1.2, hy = Y(800) - (head.lines.length - 1) * hl;
  drawLines(ctx, head.lines, cx, hy, hl);
  let y = Y(800) + 30 * s;
  ctx.fillStyle = th.accent(); ctx.fillRect(cx - 60 * s, y, 120 * s, 5 * s);
  y += 30 * s;
  if (o.typeLabel) {
    ctx.font = fr(200, 64 * s); ctx.fillStyle = '#f2f2f2';
    const thin = ctx.measureText(kashida(o.typeLabel, 3)).width < 900 * s ? kashida(o.typeLabel, 3) : o.typeLabel;
    ctx.fillText(clip(ctx, thin, 900 * s), cx, y + 58 * s); y += 84 * s;
  }
  if (o.title && statementHeading(o)) {
    ctx.font = fr(600, 36 * s); ctx.fillStyle = css(mixRgb(th.a, [255, 255, 255], 0.55));
    ctx.fillText(clip(ctx, kashida(statementHeading(o)), 900 * s), cx, y + 40 * s);
  }
  // logo box + date
  const lw = 92 * s, lh = 98 * s, ly = H - 172 * s;
  if (statementEmblem) drawEmblem(ctx, cx, ly - 12 * s, 120 * s, 120 * s, s);
  else {
    rr(ctx, cx - lw / 2, ly, lw, lh, 16 * s); ctx.fillStyle = '#000'; ctx.fill();
    ctx.strokeStyle = th.accent(0.9); ctx.lineWidth = 2.5 * s; ctx.stroke();
  }
  if (o.logo && !statementEmblem) {
    const k = Math.min((lw - 18 * s) / o.logo.width, (lh - 18 * s) / o.logo.height);
    ctx.drawImage(o.logo, cx - (o.logo.width * k) / 2, ly + lh / 2 - (o.logo.height * k) / 2, o.logo.width * k, o.logo.height * k);
  }
  if (o.dateLabel) {
    ctx.font = fr(400, 26 * s); ctx.fillStyle = '#cfcfcf'; ctx.textAlign = 'right';
    ctx.fillText(o.dateLabel, ox + 1000 * s, ly + lh * 0.62);
  }
}

// The glass card with its label; returns the content box below the label.
function statementCardBox(ctx, x, top, w, bottom, s, th, label) {
  rr(ctx, x, top, w, bottom - top, 32 * s);
  const g = ctx.createLinearGradient(0, top, 0, bottom);
  g.addColorStop(0, th.cardTop(0.88)); g.addColorStop(1, th.cardBottom(0.96));
  ctx.fillStyle = g; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.07)'; ctx.lineWidth = 1.5 * s; ctx.stroke();
  const r = x + w - 57 * s;
  ctx.font = fr(600, 34 * s);
  const t = clip(ctx, label, w - 160 * s);
  const lw = ctx.measureText(t).width + 56 * s, lh = 82 * s;
  rr(ctx, r - lw, top + 45 * s, lw, lh, 13 * s);
  ctx.fillStyle = th.hex; ctx.fill();
  ctx.fillStyle = th.on; ctx.textAlign = 'right';
  ctx.fillText(t, r - 28 * s, top + 45 * s + lh * 0.64);
  return { r, l: x + 57 * s, top: top + 45 * s + lh };
}

function statementFooter(ctx, box, bottom, s, th, text) {
  const y = bottom - 92 * s;
  ctx.fillStyle = th.accent(0.3);
  ctx.fillRect(box.l, y, box.r - box.l, 1.5 * s);
  const by = bottom - 44 * s;
  ctx.fillStyle = th.hex;
  ctx.beginPath(); ctx.arc(box.r - 4 * s, by - 9 * s, 6 * s, 0, Math.PI * 2); ctx.fill();
  ctx.font = fr(300, 24 * s); ctx.fillStyle = '#dcd5cf'; ctx.textAlign = 'right';
  ctx.fillText(clip(ctx, text || '', box.r - box.l - 30 * s), box.r - 22 * s, by);
  return y;
}

// The text inside the glass card: the same light 34px Alexandria with wide
// line spacing on the details image and the text slides, smaller only when
// it would not fit otherwise.
function statementText(ctx, text, box, footY, s) {
  if (!text) return;
  const room = footY - box.top - 40 * s, maxW = box.r - box.l;
  let size = 34 * s;
  for (;;) {
    ctx.font = fr(300, size);
    const n = wrap(ctx, text, maxW, 99).length + (String(text).match(/\n/g) || []).length * 0.4;
    if (n * size * 1.85 <= room || size <= 22 * s) break;
    size -= 1 * s;
  }
  const lh = size * 1.85, n = Math.max(1, Math.floor(room / lh));
  ctx.fillStyle = '#f6f1ec'; ctx.textAlign = 'right';
  drawLines(ctx, wrap(ctx, text, maxW, n), box.r, box.top + 40 * s + size * 1.2, lh, size * 0.6);
}

function statementCard(ctx, W, H, o) {
  const s = Math.min(W / 1080, H / 1350), ox = (W - 1080 * s) / 2, X = (v) => ox + v * s;
  const th = stTheme(o);
  ctx.direction = 'rtl';
  statementBackdrop(ctx, W, H, 'blur', { ...o, bg: o.bg || o.photo }, th);
  statementLogo(ctx, o, W / 2, 48 * s, s, th.accent(0.55));
  const bandTop = H - 110 * s;
  const titlesEnd = statementTitles(ctx, o, X(1000), 222 * s, 820 * s, s, th);
  // Same card as the text slides, so the details get the same text size.
  const top = Math.max(titlesEnd + 24 * s, 630 * s), bottom = bandTop - 35 * s;
  const box = statementCardBox(ctx, X(80), top, 920 * s, bottom, s, th, `${statementHeading(o)} :`);
  const footY = bottom - 92 * s;
  statementText(ctx, o.body, box, footY, s);
  statementFooter(ctx, box, bottom, s, th, o.dateLabel);
  statementBand(ctx, W, H, s, th, '', 'مركز الإمام علي الهادي (ع) التطوعي - بئر حسن');
}

// An extra photo: the photo across the whole image, the type colour fading
// up from the bottom, and the logo. Nothing else.
function statementPhoto(ctx, W, H, o, th, s) {
  photoIn(ctx, o, 0, 0, W, H);
  const g = ctx.createLinearGradient(0, H * 0.45, 0, H);
  g.addColorStop(0, th.accent(0)); g.addColorStop(0.5, th.accent(0.38)); g.addColorStop(1, css(mixRgb(th.a, [0, 0, 0], 0.55), 0.96));
  ctx.fillStyle = g; ctx.fillRect(0, H * 0.45, W, H * 0.55 + 1);
  const t = ctx.createLinearGradient(0, 0, 0, H * 0.2);
  t.addColorStop(0, css(th.deepRgb, 0.45)); t.addColorStop(1, css(th.deepRgb, 0));
  ctx.fillStyle = t; ctx.fillRect(0, 0, W, H * 0.2);
  ctx.fillStyle = th.hex; ctx.fillRect(0, H - 8 * s, W, 8 * s);
  statementLogo(ctx, o, W / 2, H - 250 * s, s, null);
  // The association's name under the logo.
  ctx.direction = 'rtl'; ctx.textAlign = 'center';
  ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 10 * s;
  ctx.font = fr(500, 32 * s); ctx.fillStyle = '#fff';
  ctx.fillText(clip(ctx, 'جمعية الرسالة للإسعاف الصحي - بئر حسن', W - 80 * s), W / 2, H - 72 * s);
  ctx.shadowColor = 'transparent'; ctx.shadowBlur = 0;
}

// A numbered slide: the quote box with its number, then either one
// paragraph of the text (o.quote) or one of the post's photos (o.photo).
function statementSlide(ctx, W, H, o) {
  const s = Math.min(W / 1080, H / 1350), ox = (W - 1080 * s) / 2, X = (v) => ox + v * s;
  const th = stTheme(o);
  ctx.direction = 'rtl';
  if (o.photo) { statementPhoto(ctx, W, H, o, th, s); return; }
  statementBackdrop(ctx, W, H, 'blur', o, th);
  statementLogo(ctx, o, W / 2, 48 * s, s, th.accent(0.55));
  const bandTop = H - 110 * s;
  // quote box
  const nx = X(110), ny = 230 * s, nw = 280 * s, nh = 340 * s;
  rr(ctx, nx, ny, nw, nh, 34 * s); ctx.fillStyle = th.cardTop(0.5); ctx.fill();
  ctx.strokeStyle = th.accent(0.55); ctx.lineWidth = 1.5 * s; ctx.stroke();
  ctx.textAlign = 'center'; ctx.fillStyle = th.hex; ctx.font = fr(700, 260 * s);
  ctx.fillText('\u201D', nx + nw / 2, ny + nh * 0.86);
  statementTitles(ctx, o, X(1000), 240 * s, 560 * s, s, th);
  const top = 630 * s, bottom = bandTop - 35 * s;
  const box = statementCardBox(ctx, X(80), top, 920 * s, bottom, s, th, `${statementHeading(o)} :`);
  const footY = bottom - 92 * s;
  if (o.photo) {
    const py = box.top + 30 * s, ph = footY - 30 * s - py;
    ctx.save(); rr(ctx, box.l, py, box.r - box.l + 0 * s, ph, 20 * s); ctx.clip(); photoIn(ctx, o, box.l, py, box.r - box.l, ph); ctx.restore();
  } else {
    statementText(ctx, o.quote, box, footY, s);
  }
  statementFooter(ctx, box, bottom, s, th, o.caption || o.dateLabel);
  statementBand(ctx, W, H, s, th, 'المصدر:', ST_SOURCE);
}

/* ------------------------------------------------------------------ registry */

// Every design gets its dates with English digits.
// Every design gets its dates with English digits, and the text under the
// title is always the details (there is no separate short summary).
const prep = (draw) => (ctx, W, H, o) => draw(ctx, W, H, { ...o, summary: o.body || '', dateLabel: latinDigits(o.dateLabel) });

export const DESIGNS = [
  { key: 'editorial', title: 'تحريري', text: 'صورة كاملة ولوح داكن مائل بحافة حمراء وعنوان كبير', swatch: ['#0c1f15', '#d62a2f'], cover: prep(editorialCover), card: prep(editorialCard) },
  { key: 'minimal', title: 'بسيط', text: 'خلفية ورقية هادئة وصورة بزوايا مستديرة وبطاقة تاريخ', swatch: ['#f5f4ef', '#1f8a3b'], cover: prep(minimalCover), card: prep(minimalCard) },
  { key: 'night', title: 'زجاجي ليلي', text: 'صورة بلون أخضر ولوح زجاجي ولمسات ذهبية', swatch: ['#123524', '#c9a45c'], cover: prep(nightCover), card: prep(nightCard) },
  { key: 'heritage', title: 'تراثي', text: 'زخرفة إسلامية وصورة داخل محراب وزخارف ذهبية', swatch: ['#f7f2e8', '#0d3b22'], cover: prep(heritageCover), card: prep(heritageCard) },
  { key: 'statement', title: 'بيان', text: 'صورة المنشور خلفيةً بلون نوع المهمة وبطاقات زجاجية وشرائح للنص', swatch: ['#170506', '#df564d'], cover: prep(statementCover), card: prep(statementCard), slide: prep(statementSlide), ownNumbers: true, noNumbers: true, quotes: true },
];
export const designByKey = (key) => DESIGNS.find((d) => d.key === key);

// Remembers the last design picked, per browser.
const STORE = 'risala.design';
export const savedDesign = () => {
  let key = '';
  try { key = localStorage.getItem(STORE) || ''; } catch { /* storage unavailable */ }
  return designByKey(key) ? key : 'classic';
};
export const saveDesign = (key) => { try { localStorage.setItem(STORE, key); } catch { /* private mode */ } };

// Font weights the designs use; load them before drawing.
export const loadDesignFonts = () => Promise.all([
  ...[400, 600, 700, 800].map((w) => document.fonts.load(`${w} 40px "Cairo"`, 'نشاط 05')),
  ...[200, 300, 400, 600, 700].map((w) => document.fonts.load(`${w} 40px "Alexandria"`, 'بيان 05')),
  loadStatementAssets(),
]);
