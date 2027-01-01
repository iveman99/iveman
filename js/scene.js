// The sky, the plane and the flight path. Everything follows the scroll position.
import {
  WebGLRenderer, Scene, PerspectiveCamera, Mesh, Points, BufferGeometry, BufferAttribute, PlaneGeometry,
  ShaderMaterial, CanvasTexture, Quaternion, Matrix4, Vector2, Vector3, DoubleSide, DynamicDrawUsage, CustomBlending, MinEquation, Raycaster, Sphere,
} from '../vendor/three.min.js';
import { createPaperGeometry, createPaperTexture } from './paper.js';
import { createSwarm } from './swarm.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };

const SKY = /* glsl */`
precision highp float;
uniform float uAlt, uTime; uniform vec2 uRes; varying vec2 vUv;
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float fbm(vec2 p){ float v=0.,a=.5; for(int i=0;i<5;i++){ v+=a*noise(p); p=p*2.03+vec2(17.,9.); a*=.5; } return v; }
float grid(vec2 p,float s,float w){ vec2 g=abs(fract(p/s+.5)-.5)*s; return 1.-smoothstep(0.,w,min(g.x,g.y)); }
void main(){
  vec2 px=vUv*uRes; float y=vUv.y, asp=uRes.x/uRes.y;
  // four skies, by height
  vec3 paper=vec3(1.);
  vec3 blue=mix(vec3(.13,.38,1.),vec3(.055,.27,.93),y);
  vec3 high=mix(vec3(.07,.24,.84),vec3(.02,.07,.36),y);
  vec3 space=mix(vec3(.012,.03,.13),vec3(.004,.008,.03),y);
  vec3 c=mix(paper,blue,smoothstep(.05,.2,uAlt+(y-.5)*.12));
  c=mix(c,high,smoothstep(.34,.66,uAlt));
  c=mix(c,space,smoothstep(.68,.97,uAlt));
  // drafting grid on the desk
  float g=(grid(px,24.,1.)*.05+grid(px,120.,1.2)*.09)*(1.-smoothstep(.0,.12,uAlt));
  c=mix(c,vec3(.08,.31,1.),g);
  // cloud layer: the plane climbs through it just after launch
  float cl=smoothstep(.07,.17,uAlt)*(1.-smoothstep(.24,.36,uAlt));
  if(cl>.001){
    vec2 q=vec2((vUv.x-.5)*asp,y)*2.1+vec2(uTime*.025,uAlt*14.);
    float d=fbm(q+fbm(q*1.3+uTime*.02)*.8);
    float body=smoothstep(.44,.78,d)*(1.-.85*smoothstep(.84,.98,y));
    c=mix(c,mix(vec3(.68,.8,1.),vec3(1.),smoothstep(.5,.85,d)),body*cl*.95);
  }
  // higher up: long bands of thin, darker cloud, so text stays readable
  float th=smoothstep(.27,.4,uAlt)*(1.-smoothstep(.7,.84,uAlt));
  if(th>.001){
    vec2 q=vec2((vUv.x-.5)*asp*.8+uTime*.012,y*2.6+uAlt*22.);
    float d=fbm(q+fbm(q*1.7)*.9);
    c=mix(c,c*vec3(.3,.42,.72),smoothstep(.36,.8,d)*th*.8);
  }
  // earth's edge and stars
  float up=smoothstep(.66,.98,uAlt);
  if(up>.001){
    vec2 e=vec2((vUv.x-.5)*asp,y+2.62-.12*up); float r=length(e)-2.6;
    c+=up*(vec3(.1,.38,1.)*exp(-abs(r)*22.)*.95+vec3(.05,.2,.8)*exp(-max(r,0.)*6.)*.5);
    c=mix(c,vec3(.004,.016,.07),up*smoothstep(.012,-.05,r)*.85);
    float s=0.;
    for(int k=0;k<2;k++){ float sc=k==0?46.:92.; vec2 u=vec2(vUv.x*asp,y+uAlt*.4)*sc, id=floor(u); float h=hash(id+float(k)*7.);
      vec2 o=vec2(hash(id+3.),hash(id+9.))*.7+.15; float tw=.65+.35*sin(uTime*1.3+h*60.);
      s+=step(.93,h)*smoothstep(.09,.0,length(fract(u)-o))*tw; }
    c+=s*up*smoothstep(.0,.1,r);
  }
  c+=(hash(px+uTime)-.5)/255.;
  gl_FragColor=vec4(c,1.);
}`;

const PAPER_V = `varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main(){ vUv=uv; vN=normalMatrix*normal; vec4 m=modelViewMatrix*vec4(position,1.); vP=m.xyz; gl_Position=projectionMatrix*m; }`;
const PAPER_F = `precision highp float; uniform sampler2D uTex; uniform float uAlt; varying vec2 vUv; varying vec3 vN; varying vec3 vP;
void main(){
  vec3 n=normalize(vN); bool front=gl_FrontFacing; if(!front) n=-n;
  vec3 v=normalize(-vP), l=normalize(vec3(-.45,.8,.65));
  float d=clamp(dot(n,l),0.,1.), space=smoothstep(.55,.95,uAlt);
  vec3 col;
  if(front) col=texture2D(uTex,vUv).rgb*mix(vec3(.80,.86,1.),vec3(1.),smoothstep(.1,.75,d));
  else {
    vec2 g=abs(fract(vUv*vec2(16.,22.64)+.5)-.5); float ln=1.-smoothstep(.0,.05,min(g.x,g.y));
    col=mix(vec3(.03,.14,.62),vec3(.16,.42,1.),smoothstep(.0,.95,d));
    col+=ln*.10;
    col=mix(col,col*1.12+vec3(.03,.06,.1),space);
    col+=vec3(.55,.72,1.)*pow(1.-clamp(dot(n,v),0.,1.),3.)*mix(.25,.7,smoothstep(.15,.4,uAlt));
  }
  gl_FragColor=vec4(col,1.);
}`;
const SHADOW_F = `precision highp float; uniform float uO; void main(){ gl_FragColor=vec4(mix(vec3(1.),vec3(.74,.80,.97),uO),1.); }`;

const PTS_V = `attribute float aSize; attribute float aFade; uniform float uDpr; varying float vF;
void main(){ vF=aFade; vec4 m=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*m; gl_PointSize=aSize*uDpr*12./-m.z; }`;
const TRAIL_F = `precision highp float; varying float vF; uniform float uLight;
void main(){ float r=length(gl_PointCoord-.5); gl_FragColor=vec4(mix(vec3(.08,.31,1.),vec3(1.),uLight),vF*smoothstep(.5,.4,r)); }`;

export function createScene(canvas, { reduced }) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  const scene = new Scene(), camera = new PerspectiveCamera(30, 1, 2, 40);
  camera.position.z = 12;

  // --- sky
  const skyU = { uAlt: { value: 0 }, uTime: { value: 0 }, uRes: { value: new Vector2(1, 1) } };
  const sky = new Mesh(new PlaneGeometry(2, 2), new ShaderMaterial({
    uniforms: skyU, depthTest: false, depthWrite: false, fragmentShader: SKY,
    vertexShader: 'varying vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,1.,1.); }',
  }));
  sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);

  // --- paper
  const paper = createPaperGeometry(), sheet = createPaperTexture();
  const plane = new Mesh(paper.geo, new ShaderMaterial({
    uniforms: { uTex: { value: sheet.tex }, uAlt: skyU.uAlt }, vertexShader: PAPER_V, fragmentShader: PAPER_F, side: DoubleSide, transparent: true,
  }));
  plane.frustumCulled = false; scene.add(plane);
  const shadow = new Mesh(paper.geo, new ShaderMaterial({
    uniforms: { uO: { value: .1 } }, vertexShader: 'void main(){ gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: SHADOW_F, side: DoubleSide, transparent: true, blending: CustomBlending, blendEquation: MinEquation, depthTest: false, depthWrite: false,
  }));
  shadow.frustumCulled = false; shadow.renderOrder = -5; scene.add(shadow);
  sheet.show('idea');

  // --- dotted trail behind the plane
  const TN = 90, trailGeo = new BufferGeometry();
  const tPos = new BufferAttribute(new Float32Array(TN * 3), 3).setUsage(DynamicDrawUsage);
  const tFade = new BufferAttribute(new Float32Array(TN), 1).setUsage(DynamicDrawUsage);
  trailGeo.setAttribute('position', tPos); trailGeo.setAttribute('aFade', tFade);
  trailGeo.setAttribute('aSize', new BufferAttribute(new Float32Array(TN).fill(4.6), 1));
  const dpr = { value: 1 };
  const trailU = { uDpr: dpr, uLight: { value: 0 } };
  const trail = new Points(trailGeo, new ShaderMaterial({ uniforms: trailU, vertexShader: PTS_V, fragmentShader: TRAIL_F, transparent: true, depthWrite: false }));
  trail.frustumCulled = false; scene.add(trail);
  let dots = [], lastDot = null;

  // --- the 706 sheets
  const swarm = createSwarm(scene, camera, { reduced });
  let launchAt = Infinity;

  // --- flight path -------------------------------------------------------
  // x, y: position on screen from -1 to 1. s: size. nose/top: where they point.
  let vw = 1, vh = 1, phone = false, keys = [];
  const m4 = new Matrix4(), vx = new Vector3(), vy = new Vector3(), vz = new Vector3();
  function facing(nose, top) {
    vy.set(...nose).normalize(); vz.set(...top); vx.crossVectors(vy, vz).normalize(); vz.crossVectors(vx, vy).normalize();
    m4.makeBasis(vx, vy, vz); return new Quaternion().setFromRotationMatrix(m4);
  }
  const FLAT = [[.1, 1, -.1], [-.22, .12, 1]], CRUISE = [[.82, .42, .38], [-.5, .74, .55]];

  function layout() {
    vw = innerWidth; vh = innerHeight; phone = vw / vh < .9;
    camera.aspect = vw / vh; camera.updateProjectionMatrix();
    const el = id => { const e = document.getElementById(id); const t = e.getBoundingClientRect().top + scrollY; return { a: t, b: t + e.offsetHeight - vh, h: e.offsetHeight }; };
    const top = el('top'), fold = el('fold'), write = el('write'); swarm.layout(); launchAt = lerp(fold.a, fold.b, .9);
    const X = phone ? 0 : .47, F = p => lerp(fold.a, fold.b, p);
    const S = phone ? clamp(vw / vh * 1.64, .74, 1.15) : clamp(vw / vh * .98, 1.1, 1.62), fy = phone ? .36 : .02;
    const k = (y, x, yy, s, dir, fold, alt) => ({ y, x, yy, s, q: facing(...dir), fold, alt });
    keys = [
      k(top.a, X, phone ? .5 : .0, phone ? Math.min(S, .82) * .74 : S, FLAT, 0, 0),
      // on phones the sheet leaves with the title and comes back up for the folding
      ...(phone ? [k(top.a + vh * .5, X, 1.62, S * .74, FLAT, 0, 0), k(top.a + vh * .51, X, 1.9, .01, FLAT, 0, 0), k(top.a + vh * .52, X, -1.5, .01, FLAT, 0, 0), k(top.a + vh * .6, X, -1.5, S, FLAT, 0, 0)] : []),
      k(F(.03), X, fy, S, FLAT, 0, 0),
      k(F(.17), X, fy, S, [[0, 1, 0], [-.3, .05, 1]], 1, 0),
      k(F(.24), X, fy, S, [[0, 1, 0], [-.3, .05, 1]], 1, 0),
      k(F(.37), X, fy, S, [[.05, 1, .1], [.3, -.05, 1]], 2, 0),
      k(F(.44), X, fy, S, [[.05, 1, .1], [.3, -.05, 1]], 2, 0),
      k(F(.55), X, fy, S, [[.3, 1, .3], [-.75, .3, .8]], 3, 0),
      k(F(.6), X, fy, S, [[.3, 1, .3], [-.75, .3, .8]], 3, 0),
      k(F(.7), X * .9, fy, S * .98, CRUISE, 4, 0),
      k(F(.76), X * .9, fy, S * .98, CRUISE, 4, .015),
      k(F(.82), X * .55, fy - .22, S * 1.02, [[.8, .3, .55], [-.35, .9, .3]], 4, .08),
      k(F(.93), phone ? .35 : .55, .5, S * .5, [[.7, .7, -.2], [-.6, .6, .5]], 4, .2),
      k(F(1), 1.35, 1.2, S * .3, [[.8, .6, -.3], [-.5, .7, .5]], 4, .3),
    ];
    // Across the work: the plane crosses the open sky between two projects and
    // stays out of the way while there is something to read.
    const stops = [...document.querySelectorAll('[data-alt]')].map(e => {
      const t = e.getBoundingClientRect().top + scrollY;
      return { a: t, b: Math.max(t, t + e.offsetHeight - vh), alt: +e.dataset.alt, id: e.id };
    });
    const me = document.getElementById('me'), room = document.getElementById('room');
    const cross = [
      [[-1, .25, .5], [.35, .85, .45]], [[.85, .5, .35], [-.75, .45, .55]], [[-.8, .55, -.1], [.6, .65, .6]],
      [[.9, .15, .5], [-.2, .55, .85]], [[-.85, .35, .4], [.7, .5, .6]], [[.7, .7, .2], [-.6, .5, .7]],
    ];
    stops.forEach((s, i) => {
      const dir = i % 2 ? 1 : -1, next = stops[i + 1];
      if (s.id === 'plus') {
        keys.push(k(s.a - vh * .5, -1.5, .2, S * .3, CRUISE, 4, .97), k(s.a, phone ? .5 : -.06, .84, S * .24, CRUISE, 4, 1), k(s.b, phone ? .6 : .1, .86, S * .24, CRUISE, 4, 1));
        return;
      }
      if (s.id === 'room') {
        // He throws it: the plane starts at his raised hand and leaves over the text.
        const r = me.getBoundingClientRect(), p = me.closest('.podium').getBoundingClientRect();
        const hx = (r.left + r.width * .82) / vw * 2 - 1, hy = 1 - (r.top - p.top + r.height * .02) / vh * 2;
        keys.push(k(s.a - vh * .12, hx, hy, S * .3, CRUISE, 4, s.alt), k(s.a + (s.b - s.a) * .08, hx + .01, hy + .05, S * .3, CRUISE, 4, s.alt), k(s.a + (s.b - s.a) * .2, hx + .14, .84, S * .34, [[.8, .5, .1], [-.45, .75, .5]], 4, s.alt),
          k(s.a + (s.b - s.a) * .34, 1.5, 1.2, S * .36, [[.85, .3, -.3], [-.35, .8, .5]], 4, s.alt), k(s.b + vh * .3, 1.5, 1.1, S * .3, [[.85, .3, -.3], [-.35, .8, .5]], 4, s.alt + .01));
        return;
      }
      // Beside a section the plane waits off screen on one side; it only crosses in the gaps.
      const side = s.id === 'value' ? 1.7 : s.id === 'cheat' || s.id === 'path' ? -1.7 : -dir * 1.7, size = s.id === 'path' ? .05 : S * .35;
      keys.push(k(s.a, side, .8, size, cross[i % 6], 4, s.alt), k(s.b, side, -.6, size, cross[i % 6], 4, s.alt + .012));
      if (next && next.a - s.b > vh * 1.2 && !['plus', 'room', 'cheat'].includes(next.id)) {
        const g = next.a - s.b;
        keys.push(k(s.b + g * .5, 0, -.05, S * .78, cross[i % 6], 4, (s.alt + next.alt) / 2));
      }
    });
    keys.forEach(c => { if (c.alt > 1) c.alt = 1; });
    const last = stops[stops.length - 1], gap = write.a - last.b;
    const dive = [[-.55, -.75, .5], [.35, .3, .9]];
    keys.push(
      k(last.b + gap * .22, -.75, .95, S * .55, [[.7, -.6, .4], [.4, .6, .7]], 4, .72),
      k(last.b + gap * .44, .75, -.35, S * .7, [[.7, -.6, .4], [.4, .6, .7]], 4, .46),
      k(last.b + gap * .68, phone ? 0 : .3, .0, S * .85, [[.2, -.6, .8], [.1, .7, .7]], 3.9, .14),
      k(last.b + gap * .88, X, phone ? .42 : .02, S * .95, FLAT, 1.2, 0),
      k(write.a, X, phone ? .5 : .02, phone ? .6 : S, FLAT, 0, 0),
      k(write.b + 1, X, (phone ? .5 : .02) + 2 * Math.max(0, write.b - write.a) / vh, phone ? .6 : S, FLAT, 0, 0),
    );
    // under the footer the sheet scrolls away with the page
    const foot = el('ask-ai').h; { const l = keys[keys.length - 1]; keys.push({ ...l, y: l.y + foot, yy: l.yy + 2 * foot / vh }); }
    keys.sort((a, b) => a.y - b.y);
    writeAt = last.b + gap * .62;
  }
  let writeAt = Infinity;

  const cur = { x: 0, yy: 0, s: 1, fold: 0, alt: 0, q: new Quaternion() };
  function sample(y) {
    let i = 0; while (i < keys.length - 2 && keys[i + 1].y <= y) i++;
    const a = keys[i], b = keys[i + 1], t = clamp((y - a.y) / Math.max(1, b.y - a.y)), e = ease(t);
    cur.x = lerp(a.x, b.x, e); cur.yy = lerp(a.yy, b.yy, e); cur.s = lerp(a.s, b.s, e);
    cur.fold = lerp(a.fold, b.fold, t); cur.alt = lerp(a.alt, b.alt, t); cur.q.slerpQuaternions(a.q, b.q, e);
  }

  // --- sending the note: fold, wait a beat, fly away, come back as a clean sheet
  let sendT = -1, sent = null;
  const SEND = [facing(...FLAT), facing(...CRUISE), facing([.7, .65, -.4], [-.5, .6, .6])];
  function applySend(dt) {
    if (sendT < 0) return;
    sendT += dt;
    const f = clamp(sendT / 2.4) * 4, go = clamp((sendT - 2.5) / 1.3);
    cur.fold = f; cur.q.slerpQuaternions(SEND[0], SEND[1], ease((sendT - 1) / 1.3));
    if (go > 0) {
      const g = go * go; cur.q.slerpQuaternions(SEND[1], SEND[2], ease(go * 1.6));
      cur.x += g * 1.6 - Math.sin(go * Math.PI) * .12; cur.yy += g * 1.9 - Math.sin(go * Math.PI) * .1; cur.s *= 1 - go * .65;
    }
    if (sendT > 3.6 && sent) { sent(); sent = null; }
    if (sendT > 5.2) {
      const back = clamp((sendT - 5.2) / .9), home = keys[keys.length - 2]; cur.fold = 0; cur.q.copy(SEND[0]);
      cur.x = home.x; cur.yy = lerp(-2.2, home.yy, 1 - (1 - back) ** 3); cur.s = home.s;
      if (back >= 1) { sendT = -1; dots = []; }
    }
  }

  const mouse = { x: 0, y: 0, tx: 0, ty: 0, on: false };
  addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { mouse.tx = e.clientX / vw * 2 - 1; mouse.ty = e.clientY / vh * 2 - 1; mouse.on = true; } }, { passive: true });
  document.documentElement.addEventListener('pointerleave', () => { mouse.on = false; });

  let idea = 'idea', nextIdea = 'idea', company = '', flipT = -1; const spinQ = new Quaternion();
  const tilt = new Quaternion(), tail = new Vector3();
  let sy = scrollY, last = performance.now(), slow = 0, ratio = Math.min(devicePixelRatio || 1, 1.75), time = 0;
  function size() {
    renderer.setPixelRatio(ratio); renderer.setSize(vw, vh, false);
    skyU.uRes.value.set(vw, vh); dpr.value = ratio * vh / 900;
  }
  function resize() { layout(); size(); }

  function frame(now) {
    const dt = Math.min(.05, (now - last) / 1000), raw = now - last; last = now;
    // If the device can't keep up, lower the resolution instead of dropping frames.
    if (raw > 30 && raw < 400) { if (++slow > 40 && ratio > .8) { ratio = Math.max(.8, ratio * .75); slow = 0; size(); } } else slow = Math.max(0, slow - .5);
    if (!reduced) time += dt;
    sy = reduced ? scrollY : lerp(sy, scrollY, 1 - Math.exp(-dt * 9));
    if (Math.abs(sy - scrollY) > vh * 4) sy = scrollY - Math.sign(scrollY - sy) * vh * 1.2; // long jumps from the menu
    sample(sy); applySend(dt);

    mouse.x = lerp(mouse.x, reduced ? 0 : mouse.tx, .06); mouse.y = lerp(mouse.y, reduced ? 0 : mouse.ty, .06);
    const half = Math.tan(15 * Math.PI / 180) * 12, bob = reduced ? 0 : Math.sin(time * .9) * .05;
    plane.position.set(cur.x * half * camera.aspect, cur.yy * half + bob, 0);
    plane.scale.setScalar(cur.s);
    tilt.set(mouse.y * .16, mouse.x * .2, (reduced ? 0 : Math.sin(time * .7) * .025), 1).normalize();
    plane.quaternion.copy(cur.q).premultiply(tilt);
    paper.setFold(cur.fold, time);
    // choosing a visitor type flips the sheet once; it is redrawn while its back is showing
    if (flipT >= 0) {
      flipT += dt / 1.1; const e = ease(flipT); spinQ.set(0, Math.sin(e * Math.PI), 0, Math.cos(e * Math.PI)); plane.quaternion.multiply(spinQ);
      if (e > .5) idea = nextIdea; if (flipT >= 1) flipT = -1;
    }
    if (sy > writeAt) sheet.show('note', note); else sheet.show(idea, company);

    skyU.uAlt.value = cur.alt; skyU.uTime.value = time;
    const so = 1 * (1 - ease(cur.alt / .09));
    shadow.visible = so > .01; shadow.material.uniforms.uO.value = so;
    shadow.position.copy(plane.position).add(tail.set(.13, -.17, -.44).multiplyScalar(cur.s)); shadow.quaternion.copy(plane.quaternion); shadow.scale.copy(plane.scale);

    // trail
    const flying = cur.fold > 3.7 && !reduced;
    tail.set(0, -1.35, .12).applyQuaternion(plane.quaternion).multiplyScalar(cur.s).add(plane.position);
    vy.set(0, 1, 0).applyQuaternion(plane.quaternion);
    for (const d of dots) { d.x -= vy.x * dt * 1.5; d.y -= vy.y * dt * 1.5; d.z -= vy.z * dt * 1.5; d.life -= dt * .42; }
    if (flying && (!lastDot || Math.hypot(tail.x - lastDot.x, tail.y - lastDot.y, tail.z - lastDot.z) > .17)) {
      lastDot = { x: tail.x, y: tail.y, z: tail.z, life: 1 }; dots.unshift(lastDot); dots.length = Math.min(dots.length, TN);
    }
    if (!flying) { dots = dots.filter(d => (d.life -= dt * 2) > 0); if (!dots.length) lastDot = null; }
    for (let i = 0; i < TN; i++) { const d = dots[i]; tFade.array[i] = d ? Math.max(0, d.life) * .9 : 0; if (d) tPos.setXYZ(i, d.x, d.y, d.z); }
    tPos.needsUpdate = tFade.needsUpdate = true;
    trailU.uLight.value = ease((cur.alt - .03) / .07);

    // the swarm leaves the plane as "It's live" fills the sky, and drops away over the desk
    if (swarm.st.goYaw != null) { const e = 1 - Math.exp(-dt * 3); swarm.st.yaw += (swarm.st.goYaw - swarm.st.yaw) * e; swarm.st.pitch += (swarm.st.goPitch - swarm.st.pitch) * e; if (Math.abs(swarm.st.goYaw - swarm.st.yaw) < .01) swarm.st.goYaw = null; }
    swarm.frame(dt, time, cur.alt, plane.position, mouse, vw, vh, sy > launchAt, sy > writeAt);
    renderer.render(scene, camera);
    swarm.afterFrame?.();
    api.onframe?.(cur.alt, sy);
  }

  const ray = new Raycaster(), at = new Vector2(); paper.geo.boundingSphere = new Sphere(new Vector3(), 4);
  let note = '';
  const api = {
    swarm,
    // where on the sheet a screen point falls, while it is still a flat sheet with an idea on it
    touch(x, y) {
      if (cur.fold > .08 || sy > innerHeight || flipT >= 0) return null;
      plane.updateMatrixWorld(); ray.setFromCamera(at.set(x / vw * 2 - 1, 1 - y / vh * 2), camera);
      const h = ray.intersectObject(plane, false)[0]; return h && h.uv ? [h.uv.x, h.uv.y] : null;
    },
    draw(a, b) { sheet.stroke(a, b); },
    onframe: null, resize, frame,
    start() { resize(); sy = scrollY; const loop = t => { frame(t); requestAnimationFrame(loop); }; requestAnimationFrame(loop); },
    fontsReady() { sheet.redraw(); swarm.refresh(); },
    setNote(t) { note = t; },
    setIdea(k, name) { if (name !== undefined) { company = name; idea = nextIdea = k; return; } if (k === nextIdea) return; nextIdea = k; if (reduced) idea = k; else flipT = 0; },
    send() { if (sendT >= 0) return Promise.resolve(); if (reduced) return Promise.resolve(); sendT = 0; return new Promise(r => { sent = r; }); },
  };
  return api;
}
