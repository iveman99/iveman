// 706 sheets of paper, one for every book in the BookSense model. They leave the plane at
// launch and rebuild themselves into whatever each section is about.
//
// Any element with data-form="name" is a place the swarm can fill. The element nearest the
// middle of the window wins; every sheet then flies to its new place at its own pace.
import {
  InstancedBufferGeometry, InstancedBufferAttribute, BufferGeometry, BufferAttribute, Mesh, LineSegments,
  ShaderMaterial, DoubleSide, DynamicDrawUsage, Vector3,
} from '../vendor/three.min.js';

export const N = 706;
const HH = Math.tan(15 * Math.PI / 180) * 12;   // half the visible height at z = 0
const TAU = Math.PI * 2;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;

const VERT = `
attribute vec3 iP; attribute vec3 iR; attribute vec3 iS; attribute vec4 iC;
varying vec4 vC; varying vec2 vU; varying float vL; varying float vD; varying float vB;
mat3 rot(vec3 r){ vec3 c=cos(r), s=sin(r);
  return mat3(c.z,s.z,0.,-s.z,c.z,0.,0.,0.,1.)*mat3(c.y,0.,-s.y,0.,1.,0.,s.y,0.,c.y)*mat3(1.,0.,0.,0.,c.x,s.x,0.,-s.x,c.x); }
void main(){
  vec3 p=position; float nose=p.y*.5+.5;
  p.x*=mix(1.,1.-nose*.98,iS.z);                       // rectangle to dart
  p.z=mix(p.x*p.x*.14,abs(p.x)*.42*(1.-nose),iS.z);    // a slight curl, or raised wings
  vec3 n=normalize(vec3(mix(-p.x*.28,-sign(p.x+.001)*.4,iS.z),0.,1.));
  p*=vec3(iS.x,iS.y,iS.x); mat3 m=rot(iR); p=m*p+iP; n=m*n;
  vec4 v=modelViewMatrix*vec4(p,1.); gl_Position=projectionMatrix*v;
  vec3 e=normalize(-v.xyz); vL=dot(n,normalize(vec3(-.4,.75,.7)))*sign(dot(n,e)); vD=-v.z; vC=iC; vU=position.xy*.5+.5; vB=smoothstep(.1,.16,iS.x)*(1.-iS.z);
}`;
const FRAG = `precision highp float; varying vec4 vC; varying vec2 vU; varying float vL; varying float vD; varying float vB; uniform vec3 uSky;
void main(){
  vec3 c=vC.rgb*mix(.62,1.06,smoothstep(-.3,.9,vL));
  // big sheets are documents: a heading and lines of text
  float ln=step(.12,vU.x)*step(vU.x,.62+.26*fract(sin(floor(vU.y*11.)*7.3)*43.))*step(.5,fract(vU.y*11.))*step(.1,vU.y)*step(vU.y,.72);
  ln=max(ln,step(.12,vU.x)*step(vU.x,.6)*step(.8,vU.y)*step(vU.y,.88)*1.5);
  if(gl_FrontFacing) c=mix(c,vec3(.08,.3,.95),clamp(ln*vB*.55,0.,1.));
  if(!gl_FrontFacing) c=mix(c,vec3(.16,.40,1.),.62);
  if(vC.a<-.5) { gl_FragColor=vec4(vC.rgb*mix(.86,1.1,smoothstep(-.2,.8,vL)),1.); return; }
  float far=smoothstep(12.,26.,vD)*.75;
  gl_FragColor=vec4(mix(c,uSky,clamp(vC.a+far,0.,.96)),1.);
}`;

const WHITE = [1, 1, 1], ICE = [.74, .84, 1], COBALT = [.24, .5, 1], RED = [1, .32, .16], SUN = [1, .72, .36], HOT = [1, .2, .06];
export const DEPTS = [8, 8, 10, 7, 9];           // PDFs in HR, Finance, IT, Legal, Operations
const deptOf = [], placeOf = []; DEPTS.forEach((n, d) => { for (let j = 0; j < n; j++) { deptOf.push(d); placeOf.push(j); } });

// Points spread evenly over the shape of some text, in a box from -1 to 1 wide.
function lettering(lines, family, weight, stretch) {
  const W = 1400, L = 300, c = document.createElement('canvas'); c.width = W; c.height = L * lines.length;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.textAlign = 'center'; g.textBaseline = 'middle'; try { g.fontStretch = stretch; } catch {}
  let size = 300; g.font = `${weight} ${size}px ${family}`;
  const widest = Math.max(...lines.map(l => g.measureText(l).width)); size = Math.min(330, size * (W - 30) / widest); g.font = `${weight} ${size}px ${family}`;
  lines.forEach((l, i) => g.fillText(l, W / 2, L * (i + .53)));
  const d = g.getImageData(0, 0, W, c.height).data; let area = 0;
  for (let i = 3; i < d.length; i += 4) if (d[i] > 128) area++;
  let step = Math.sqrt(area / N) * 1.04, pts;
  do {
    pts = []; let r = 0;
    for (let y = step / 2; y < c.height; y += step, r++) for (let x = step / 2 + (r % 2) * step / 2; x < W; x += step) if (d[((y | 0) * W + (x | 0)) * 4 + 3] > 128) pts.push([x / W * 2 - 1, (c.height / 2 - y) / W * 2]);
    step *= .975;
  } while (pts.length < N && step > 4);
  const out = []; for (let i = 0; i < N; i++) out.push(pts[Math.floor(i * pts.length / N)] || [0, 0]);
  for (let i = N - 1; i > 0; i--) { const j = (i * 7919) % (i + 1);[out[i], out[j]] = [out[j], out[i]]; }
  // stretch to the exact edges of the letters, so short words are as big as long ones
  const xs = out.map(p => p[0]), ys = out.map(p => p[1]), mx = (Math.max(...xs) + Math.min(...xs)) / 2, my = (Math.max(...ys) + Math.min(...ys)) / 2, half = (Math.max(...xs) - Math.min(...xs)) / 2;
  return { pts: out.map(p => [(p[0] - mx) / half, (p[1] - my) / half]), size: step / 1.95 / W * 2 / half, tall: (Math.max(...ys) - my) / half };
}

export function createSwarm(scene, camera, { reduced }) {
  // one sheet: two halves that can lift like wings
  const geo = new InstancedBufferGeometry();
  const v = [], idx = []; for (let y = 0; y < 3; y++) for (let x = 0; x < 3; x++) v.push(x - 1, y - 1, 0);
  for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) { const a = y * 3 + x; idx.push(a, a + 1, a + 4, a, a + 4, a + 3); }
  geo.setAttribute('position', new BufferAttribute(new Float32Array(v), 3)); geo.setIndex(idx); geo.instanceCount = N;
  const attr = n => new InstancedBufferAttribute(new Float32Array(N * n), n).setUsage(DynamicDrawUsage);
  const aP = attr(3), aR = attr(3), aS = attr(3), aC = attr(4);
  geo.setAttribute('iP', aP); geo.setAttribute('iR', aR); geo.setAttribute('iS', aS); geo.setAttribute('iC', aC);
  const uSky = { value: new Vector3(.1, .3, .95) };
  const mesh = new Mesh(geo, new ShaderMaterial({ vertexShader: VERT, fragmentShader: FRAG, uniforms: { uSky }, side: DoubleSide }));
  mesh.frustumCulled = false; scene.add(mesh);
  const P = aP.array, Rr = aR.array, S = aS.array, C = aC.array;

  // the four threads to a book's nearest neighbours
  const lg = new BufferGeometry(), lp = new BufferAttribute(new Float32Array(8 * 3), 3).setUsage(DynamicDrawUsage); lg.setAttribute('position', lp);
  const uL = { value: 0 };
  const lines = new LineSegments(lg, new ShaderMaterial({ transparent: true, depthTest: false, uniforms: { uL },
    vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'precision highp float; uniform float uL; void main(){ gl_FragColor=vec4(1.,.55,.42,uL); }' }));
  lines.frustumCulled = false; scene.add(lines);

  const rnd = (i, k) => { const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return x - Math.floor(x); };
  const A = [], B = [], D = [], E = [];
  for (let i = 0; i < N; i++) { A.push(rnd(i, 1)); B.push(rnd(i, 2)); D.push(rnd(i, 3)); E.push(rnd(i, 4)); }

  const st = {                                   // what the page has told the swarm
    can: [1], hit: -1, map: null, pick: 0, near: [], yaw: .4, pitch: .25, spin: .12,
    cam: true, mic: true, sys: false, lit: 1, tryAt: -9, tryX: 0, tryY: 0, word: ['WHAT IF?'], cheer: 0, cheerAt: -9, you: 0,
  };
  let plusShape = null, wordShape = null, wordKey = '';
  const font = '"Anybody", "Arial Black", sans-serif';
  const o = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0, w: .05, h: .07, d: 0, c: WHITE, m: 0 };
  const put = (x, y, z, w, h, d, c, m) => { o.x = x; o.y = y; o.z = z; o.w = w; o.h = h; o.d = d; o.c = c; o.m = m; };
  const turn = (x, y, z) => { o.rx = x; o.ry = y; o.rz = z; };
  let time = 0, plane = new Vector3(), aspect = 1;

  const dust = i => {
    const y = ((A[i] * 2 - 1 + time * .012 * (1 + B[i])) % 2 + 3) % 2 - 1;
    put((B[i] * 2 - 1) * HH * aspect * 1.7, y * HH * 1.7, -4 - D[i] * 6, .05, .075, 1, ICE, .45); turn(-.9, D[i] * 3, A[i] * TAU + time * .1);
  };

  const FORMS = {
    // a flock that keeps turning in on itself
    flock(i, b) {
      const a = time * .42 + (i / N) * 2.6, s = .1 + .2 * (.5 + .5 * Math.sin(a * 1.3)), q = i * 2.399;
      const f = t => [Math.cos(t) * .62, Math.sin(t * 2) * .42], [x, y] = f(a), [x2, y2] = f(a + .03);
      put((x + Math.cos(q) * s * Math.sqrt(A[i])) * b.w, (y + Math.sin(q) * s * Math.sqrt(A[i]) * 1.2) * b.h, (B[i] - .5) * 1.4, .042, .078, 1, i % 23 ? (i % 3 ? WHITE : ICE) : RED, .04);
      turn(-.5 + Math.sin(time * 3 + i) * .12, Math.sin(a) * .6, Math.atan2((y2 - y) * b.h, (x2 - x) * b.w) - Math.PI / 2);
    },
    // everyone leaving at once
    stream(i, b) {
      const u = ((A[i] + time * .11 * (.7 + B[i] * .6)) % 1), a = u * 2 - 1, c = (D[i] - .5) * (1.5 - u * .5);
      put((a * 1.5 - c * .5) * b.w, (a * 1.35 + c * 1.1 - .1) * b.h, -3 + u * 3 + E[i] * 2, .06, .115, 1, i % 19 ? ICE : RED, i % 19 ? .42 : .1); turn(-.75, .25, -.85 + Math.sin(time * 2 + i) * .1);
    },
    // passes circling the Enigma site, like the ring in its own sky
    ring(i, b) {
      const a = (i / N) * TAU * 7 + time * .16, r = 1.02 + .24 * A[i], x = Math.cos(a) * r, z = Math.sin(a) * r;
      put(x * b.w * .93, (z * -.98 + x * .34) * b.h * (b.phone ? .74 : 1), z * 1.2 - .9, .062, .036, 0, i % 5 === 0 ? SUN : i % 3 ? WHITE : ICE, .02);
      turn(1 + B[i] * .5, .3, a + Math.PI / 2);
    },
    // a wall. Something red keeps being thrown at it.
    wall(i, b) {
      const cols = Math.ceil(Math.sqrt(N * b.w / b.h)), rows = Math.ceil(N / cols), cw = b.w * 2 / cols, ch = b.h * 2 / rows;
      const age = time - st.tryAt, hx = st.tryX * b.w, hy = st.tryY * b.h;
      if (i === 0 && age < 2.3) {
        const s = Math.min(b.w, b.h) * .17;
        if (age < .5) { const t = age / .5, e = t * t; put(lerp(-b.w * 1.9, hx, e), lerp(-b.h * 1.3, hy, e) + Math.sin(t * 3.14) * b.h * .3, lerp(5, .7, e), s, s * 1.8, 1, HOT, -1); turn(-.9, .2, -.8); }
        else { const t = age - .5; put(hx - t * b.w * .5, hy + t * 1.6 - t * t * 4.6, .7 + t * 2.4, s, s * 1.8, .75, HOT, -1); turn(t * 5, t * 3, -.8 + t * 6); }
        o.hard = true; return;
      }
      const x = (i % cols + .5) * cw - b.w, y = b.h - (Math.floor(i / cols) + .5) * ch, k = age - .5;
      let z = Math.sin(x * 1.1 + time * .8) * .05 + Math.sin(y * 1.4 - time) * .05, glow = 0;
      if (k > 0 && k < 3) { const dd = Math.hypot(x - hx, y - hy), front = k * 4.4; z -= Math.sin(dd * 4 - k * 11) * Math.exp(-k * 1.5 - dd * .35) * 1.1; glow = Math.exp(-((dd - front) ** 2) * 3) * Math.exp(-k * .9); }
      put(x, y, z, cw * .43, ch * .43, 0, glow > .3 ? RED : (i % 7 ? WHITE : ICE), glow > .3 ? 0 : .06); turn(z * .7, z * .7, 0);
    },
    // 42 documents in five departments. The ones you may not read turn their backs.
    docs(i, b) {
      if (i >= 42) return dust(i);
      const d = deptOf[i], j = placeOf[i], ch = Math.min(b.w * .21, b.h * .345), cw = ch * .74, on = st.can.includes(d), hit = i === st.hit;
      const x = (d - 2) * b.w * .4 + (j % 2 - .5) * cw * 1.12, y = -b.h + ch * .6 + Math.floor(j / 2) * ch * 1.1;
      if (hit) { put(x * .55, b.h * .12, 3.1, cw * .8, ch * .8, 0, WHITE, 0); turn(-.06, Math.sin(time * .8) * .16, .04); return; }
      put(x, y, on ? .35 + Math.sin(time * 1.3 + i) * .05 : -.3, cw * .47, ch * .47, 0, on ? WHITE : COBALT, on ? 0 : .5);
      turn(0, on ? Math.sin(time * .7 + i) * .1 : 2.5, 0);
    },
    // every book, placed by how readers rated it. Neighbours in space are neighbours in taste.
    galaxy(i, b) {
      const m = st.map; if (!m) return dust(i);
      const r = Math.min(b.w, b.h) * 1.02, x0 = m[i * 3], y0 = m[i * 3 + 1], z0 = m[i * 3 + 2];
      const cy = Math.cos(st.yaw), sy = Math.sin(st.yaw), cx = Math.cos(st.pitch), sx = Math.sin(st.pitch);
      const x = x0 * cy + z0 * sy, z1 = -x0 * sy + z0 * cy, y = y0 * cx - z1 * sx, z = y0 * sx + z1 * cx, me = i === st.pick, nb = st.near.includes(i);
      const s = r * (me ? .064 : nb ? .046 : .021);
      put(x * r, y * r, z * r, s, s * 1.42, 0, me ? RED : nb ? WHITE : ICE, me || nb ? 0 : .12 + (1 - z) * .24); turn(0, me || nb ? 0 : Math.sin(i + time * .5) * .5, 0);
    },
    // a screen built of paper, showing what is being recorded
    screen(i, b) {
      const cols = 35, rows = 20, cw = Math.min(b.w * 2 / cols, b.h * 2 / rows * 1.3), ch = cw * .76;
      if (i >= 700) { const a = (i - 700) / 6 * TAU, on = Math.sin(time * 4) > -.4; put(-cols * cw / 2 + cw * 3 + Math.cos(a) * cw * .42, rows * ch / 2 - ch * 1.1 + Math.sin(a) * cw * .42, .35, cw * .34, cw * .34, 0, RED, on ? 0 : .6); turn(0, 0, a); return; }
      const c = i % cols, r = rows - 1 - Math.floor(i / cols), x = (c - (cols - 1) / 2) * cw, y = (r - (rows - 1) / 2) * ch;
      let z = Math.sin(c * .3 + time * 1.1) * .06, col = r > 17 ? WHITE : COBALT, dim = r > 17 ? .1 : .25 + .2 * Math.sin(c * .4 - r * .5 + time * .7) ** 2;
      const wave = (seed, mid) => { const n = Math.abs(Math.sin(c * .9 + time * 5 * seed) * Math.sin(c * .37 - time * 3.1 * seed) + .35 * Math.sin(c * 2.1 + time * 8)); return Math.abs(r - mid) <= n * 2.7; };
      if (st.mic && c > 1 && c < 22 && wave(1, 5)) { col = WHITE; dim = 0; z += .3; }
      if (st.sys && c > 1 && c < 22 && wave(.6, 12)) { col = SUN; dim = 0; z += .3; }
      if (st.cam && c > 23 && c < 34 && r < 11 && r > 0) {
        z += .75; const head = Math.hypot((c - 28.5) * 1, (r - 7) * .8) < 2, body = Math.hypot((c - 28.5) * .62, (r - .5) * .8) < 2.9;
        col = head || body ? WHITE : ICE; dim = head || body ? 0 : .55;
      }
      put(x, y, z, cw * .45, ch * .45, 0, col, dim); turn(z * .1, -.16, 0);
    },
    dust(i) { dust(i); },
    // four steps up
    stairs(i, b) {
      const k = i % 4, n = Math.floor(i / 4), cols = b.phone ? 16 : 22, c = n % cols, r = Math.floor(n / cols), sw = b.w * .46, y = -b.h + b.h * (.16 + k * .36);
      put(-b.w + b.w * .5 * (k + .5) + ((c + .5) / cols - .5) * sw, y + Math.sin(c * .5 + time * 1.2 + k) * .02, .7 - r * .3, sw / cols * .43, .13, 0, r % 2 ? WHITE : ICE, .08 + r * .05); turn(-1.12, 0, 0);
    },
    // The audience. st.cheer (0 to 1) brings people to their feet, starting nearest to him;
    // st.cheerAt is the moment everybody throws their hands, and themselves, in the air.
    room(i, b) {
      let j = 0, n = i, per = b.phone ? 13 : 26, more = b.phone ? 2 : 3, seats = per; while (n >= seats) { n -= seats; j++; seats = per + j * more; }
      const you = i === (b.phone ? 9 : 18), wide = HH * aspect * 2.1 + j * (b.phone ? .8 : 1.6), x = ((n + .5) / seats - .5 + (j % 2 ? .3 : 0) / seats) * wide;
      const z = (b.phone ? 1.6 : 2.2) - j * (b.phone ? .5 : 1.05), from = Math.abs(x / (HH * aspect) + (b.phone ? 0 : .45)) * .28 + D[i] * .3 + j * .012;
      let up = clamp((st.cheer * 1.75 - from) / .28); if (you) up = st.you; up = up * up * (3 - 2 * up);
      const sway = Math.sin(time * 1.7 + i * 1.7) * .02, hop = up * Math.abs(Math.sin(time * (2.6 + B[i]) + i * 2.1)) * .07;
      let y = -HH * (b.phone ? .9 : .86) + sway + up * (.2 + .16 * A[i]) + hop, rx = -.18, ry = .3 * Math.sin(i), rz = up * Math.sin(time * 3.2 + i) * .12, d = 0, fly = 0;
      const t = time - st.cheerAt - Math.abs(x - 2) * .09 - B[i] * .35;
      if (t > 0 && t < 2.4 && !you) { const h = t / 2.4; y += 4 * h * (1 - h) * (b.phone ? .7 + 1.5 * E[i] : 1.1 + 2.3 * E[i]); fly = Math.sin(h * Math.PI); rx += t * (3 + 4 * A[i]) * (1 - h); ry += h * TAU; d = Math.sin(h * Math.PI) * .9; }
      const s = (1 + up * .22) * (b.phone ? .72 : 1), behindText = fly * (b.phone ? .3 : x > 0 ? .7 : .1);   // quieter where there are words to read
      put(x, y, z, (you ? .12 : .085) * s, (you ? .19 : .13) * s, d, you ? RED : i % 9 && up < .5 ? ICE : WHITE, you ? 0 : Math.max(lerp(.34, .02, up) + j * .03, behindText)); turn(rx, ry, rz);
    },
    plusone(i, b) {
      plusShape ||= lettering(['+1'], '"Instrument Sans", sans-serif', 700, 'normal');
      const s = Math.min(b.w, b.h / plusShape.tall), p = plusShape.pts[i], on = i < st.lit;
      put(p[0] * s, p[1] * s, Math.sin(p[0] * 5 + time) * .12, plusShape.size * s * (on ? 1 : .4), plusShape.size * s * (on ? 1 : .4), 0, on ? (i % 17 ? WHITE : RED) : ICE, on ? 0 : .72); turn(0, Math.sin(time + i) * .25, 0);
    },
    word(i, b) {
      if (wordKey !== st.word.join('|')) { wordKey = st.word.join('|'); wordShape = lettering(st.word, font, 800, 'expanded'); }
      const s = Math.min(b.w, b.h / wordShape.tall), p = wordShape.pts[i];
      put(p[0] * s, p[1] * s, Math.sin(p[0] * 4 + time * 1.2) * .1, wordShape.size * s, wordShape.size * s, 0, WHITE, 0); turn(0, Math.sin(time * .9 + p[0] * 6) * .3, 0);
    },
    // folded away inside the plane
    hidden(i) { put(plane.x + (A[i] - .5) * .5, plane.y + (B[i] - .5) * .5, plane.z - .3, 0, 0, 1, WHITE, 0); turn(0, 0, 0); },
    fall(i) { put(P[i * 3] + Math.sin(time * 2 + i) * .2, -HH * 1.7, P[i * 3 + 2], .03, .05, 0, COBALT, .2); turn(time * 2 + i, i, 0); },
  };

  let boxes = [], now = 'hidden', nowEl = null, px = 0, py = 0;
  const sky = (alt, out) => {
    const mix = (a, b, t) => a.map((x, i) => lerp(x, b[i], t)), ss = (a, b, x) => { x = clamp((x - a) / (b - a)); return x * x * (3 - 2 * x); };
    let c = mix([1, 1, 1], [.09, .32, .96], ss(.05, .2, alt)); c = mix(c, [.045, .155, .6], ss(.34, .66, alt)); c = mix(c, [.008, .02, .08], ss(.68, .97, alt)); out.set(...c);
  };

  const box = { w: 1, h: 1, phone: false }, pv = new Vector3(), api = {
    st,
    layout() { boxes = [...document.querySelectorAll('[data-form]')]; },
    get form() { return now; },
    // screen position of one sheet, for labels and picking
    screen(i) { pv.set(P[i * 3], P[i * 3 + 1], P[i * 3 + 2]).project(camera); return [(pv.x + 1) / 2 * innerWidth, (1 - pv.y) / 2 * innerHeight, pv.z]; },
    nearest(x, y, max = 26) { let best = -1, bd = max * max; for (let i = 0; i < N; i++) { const q = api.screen(i), d = (q[0] - x) ** 2 + (q[1] - y) ** 2; if (d < bd) { bd = d; best = i; } } return best; },
    throwAt(x, y) { if (reduced) return; st.tryAt = time; st.tryX = x; st.tryY = y; },
    ovation() { st.you = 1; st.cheer = 1; if (!reduced) st.cheerAt = time; },
    refresh() { plusShape = null; wordKey = ''; },
    frame(dt, t, alt, planePos, mouse, vw, vh, launched, landing) {
      time = t; plane.copy(planePos); aspect = vw / vh; sky(alt, uSky.value);
      let best = null, bd = 1.05 * vh, rect = null;
      if (launched && !landing) for (const e of boxes) {
        const r = e.getBoundingClientRect(); if (!r.width || r.bottom < -vh * .5 || r.top > vh * 1.5) continue;
        const d = Math.abs((r.top + r.bottom) / 2 - vh / 2) - (e === nowEl ? vh * .06 : 0); if (d < bd) { bd = d; best = e; rect = r; }
      }
      const phone = vw / vh < .9, want = best && (phone && best.dataset.form === 'stairs' ? 'dust' : best.dataset.form);
      const next = best ? want : !launched ? 'hidden' : landing ? 'fall' : 'dust', same = best === nowEl && next === now;
      let cx = 0, cy = 0;
      if (rect) { cx = ((rect.left + rect.width / 2) / vw * 2 - 1) * HH * aspect; cy = (1 - (rect.top + rect.height / 2) / vh * 2) * HH; box.w = rect.width / vh * HH; box.h = rect.height / vh * HH; }
      else { box.w = HH * aspect; box.h = HH; }
      box.phone = vw / vh < .9;
      const free = next === 'dust' || next === 'hidden' || next === 'fall', gx = free ? 0 : cx, gy = free ? 0 : cy;
      const sx = same && !free ? cx - px : 0, sy = same && !free ? cy - py : 0;   // travel with the page
      now = next; nowEl = best; px = cx; py = cy;
      if (now === 'galaxy' && !reduced) st.yaw += dt * st.spin;
      const F = FORMS[now], mx = (mouse.x) * HH * aspect, my = -mouse.y * HH, push = mouse.on && !['docs', 'galaxy', 'hidden'].includes(now);
      for (let i = 0; i < N; i++) {
        o.hard = false; F(i, box);
        const j = i * 3, c = i * 4, k = reduced || o.hard ? 1 : 1 - Math.exp(-dt * (2.3 + 3.4 * E[i])), q = reduced ? 1 : 1 - Math.exp(-dt * 5);
        // docs and galaxy fall back to loose dust, which isn't tied to a place on the page
        const loose = (now === 'docs' && i >= 42) || (now === 'galaxy' && !st.map); let X = o.x + (loose ? 0 : gx), Y = o.y + (loose ? 0 : now === 'room' ? gy * (1 - o.z / 12) : gy), Z = o.z;   // the audience has depth, so far rows move further to keep pace with the page
        if (push) { const dx = X - mx, dy = Y - my, d = Math.hypot(dx, dy) + .001; if (d < .85) { const f = (.85 - d) * .75; X += dx / d * f; Y += dy / d * f; Z += f * 1.3; } }
        if (now === 'word') { const dx = X - plane.x, dy = Y - plane.y, d = Math.hypot(dx, dy) + .001; if (d < 1.5) { const f = (1.5 - d) * .8; X += dx / d * f; Y += dy / d * f; Z += f * 1.6; } }
        P[j] += loose ? 0 : sx; P[j + 1] += loose ? 0 : now === 'room' ? sy * (1 - P[j + 2] / 12) : sy;
        P[j] += (X - P[j]) * k; P[j + 1] += (Y - P[j + 1]) * k; P[j + 2] += (Z - P[j + 2]) * k;
        Rr[j] += (o.rx - Rr[j]) * k; Rr[j + 1] += (o.ry - Rr[j + 1]) * k; let dz = o.rz - Rr[j + 2]; dz -= Math.round(dz / TAU) * TAU; Rr[j + 2] += dz * k;
        S[j] += (o.w - S[j]) * q; S[j + 1] += (o.h - S[j + 1]) * q; S[j + 2] += (o.d - S[j + 2]) * q;
        C[c] += (o.c[0] - C[c]) * q; C[c + 1] += (o.c[1] - C[c + 1]) * q; C[c + 2] += (o.c[2] - C[c + 2]) * q; C[c + 3] = o.hard ? o.m : Math.max(0, C[c + 3]) + (o.m - Math.max(0, C[c + 3])) * q;
      }
      aP.needsUpdate = aR.needsUpdate = aS.needsUpdate = aC.needsUpdate = true;
      mesh.visible = now !== 'hidden' || S[0] > .001 || S[300] > .001;
      uL.value = lerp(uL.value, now === 'galaxy' && st.map ? .95 : 0, .08); lines.visible = uL.value > .02;
      if (lines.visible) { st.near.forEach((n, k) => { lp.setXYZ(k * 2, P[st.pick * 3], P[st.pick * 3 + 1], P[st.pick * 3 + 2]); lp.setXYZ(k * 2 + 1, P[n * 3], P[n * 3 + 1], P[n * 3 + 2]); }); lp.needsUpdate = true; }
    },
  };
  return api;
}
