// The audience in front of him: rows of people cut from blue paper, seen from behind.
// cheer (0 to 1) puts their hands up, starting nearest to him. ovation() is the visitor's hand.
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const TAU = Math.PI * 2;
// back row to front row: head size and shoulder height (share of the window), colours, edge light
const ROWS = [
  { r: .0165, y: .205, top: '#2457e6', low: '#153db8', rim: '#8fb2ff' },
  { r: .0235, y: .15, top: '#1741bd', low: '#0d2a86', rim: '#5f8dff' },
  { r: .034, y: .088, top: '#0d2b85', low: '#071a58', rim: '#3f74ff' },
  { r: .049, y: .012, top: '#071a56', low: '#030a28', rim: '#2e63f2' },
];
const RED = { top: '#ff4a24', low: '#d9350f', rim: '#ffb39f' };

export function createCrowd(canvas, { reduced }) {
  const g = canvas.getContext('2d'); let W = 0, H = 0, V = 0, people = [], cheer = 0, clap = -9, you = false, on = false, raf = 0, now = 0;

  function layout() {
    const dpr = Math.min(devicePixelRatio || 1, 2); V = canvas.parentElement.clientHeight; W = canvas.clientWidth; H = canvas.clientHeight; if (!W || !H) return;
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
    people = []; const phone = W / V < .9, sink = phone ? .8 : 1, stage = phone ? .5 : .28, seat = phone ? .74 : .7;
    ROWS.forEach((row, k) => {
      const r = row.r * V, gap = r * 3.55, n = Math.ceil(W / gap) + 1, line = []; let x = -gap * (.2 + .5 * rnd());
      for (let i = 0; i <= n; i++, x += gap * (.9 + rnd() * .2)) {
        const q = rnd();
        line.push({ k, x, r: r * (.93 + rnd() * .14), y: H - row.y * sink * V + (rnd() - .5) * r * .7, head: Math.floor(rnd() * 6), side: rnd() < .5 ? -1 : 1, a: rnd(), b: rnd(),
          holds: q < .56 ? 'hand' : q < .74 && k < 3 ? 'phone' : q < .87 ? 'plane' : 'both', wait: Math.abs(x / W - stage) * .55 + rnd() * .3 });
      }
      if (k === 3) { const off = p => Math.abs(p.x / W - seat) + (p.x + p.r * 2.9 > W ? 9 : 0), me = line.reduce((a, b) => off(a) < off(b) ? a : b); me.you = true; me.head = 0; me.holds = 'hand'; me.side = 1; me.b = .6; me.a = .5; line.push(...line.splice(line.indexOf(me), 1)); } // drawn last, so nobody covers that hand
      people.push(line);
    });
    draw();
  }

  function head(p, r) {
    const y = -1.62 * r; g.beginPath();
    g.ellipse(0, y, .8 * r, 1.02 * r, 0, 0, TAU); g.fill();
    g.beginPath(); g.ellipse(-.82 * r, y + .12 * r, .13 * r, .24 * r, 0, 0, TAU); g.ellipse(.82 * r, y + .12 * r, .13 * r, .24 * r, 0, 0, TAU); g.fill();
    g.beginPath();
    if (p.head === 1) g.ellipse(.06 * r, y - 1.16 * r, .4 * r, .36 * r, 0, 0, TAU);                     // a bun
    else if (p.head === 2) { g.moveTo(-.9 * r, y - .2 * r); g.bezierCurveTo(-.95 * r, y - 1.35 * r, .95 * r, y - 1.35 * r, .9 * r, y - .2 * r); g.bezierCurveTo(1.15 * r, y + .8 * r, 1.02 * r, y + 1.5 * r, .86 * r, y + 1.95 * r); g.lineTo(-.86 * r, y + 1.95 * r); g.bezierCurveTo(-1.02 * r, y + 1.5 * r, -1.15 * r, y + .8 * r, -.9 * r, y - .2 * r); } // long hair
    else if (p.head === 3) for (let i = 0; i < 9; i++) { const a = Math.PI * (1.08 - i * .145) ; g.moveTo(Math.cos(a) * .78 * r + .34 * r, y - Math.sin(a) * .86 * r); g.arc(Math.cos(a) * .78 * r, y - Math.sin(a) * .86 * r, .34 * r, 0, TAU); } // curls
    else if (p.head === 4) { g.ellipse(0, y - .72 * r, .74 * r, .5 * r, -.08, 0, TAU); }                  // a quiff
    else if (p.head === 5) { g.ellipse(.1 * r, y - .78 * r, .2 * r, .2 * r, 0, 0, TAU); g.moveTo(0, y - .6 * r); g.bezierCurveTo(.9 * r, y - .7 * r, .72 * r, y + .9 * r, .3 * r, y + 2.1 * r); g.bezierCurveTo(-.1 * r, y + 1.4 * r, -.2 * r, y + .2 * r, 0, y - .6 * r); } // a ponytail
    g.fill();
  }

  function body(r) {
    g.beginPath(); g.moveTo(-2.1 * r, H); g.lineTo(-2.02 * r, 1.5 * r);
    g.bezierCurveTo(-1.98 * r, .5 * r, -1.55 * r, .12 * r, -.92 * r, -.06 * r); g.quadraticCurveTo(-.4 * r, -.22 * r, -.38 * r, -.9 * r);
    g.lineTo(.38 * r, -.9 * r); g.quadraticCurveTo(.4 * r, -.22 * r, .92 * r, -.06 * r); g.bezierCurveTo(1.55 * r, .12 * r, 1.98 * r, .5 * r, 2.02 * r, 1.5 * r); g.lineTo(2.1 * r, H); g.closePath(); g.fill();
  }

  function arm(p, r, side, u, sway, holds) {
    if (u < .01) return null;
    const out = (p.b * 7 % 1), ex = side * lerp(1.7, 2.1 + out * .55, u) * r, ey = lerp(2.2, -.75 + out * .25, u) * r, hx = side * lerp(1.5, 1.35 + p.a * 1.15, u) * r + sway * r, hy = lerp(3, -2.95 - p.b * .6, u) * r;
    g.lineCap = g.lineJoin = 'round';
    g.lineWidth = .74 * r; g.beginPath(); g.moveTo(side * 1.5 * r, .75 * r); g.lineTo(ex, ey); g.stroke();
    g.lineWidth = .5 * r; g.beginPath(); g.moveTo(ex, ey); g.lineTo(hx, hy); g.stroke();
    const tilt = Math.atan2(hx - ex, ey - hy); g.save(); g.translate(hx, hy); g.rotate(tilt + sway * .5);
    g.beginPath(); g.ellipse(0, -.2 * r, .34 * r, .42 * r, 0, 0, TAU); g.fill();
    if (holds === 'hand' || holds === 'both') {
      g.lineWidth = .17 * r; g.beginPath();
      for (let i = 0; i < 4; i++) { const a = (i - 1.5) * .2, l = (i === 0 || i === 3 ? .92 : 1.1) * r; g.moveTo(Math.sin(a) * .35 * r, -.35 * r); g.lineTo(Math.sin(a) * l, -Math.cos(a) * l); }
      g.moveTo(-side * .2 * r, -.05 * r); g.lineTo(-side * .62 * r, -.42 * r); g.stroke();
    }
    g.restore(); return [hx, hy, tilt + sway * .5];
  }

  function prop(p, r, at) {          // what they are holding, drawn once over the silhouette
    g.save(); g.translate(at[0], at[1]); g.rotate(at[2] * .4);
    if (p.holds === 'phone') {
      g.fillStyle = '#04103c'; g.beginPath(); g.roundRect(-.5 * r, -1.35 * r, r, 1.75 * r, .16 * r); g.fill();
      g.fillStyle = '#dce8ff'; g.beginPath(); g.roundRect(-.41 * r, -1.24 * r, .82 * r, 1.52 * r, .08 * r); g.fill();
      g.fillStyle = '#1450ff'; g.beginPath(); g.ellipse(-.06 * r, .2 * r, .26 * r, .42 * r, 0, Math.PI, TAU); g.fill(); g.beginPath(); g.arc(-.06 * r, -.42 * r, .17 * r, 0, TAU); g.fill(); g.strokeStyle = '#1450ff'; g.lineWidth = .1 * r; g.beginPath(); g.moveTo(.12 * r, .08 * r); g.lineTo(.26 * r, -.55 * r); g.stroke();
    } else if (p.holds === 'plane') {
      const s = r * (p.k === 3 ? .88 : 1.15), d = p.side; g.translate(0, -.45 * r); g.rotate(-.35 * d); g.scale(d, 1);
      g.fillStyle = '#fff'; g.beginPath(); g.moveTo(1.35 * s, -.35 * s); g.lineTo(-.8 * s, -.55 * s); g.lineTo(-.35 * s, -.02 * s); g.fill();
      g.fillStyle = '#a9c3ff'; g.beginPath(); g.moveTo(1.35 * s, -.35 * s); g.lineTo(-.35 * s, -.02 * s); g.lineTo(-.28 * s, .5 * s); g.fill();
      g.fillStyle = '#dfe9ff'; g.beginPath(); g.moveTo(1.35 * s, -.35 * s); g.lineTo(-.05 * s, .12 * s); g.lineTo(.3 * s, .38 * s); g.fill();
    }
    g.restore();
  }

  function draw() {
    if (!W) return; g.clearRect(0, 0, W, H);
    people.forEach((line, k) => {
      const row = ROWS[k], base = H - row.y * V, paint = c => { const f = g.createLinearGradient(0, base - row.r * V * 3, 0, base + row.r * V * 4.5); f.addColorStop(0, c.top); f.addColorStop(1, c.low); return f; };
      const fill = paint(row), red = paint(RED);
      for (const p of line) {
        const c = p.you && you ? RED : row, r = p.r, t = now + p.a * 9; let u = clamp((cheer * 1.35 - p.wait) / .3); if (p.you) u = you ? clamp((now - clap) / .35) : 0; if (reduced) u = u > .5 ? 1 : 0;
        u = u < 1 ? 1 - (1 - u) ** 3 * (1 - u * .6) : 1;
        const party = Math.exp(-Math.max(0, now - clap) * .55) * (now > clap ? 1 : 0), jump = reduced ? 0 : Math.abs(Math.sin(t * (4.6 + p.b))) * r * (.1 * u + .62 * party) + u * r * .3;
        const sway = reduced ? 0 : Math.sin(t * (1.5 + p.b * .8)) * (.1 + .16 * u), lean = reduced ? 0 : Math.sin(t * .8) * .018;
        g.save(); g.translate(p.x, p.y - jump); g.rotate(lean); let hands = [];
        for (const [paintWith, dy] of [[c.rim, -Math.max(1.1, r * .055)], [c === RED ? red : fill, 0]]) {
          g.save(); g.translate(0, dy); g.fillStyle = g.strokeStyle = paintWith;
          // the gradient is fixed to the row, so undo this person's own position
          hands = [arm(p, r, p.side, u, sway, p.holds)]; if (p.holds === 'both') arm(p, r, -p.side, u, -sway, 'both');
          body(r); head(p, r); g.restore();
        }
        if (hands[0] && (p.holds === 'phone' || p.holds === 'plane')) prop(p, r, hands[0]);
        g.restore();
      }
    });
  }

  function loop(ms) { if (!on) return; now = ms / 1000; draw(); raf = requestAnimationFrame(loop); }
  new IntersectionObserver(([e]) => { const was = on; on = e.isIntersecting && !reduced; if (on && !was) raf = requestAnimationFrame(loop); else if (!on) cancelAnimationFrame(raf); }).observe(canvas);
  new ResizeObserver(layout).observe(canvas); layout();
  return {
    set cheer(v) { if (v === cheer) return; cheer = v; if (reduced) draw(); },
    ovation() { you = true; cheer = 1; now = performance.now() / 1000; clap = reduced ? now - 9 : now; draw(); },
  };
}
