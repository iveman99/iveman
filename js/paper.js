// The sheet of paper: its fold geometry and what is drawn on it.
//
// Every crease of a classic paper dart passes through the nose, so the sheet can
// be cut into wedges that all share the nose as a corner. Each fold is then one
// rotation of the wedges that lie outside its crease.
import { BufferGeometry, BufferAttribute, DynamicDrawUsage, CanvasTexture, LinearMipmapLinearFilter, LinearFilter } from '../vendor/three.min.js';

const H = 2.83;                 // sheet height; the width is 2 (A4 proportions)
const RAD = Math.PI / 180;
const WING = 9;                 // angle of the wing crease from the centre line
const KEEL = 78 * RAD;          // how far each half folds up around the centre
const CORNER = Math.atan(1 / H) / RAD;
const LAYER = 0.006;            // gap between stacked layers, avoids flicker

// [from, to, flap, wing] in degrees from the centre line of the flat sheet.
// flap 0: base, 1: outer base, 2: corner (outer), 3: corner (inner)
const WEDGES = [
  [0, WING, 0, false], [WING, CORNER, 0, true], [CORNER, 22.5, 0, true],
  [22.5, 45 - WING, 1, true], [45 - WING, 45, 1, false],
  [45, 45 + WING, 2, false], [45 + WING, 67.5, 2, true],
  [67.5, 90 - WING, 3, true], [90 - WING, 90, 3, false],
];
const NR = 10, NA = 3;

const clamp01 = v => Math.min(1, Math.max(0, v));
const ease = v => { v = clamp01(v); return v * v * (3 - 2 * v); };

// Rotate p around an axis through the nose that points down the sheet at `deg`.
function spin(p, deg, angle) {
  const ax = Math.sin(deg * RAD), ay = -Math.cos(deg * RAD);
  const c = Math.cos(angle), s = Math.sin(angle), k = (ax * p[0] + ay * p[1]) * (1 - c);
  const x = p[0] * c + ay * p[2] * s + ax * k;
  const y = p[1] * c - ax * p[2] * s + ay * k;
  const z = p[2] * c + (ax * p[1] - ay * p[0]) * s;
  p[0] = x; p[1] = y; p[2] = z;
}

export function createPaperGeometry() {
  const flat = [], uv = [], index = [], info = [];
  for (const side of [1, -1]) {
    for (const [a, b, flap, wing] of WEDGES) {
      const base = flat.length / 2;
      for (let i = 0; i <= NA; i++) {
        const t = (a + (b - a) * i / NA) * RAD;
        const reach = t <= CORNER * RAD + 1e-6 ? H / Math.cos(t) : 1 / Math.sin(t);
        for (let j = 0; j <= NR; j++) {
          const r = reach * j / NR, x = Math.sin(t) * r, y = -Math.cos(t) * r;
          flat.push(x, y);
          uv.push(0.5 + side * x / 2, 1 + y / H);
          info.push(side, flap, wing ? 1 : 0);
        }
      }
      for (let i = 0; i < NA; i++) for (let j = 0; j < NR; j++) {
        const p = base + i * (NR + 1) + j, q = p + NR + 1;
        if (side > 0) index.push(p, p + 1, q + 1, p, q + 1, q);
        else index.push(p, q + 1, p + 1, p, q, q + 1);
      }
    }
  }
  const n = flat.length / 2;
  const geo = new BufferGeometry();
  const pos = new BufferAttribute(new Float32Array(n * 3), 3);
  pos.setUsage(DynamicDrawUsage);
  geo.setAttribute('position', pos);
  geo.setAttribute('normal', new BufferAttribute(new Float32Array(n * 3), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  geo.setIndex(index);

  const p = [0, 0, 0];
  // fold runs from 0 (flat sheet) to 4 (finished plane)
  function setFold(fold, time) {
    const f1 = ease(fold), f2 = ease(fold - 1), f3 = ease(fold - 2), f4 = ease(fold - 3);
    const loose = 1 - f1;
    const out = pos.array;
    for (let i = 0; i < n; i++) {
      const x = flat[i * 2], y = flat[i * 2 + 1];
      const side = info[i * 3], flap = info[i * 3 + 1], wing = info[i * 3 + 2];
      p[0] = x; p[1] = y;
      p[2] = loose * (0.05 * Math.sin(side * x * 2.1 + time * 0.9) + 0.05 * Math.sin(y * 1.7 - time * 0.7) * x + 0.07 * x * x);
      if (flap >= 2) { spin(p, 45, Math.PI * f1); p[2] += LAYER * f1; }
      if (flap === 1 || flap === 2) { spin(p, 22.5, Math.PI * f2); p[2] += LAYER * 3 * f2; }
      if (f4 > 0 && wing) spin(p, WING, -(KEEL - 7 * RAD) * f4);
      if (f3 > 0) spin(p, 0, KEEL * f3);
      out[i * 3] = p[0] * side;
      out[i * 3 + 1] = p[1] + H / 2;
      out[i * 3 + 2] = p[2];
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  setFold(0, 0);
  return { geo, setFold };
}

// ---------------------------------------------------------------- drawings

const INK = '#0b2bb8', PENCIL = '#f0431f', HAND = '"Reenie Beanie", cursive';

function rough(ctx, pts, close) {
  // A slightly unsteady line, drawn twice, the way a pen goes over a sketch.
  for (let pass = 0; pass < 2; pass++) {
    ctx.beginPath();
    const all = close ? [...pts, pts[0]] : pts;
    all.forEach(([x, y], i) => {
      const j = Math.sin(x * 12.9 + y * 78.2 + pass * 31) * 2.6, k = Math.cos(x * 39.3 + y * 11.1 + pass * 17) * 2.6;
      if (!i) return ctx.moveTo(x + j, y + k);
      const [px, py] = all[i - 1];
      ctx.quadraticCurveTo((px + x) / 2 + k * 1.6, (py + y) / 2 + j * 1.6, x + j, y + k);
    });
    ctx.stroke();
  }
}
const box = (ctx, x, y, w, h) => rough(ctx, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], true);
function arrow(ctx, x1, y1, x2, y2) {
  rough(ctx, [[x1, y1], [(x1 + x2) / 2, (y1 + y2) / 2 - 8], [x2, y2]]);
  const a = Math.atan2(y2 - y1, x2 - x1);
  rough(ctx, [[x2 - 22 * Math.cos(a - .5), y2 - 22 * Math.sin(a - .5)], [x2, y2], [x2 - 22 * Math.cos(a + .5), y2 - 22 * Math.sin(a + .5)]]);
}

function ground(ctx, W, HT) {
  ctx.fillStyle = '#ffffff'; ctx.fillRect(0, 0, W, HT);
  ctx.strokeStyle = 'rgba(20,80,255,.13)'; ctx.lineWidth = 1.5;
  for (let x = 0; x <= W; x += 32) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, HT); ctx.stroke(); }
  for (let y = 0; y <= HT; y += 32) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }
}

function creases(ctx, W, HT) {
  ctx.strokeStyle = 'rgba(20,80,255,.5)'; ctx.lineWidth = 5; ctx.strokeRect(1, 1, W - 2, HT - 2);
  // The fold lines, dashed as on an origami diagram.
  ctx.save();
  ctx.setLineDash([14, 12]); ctx.lineWidth = 2.5; ctx.strokeStyle = 'rgba(20,80,255,.38)';
  const u = W / 2;
  for (const deg of [0, 22.5, 45, -22.5, -45]) {
    const t = Math.abs(deg) * RAD, r = Math.abs(deg) <= CORNER ? H / Math.cos(t) : 1 / Math.sin(t);
    ctx.beginPath(); ctx.moveTo(u, 0);
    ctx.lineTo(u + Math.sign(deg) * Math.sin(t) * r * u, Math.cos(t) * r * u); ctx.stroke();
  }
  ctx.restore();
}

// Small sketches for the three kinds of visitor.
function head(ctx, W, title) {
  ctx.lineCap = ctx.lineJoin = 'round'; ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.textAlign = 'center';
  ctx.font = `230px ${HAND}`; ctx.fillText(title, W / 2, 560);
  ctx.lineWidth = 6; rough(ctx, [[250, 604], [500, 590], [780, 606]]); ctx.lineWidth = 4;
}
const say = (ctx, t, x, y, size, color = INK, align = 'center') => { ctx.fillStyle = color; ctx.textAlign = align; ctx.font = `${size}px ${HAND}`; ctx.fillText(t, x, y); };
const person = (ctx, x, y) => {
  ctx.beginPath(); ctx.ellipse(x, y, 26, 28, .1, 0, 7); ctx.stroke();
  rough(ctx, [[x, y + 30], [x, y + 100]]); rough(ctx, [[x - 40, y + 60], [x, y + 46], [x + 40, y + 60]]); rough(ctx, [[x - 30, y + 150], [x, y + 100], [x + 30, y + 150]]);
};
function drawFounder(ctx, W) { // a rocket of three steps: sketch, first version, first customer
  head(ctx, W, 'What if?');
  box(ctx, 120, 900, 210, 120); box(ctx, 400, 800, 210, 220); box(ctx, 680, 690, 210, 330);
  say(ctx, 'sketch', 225, 980, 78); say(ctx, 'first', 505, 900, 78); say(ctx, 'version', 505, 966, 78);
  person(ctx, 785, 740); say(ctx, 'customer!', 785, 985, 72);
  ctx.strokeStyle = PENCIL; arrow(ctx, 250, 850, 410, 740); arrow(ctx, 530, 748, 672, 654); ctx.strokeStyle = INK;
  say(ctx, 'one person owns all of it', W / 2, 1140, 82, PENCIL); say(ctx, 'launch, listen, repeat', 120, 1310, 70, INK, 'left');
}
function drawTeam(ctx, W) { // a request, a gate, a reviewer
  head(ctx, W, 'What if?');
  box(ctx, 110, 760, 190, 130); say(ctx, 'change', 205, 846, 76); arrow(ctx, 320, 826, 420, 826);
  rough(ctx, [[440, 730], [600, 730], [600, 830], [520, 920], [440, 830]], true); rough(ctx, [[480, 815], [512, 850], [566, 780]]);
  arrow(ctx, 622, 826, 720, 826); person(ctx, 820, 750);
  say(ctx, '100 tests', 520, 1000, 78); say(ctx, 'sleeps at night', 820, 1000, 62);
  say(ctx, 'who can break this?', W / 2, 1140, 88, PENCIL); say(ctx, 'write down why', 120, 1310, 74, INK, 'left');
}
function drawBusiness(ctx, W) { // paperwork going in, one page coming out
  head(ctx, W, 'What if?');
  for (let i = 0; i < 5; i++) box(ctx, 110 + (i % 2) * 14, 900 - i * 40, 190, 34);
  say(ctx, 'paperwork', 212, 1010, 70); arrow(ctx, 330, 830, 430, 830);
  ctx.beginPath(); ctx.ellipse(530, 830, 74, 74, 0, 0, 7); ctx.stroke(); rough(ctx, [[530, 780], [530, 832], [568, 850]]); say(ctx, 'minutes', 530, 980, 70);
  arrow(ctx, 626, 830, 726, 830); box(ctx, 760, 740, 140, 180); rough(ctx, [[785, 830], [818, 868], [876, 786]]); say(ctx, 'done', 830, 1000, 78);
  say(ctx, 'what costs you Fridays?', W / 2, 1140, 88, PENCIL); say(ctx, 'start with one form', 120, 1310, 74, INK, 'left');
}
function drawIdea(ctx, W, HT) {
  ground(ctx, W, HT); creases(ctx, W, HT);
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineWidth = 5;
  ctx.textAlign = 'center';
  ctx.font = `230px ${HAND}`; ctx.fillText('What if?', W / 2, 560);
  ctx.lineWidth = 6; rough(ctx, [[250, 604], [500, 590], [780, 606]]);
  ctx.lineWidth = 4;
  // a pile of documents, a question, an answer on a phone
  box(ctx, 110, 760, 130, 170); box(ctx, 132, 738, 130, 170);
  for (let i = 0; i < 4; i++) rough(ctx, [[154, 778 + i * 30], [236 - (i % 2) * 24, 778 + i * 30]]);
  arrow(ctx, 290, 840, 400, 840);
  ctx.beginPath(); ctx.ellipse(500, 838, 82, 70, .1, 0, 7); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(502, 840, 86, 66, -.1, 0, 7); ctx.stroke();
  ctx.font = `120px ${HAND}`; ctx.fillText('AI', 500, 874);
  arrow(ctx, 602, 840, 706, 840);
  box(ctx, 740, 700, 160, 280); rough(ctx, [[790, 722], [850, 722]]);
  box(ctx, 762, 752, 90, 44); box(ctx, 790, 816, 90, 60); rough(ctx, [[762, 930], [878, 930]]);
  ctx.font = `64px ${HAND}`;
  ctx.fillText('docs nobody reads', 200, 1010); ctx.fillText('an answer', 822, 1046);
  // notes in red pencil
  ctx.fillStyle = PENCIL; ctx.strokeStyle = PENCIL; ctx.textAlign = 'left';
  ctx.font = `74px ${HAND}`; ctx.fillText('who can see what?', 300, 1128);
  arrow(ctx, 470, 1070, 492, 930);
  ctx.font = `110px ${HAND}`; ctx.fillText('+1', 850, 1310);
  ctx.beginPath(); ctx.ellipse(888, 1278, 74, 60, -.15, 0, 7); ctx.stroke();
  ctx.fillStyle = INK; ctx.font = `70px ${HAND}`; ctx.fillText(matchMedia('(hover: hover)').matches ? 'go on, draw on me' : 'ship it, then improve it', 120, 1310);
}

function drawNote(ctx, W, HT, text) {
  ground(ctx, W, HT); creases(ctx, W, HT);
  ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineWidth = 6; ctx.lineCap = 'round';
  ctx.font = `170px ${HAND}`; ctx.fillText('What if', 90, 470);
  const words = (text || 'your idea goes here').replace(/\s+/g, ' ').trim().split(' ');
  ctx.globalAlpha = text ? 1 : .3;
  // shrink the handwriting until the whole idea fits on the sheet
  for (let size = 120; size >= 34; size -= 6) {
    ctx.font = `${size}px ${HAND}`;
    const lines = []; let line = '';
    for (let w of words) {
      while (ctx.measureText(w).width > W - 180) { // a very long word: break it
        let n = w.length; while (ctx.measureText(w.slice(0, n)).width > W - 180) n--;
        if (line) { lines.push(line); line = ''; }
        lines.push(w.slice(0, n)); w = w.slice(n);
      }
      const next = line ? line + ' ' + w : w;
      if (ctx.measureText(next).width > W - 180) { lines.push(line); line = w; } else line = next;
    }
    lines.push(line);
    const step = size * .92;
    if (560 + lines.length * step < HT - 60 || size < 40) {
      lines.forEach((l, i) => ctx.fillText(l, 90, 590 + i * step)); break;
    }
  }
  ctx.globalAlpha = 1;
}

export function createPaperTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1024; canvas.height = Math.round(512 * H);
  const ctx = canvas.getContext('2d');
  const tex = new CanvasTexture(canvas);
  tex.minFilter = LinearMipmapLinearFilter; tex.magFilter = LinearFilter; tex.anisotropy = 8;
  let key = null, last = null; const strokes = [];
  const ink = ([a, b]) => { ctx.strokeStyle = PENCIL; ctx.lineWidth = 9; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(a[0] * canvas.width, (1 - a[1]) * canvas.height); ctx.lineTo(b[0] * canvas.width, (1 - b[1]) * canvas.height); ctx.stroke(); };
  return {
    tex,
    stroke(a, b) { if (strokes.length < 4000) strokes.push([a, b]); ink([a, b]); tex.needsUpdate = true; },
    show(kind, text = '') {
      const k = kind + '|' + text; if (k === key) return; key = k; last = [kind, text];
      const W = canvas.width, HT = canvas.height, draw = { founder: drawFounder, team: drawTeam, business: drawBusiness }[kind];
      if (kind === 'idea') drawIdea(ctx, W, HT);
      else if (draw) { ground(ctx, W, HT); creases(ctx, W, HT); draw(ctx, W); }
      else drawNote(ctx, W, HT, text);
      if (kind !== 'note' && text) { ctx.save(); ctx.translate(W / 2, 330); ctx.rotate(-.03); say(ctx, 'for ' + text, 0, 0, Math.min(120, 1500 / (text.length + 4)), PENCIL); ctx.restore(); }
      if (kind !== 'note') strokes.forEach(ink);
      tex.needsUpdate = true;
    },
    redraw() { key = null; if (last) this.show(...last); },
  };
}
