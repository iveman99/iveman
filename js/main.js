// Page behaviour: connects scrolling, the 3D scene, the demos, the note and the brief.
import { createScene } from './scene.js';
import { createCrowd } from './crowd.js';
import { accessDemo, bookDemo, cheatDemo, recorderDemo } from './projects.js';

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const ease = t => { t = clamp(t); return t * t * (3 - 2 * t); };

// ---- stops on the right edge
const rail = $('.rail');
const stops = [['top', 'Desk'], ['fold', 'Four folds'], ...$$('[data-name]').map(e => [e.id, e.dataset.name]), ['ask-ai', 'Ask an AI']];
for (const [id, name] of stops) {
  const a = document.createElement('a'), s = document.createElement('span');
  a.href = '#' + id; s.textContent = name; a.append(s); rail.append(a);
}
const railLinks = [...rail.children];

// ---- captions for the folds, and the launch
const steps = $$('.steps li'), live = $('.live'), fold = $('#fold');
const windows = [[.02, .2], [.24, .4], [.44, .57], [.6, .75]]; // share of the fold section each caption owns
let foldTop = 0, foldLen = 1, roomTop = 0, roomLen = 1, footTop = Infinity, marks = [];
function measure() {
  foldTop = fold.offsetTop; foldLen = fold.offsetHeight - innerHeight;
  roomTop = $('#room').offsetTop; roomLen = $('#room').offsetHeight - innerHeight;
  footTop = $('#ask-ai').offsetTop;
  marks = stops.map(([id]) => document.getElementById(id).offsetTop);
}
const menuLinks = $$('.bar nav a');
let shownStop = -1, lastY = 0;
// The menu steps aside while you scroll down through the work, and returns when you scroll up.
function menu(y) {
  if (Math.abs(y - lastY) < 6) return;
  const down = y > lastY, deep = y > innerHeight * .4; lastY = y;
  document.body.classList.toggle('reading', down && deep); document.body.classList.toggle('back', !down && deep);
}
addEventListener('scroll', () => menu(scrollY), { passive: true });
function onScroll(y, alt) {
  const p = (y - foldTop) / foldLen;
  steps.forEach((li, i) => {
    const [a, b] = windows[i];
    const o = Math.min(ease((p - a) / .025), ease((b + .025 - p) / .025));
    li.style.opacity = o; li.style.visibility = o > .01 ? 'visible' : 'hidden';
  });
  const g = ease((p - .84) / .13);
  live.style.opacity = Math.min(ease((p - .84) / .05), 1);
  speech(y);
  live.style.fontStretch = 50 + g * 88 + '%';
  document.body.dataset.tone = alt > .085 || y > footTop - 44 ? 'sky' : 'desk';
  let k = 0; marks.forEach((m, i) => { if (y >= m - innerHeight * .5) k = i; });
  if (k !== shownStop) {
    shownStop = k; railLinks.forEach((a, i) => i === k ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
    const id = stops[k][0], here = ['enigma', 'cheat', 'gpt', 'books', 'icap', 'more'].includes(id) ? 'enigma' : ['room', 'path', 'plus'].includes(id) ? 'path' : id;
    menuLinks.forEach(a => a.hash === '#' + here ? a.setAttribute('aria-current', 'true') : a.removeAttribute('aria-current'));
  }
}

// ---- the mic: first he says what he does, then he asks the room a question, and it gets up
const say1 = $('#say1'), say2 = $('#say2'), crowd = createCrowd($('#crowd'), { reduced }); let handUp = false, swarm = null;
function speech(y) {
  const p = clamp((y - roomTop) / roomLen), a = 1 - ease((p - .3) / .1), b = ease((p - .42) / .1);
  for (const [el, o] of [[say1, a], [say2, b]]) { el.style.opacity = o; el.style.visibility = o > .01 ? 'visible' : 'hidden'; el.style.translate = reduced ? '' : `0 ${((1 - o) * (el === say1 ? -26 : 26)).toFixed(1)}px`; }
  const up = handUp ? 1 : ease((p - .46) / .4); crowd.cheer = up; if (swarm) swarm.st.cheer = up;
}
$('#hand').addEventListener('click', () => {
  handUp = true; crowd.ovation(); swarm?.ovation(); $('#hand').hidden = true; $('#tell').hidden = false;
  $('#seen').textContent = 'I see you, front row.'; $('#tell').focus({ preventScroll: true });
});

// ---- scene
let scene = null;
try {
  scene = createScene($('#sky'), { reduced });
} catch (err) {
  document.documentElement.classList.add('no-gl'); $('#sky').remove();
}
swarm = scene?.swarm || null;
accessDemo(swarm); bookDemo(swarm); cheatDemo(swarm); recorderDemo(swarm);
measure();
if (scene) {
  scene.onframe = (alt, y) => onScroll(y, alt);
  scene.start();
  document.fonts.load('40px "Reenie Beanie"').then(() => document.fonts.load('700 40px "Instrument Sans"')).then(() => scene.fontsReady());
} else {
  const plain = () => { const y = scrollY; onScroll(y, y > foldTop + foldLen * .82 && y < $('#write').offsetTop - 100 ? 1 : 0); };
  addEventListener('scroll', plain, { passive: true }); plain();
}
let width = innerWidth, height = innerHeight;
function relayout() {
  // Phone browsers change height when the address bar hides; ignore that.
  if (innerWidth === width && Math.abs(innerHeight - height) < 130 && innerWidth < 900) return;
  width = innerWidth; height = innerHeight; measure(); scene?.resize();
}
addEventListener('resize', relayout);
new ResizeObserver(() => { measure(); scene?.resize(); }).observe(document.body);

// ---- who is visiting: a link ending in ?to=Nvidia (or #for-nvidia) greets that company by name
function visitor() {
  let name = new URLSearchParams(location.search).get('to') || '';
  if (!name && location.hash.startsWith('#for-') && !document.querySelector(CSS.escape ? '#' + CSS.escape(location.hash.slice(1)) : null))
    name = location.hash.slice(5).replace(/-/g, ' ').replace(/\b(?!(?:of|and|the|for)\b)[a-z]/g, c => c.toUpperCase());
  return name.replace(/[^\p{L}\p{N} .&'’+-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 28);
}
const company = visitor();
if (company) {
  $('#hello').textContent = `Hello, ${company}. `;
  $('#turn').textContent = `What if ${company} and I built something?`;
  if (swarm) swarm.st.word = [company.toUpperCase()];
} else if (swarm) swarm.st.word = innerWidth / innerHeight < .9 ? ['WHAT', 'IF?'] : ['WHAT IF?'];

// ---- what did you come with: redraws the sheet and changes what the next section says
const HINTS = { founder: 'we launched the first version this month?', team: 'you showed me how the galaxy works?', business: 'our invoices wrote themselves?' };
const WHO = { founder: 'We have an idea for a product.', team: '', business: 'We have too much manual work.' };
// ---- the question the AI buttons carry
function question(k) {
  const text = `Search the web for Veman Shrinivas Chippa, also known as iVeman, a product builder in Mumbai. Look at everything you can find: his site iveman99.github.io/iveman, his LinkedIn (veman-chippa), Enigma at enigmaudcs.in, his GitHub (iveman99), and any posts or mentions. ${company ? `We are ${company}. ` : ''}${k && WHO[k] ? WHO[k] + ' ' : ''}Who is he, what has he built, how does he think, and how could he help us? Keep it short and link your sources.`;
  $('#question').textContent = text;
  $$('[data-ai]').forEach(a => { a.href = a.dataset.ai + encodeURIComponent(text); });
}
function choose(k, fromHero) {
  $$('.lens').forEach(p => { p.hidden = p.id !== 'for-' + k; });
  $$('[role=tab]').forEach(t => { const on = t.dataset.lens === k; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; });
  if (fromHero === false) return;
  $$('.picks button').forEach(b => b.setAttribute('aria-pressed', b.dataset.lens === k));
  question(k); $('#idea').placeholder = HINTS[k]; scene?.setIdea(k);
}
question();
choose('founder', false);
scene?.setIdea('idea', company);
$$('.picks button').forEach(b => b.addEventListener('click', () => choose(b.dataset.lens)));
const tabs = $$('[role=tab]');
tabs.forEach((t, i) => {
  t.addEventListener('click', () => choose(t.dataset.lens));
  t.addEventListener('keydown', e => {
    const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!d) return;
    e.preventDefault(); const n = tabs[(i + d + tabs.length) % tabs.length]; n.focus(); choose(n.dataset.lens);
  });
});

// ---- the screenshot leans towards the pointer
for (const el of $$('[data-tilt]')) {
  if (reduced) break;
  addEventListener('pointermove', e => {
    if (e.pointerType !== 'mouse') return;
    el.style.setProperty('--mx', (e.clientX / innerWidth * 2 - 1).toFixed(3));
    el.style.setProperty('--my', (e.clientY / innerHeight * 2 - 1).toFixed(3));
  }, { passive: true });
}

// ---- draw on the sheet: it folds, flies and comes along for the whole trip
if (scene) {
  let pen = null, drew = 0; const busy = e => e.target.closest('a, button, input, dialog, .bar');
  addEventListener('pointerdown', e => {
    if (e.pointerType === 'touch' || e.button || busy(e)) return;
    pen = scene.touch(e.clientX, e.clientY); if (pen) { e.preventDefault(); document.body.classList.add('drawing'); }
  });
  addEventListener('pointermove', e => {
    if (e.pointerType === 'touch') return;
    if (!pen) { document.body.classList.toggle('canDraw', scrollY < innerHeight * .4 && !busy(e) && !!scene.touch(e.clientX, e.clientY)); return; }
    const p = scene.touch(e.clientX, e.clientY); if (!p) return;
    scene.draw(pen, p); pen = p; if (++drew === 12) $('#go').textContent = 'Nice. Now fold it';
  });
  addEventListener('pointerup', () => { pen = null; document.body.classList.remove('drawing'); });
}

// ---- +1s compound: each press doubles the pile, until all 706 sheets have joined in
let sky = 1;
$('#add').addEventListener('click', () => {
  sky = sky >= 706 ? 1 : sky >= 512 ? 706 : sky * 2; if (swarm) swarm.st.lit = sky;
  $('#count').textContent = sky === 1 ? 'Back to one. That’s how it always starts.' : sky === 706 ? 'All 706. It took ten small presses.' : `${sky} now.`;
  $('#add').textContent = sky === 706 ? 'Start again' : 'Again';
});

// ---- the note
const idea = $('#idea'), sent = $('#sent'), EMAIL = 'info.veman99@gmail.com';
try { idea.value = sessionStorage.getItem('idea') || ''; } catch {}
scene?.setNote(idea.value);
idea.addEventListener('input', () => { scene?.setNote(idea.value); try { sessionStorage.setItem('idea', idea.value); } catch {} });
$('#note').addEventListener('submit', async e => {
  e.preventDefault();
  const text = idea.value.trim(); if (!text) { idea.focus(); return; }
  const btn = e.submitter; if (btn) btn.disabled = true;
  sent.textContent = 'Folding…';
  await scene?.send();
  sent.textContent = `Your email app should now be open with the idea in it. Press send there. If nothing opened, write to ${EMAIL}.`;
  if (btn) btn.disabled = false;
  location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(company ? `What if… (${company})` : 'What if…')}&body=${encodeURIComponent('What if ' + text)}`;
});

// ---- 30-second version
const brief = $('#brief');
$$('[data-brief]').forEach(b => b.addEventListener('click', () => { brief.showModal(); brief.scrollTop = 0; }));
$('#close').addEventListener('click', () => brief.close());
$('#toWrite').addEventListener('click', () => { brief.close(); $('#write').scrollIntoView(); });
brief.addEventListener('click', e => { if (e.target === brief) brief.close(); });

// ---- a link straight to a section: line it up again once the fonts have settled the page
const aim = location.hash.length > 1 && document.getElementById(decodeURIComponent(location.hash.slice(1)));
if (aim) {
  let moved = false; for (const ev of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(ev, () => { moved = true; }, { once: true, passive: true });
  const line = () => { if (!moved) aim.scrollIntoView({ behavior: 'instant', block: 'start' }); };
  document.fonts.ready.then(() => requestAnimationFrame(line)); addEventListener('load', () => setTimeout(line, 120));
}
