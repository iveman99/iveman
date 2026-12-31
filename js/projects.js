// The four projects you can play with. Each one steers the paper swarm (js/swarm.js).
const $ = s => document.querySelector(s);
const list = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a.at(-1);
const button = (text, parent) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = text; b.setAttribute('aria-pressed', 'false'); parent.append(b); return b; };

// ---------------------------------------------------------------- Enigma: six ways to cheat
// The refusals are the app's own rules; each is covered by a test in its tests folder.
export function cheatDemo(swarm) {
  const T = [
    ['Approve my own entry', 'Another organiser must review it. Even organisers can’t wave themselves through.'],
    ['Reuse a friend’s payment', 'That payment reference has already been used. Each one counts once.'],
    ['Be in two contests at once', 'They run at the same time. One of you has to choose.'],
    ['Sneak in as a teammate', 'That email already holds a place. The limit follows the person, not the team.'],
    ['Upload a fake photo', 'It isn’t a picture. Every file is opened and redrawn before it’s trusted.'],
    ['Use one pass twice', 'Already checked in. The front desk just heard about it.'],
  ];
  const box = $('#tricks'), v = $('#verdict'), stamp = $('#stamp'), tried = new Set(); let timer;
  T.forEach(([name, msg], i) => {
    const b = button(name, box);
    b.addEventListener('click', () => {
      tried.add(i); [...box.children].forEach((x, k) => x.setAttribute('aria-pressed', k === i));
      swarm?.throwAt(-.5 + (i % 3) * .5, .45 - Math.floor(i / 3) * .75);
      clearTimeout(timer); v.hidden = true;
      timer = setTimeout(() => {
        b.classList.add('done'); v.hidden = false; stamp.style.animation = 'none'; void stamp.offsetWidth; stamp.style.animation = '';
        $('#why').textContent = msg;
        $('#score').textContent = tried.size === T.length ? 'Six tries, none got through. Imagine it guarding your product.' : `${tried.size} of ${T.length} tried. None got through.`;
      }, swarm ? 520 : 0);
    });
  });
}

// ---------------------------------------------------------------- PrivateGPT
// Roles are ROLE_ACCESS_MAP in backend/retrieval/retriever.py; counts are the PDFs in documents/.
export function accessDemo(swarm) {
  const NAMES = ['HR', 'Finance', 'IT', 'Legal', 'Operations'], COUNT = [8, 8, 10, 7, 9], START = [0, 8, 16, 26, 33];
  const ROLES = [['Finance analyst', [1]], ['HR employee', [0]], ['IT engineer', [2]], ['Legal counsel', [3]], ['Operations manager', [4]], ['HR manager', [0, 4]], ['IT manager', [2, 4]], ['Finance manager', [1, 3]], ['Executive', [0, 1, 2, 3, 4]]];
  const ASKS = [['What is the leave policy?', 0], ['How are budgets approved?', 1], ['How do we manage cloud security?', 2], ['Which consumer laws apply?', 3]];
  const role = $('#role'), asks = $('#asks'), note = $('#docsNote'), labels = [...$('#labels').children]; let asked = null;
  ROLES.forEach(([n], i) => role.append(new Option(n, i)));
  function draw() {
    const can = ROLES[role.value][1], total = can.reduce((s, d) => s + COUNT[d], 0), d = asked === null ? -1 : ASKS[asked][1], ok = can.includes(d);
    if (swarm) { swarm.st.can = can; swarm.st.hit = ok ? START[d] + 2 : -1; }
    labels.forEach((l, i) => l.classList.toggle('on', can.includes(i)));
    [...asks.children].forEach((b, i) => b.setAttribute('aria-pressed', i === asked));
    note.textContent = asked === null ? (total === 42 ? 'All 42 documents face you.' : `${total} of 42 documents face you. The rest have turned their backs.`)
      : ok ? `Found in ${NAMES[d]}, and it tells you which document.` : `Nothing. The answer is in ${NAMES[d]}, and you can only open ${list(can.map(i => NAMES[i]))}.`;
  }
  ASKS.forEach(([q], i) => button(q, asks).addEventListener('click', () => { asked = i; draw(); }));
  role.addEventListener('change', draw); draw();
}

// ---------------------------------------------------------------- BookSense
// data/books.json: [title, author, four pairs of (index of a similar book, similarity), x, y, z].
// Similarities come from the project's similarity_scores.pkl; x, y, z is a 3D map of the same table.
export function bookDemo(swarm) {
  const input = $('#book'), menu = $('#bookList'), recs = $('#recs'), sky = $('#galaxy');
  let books = [], now = -1, found = [], active = -1, hover = -1, drag = null, moved = 0;
  const tags = Array.from({ length: 6 }, () => { const t = document.createElement('span'); t.className = 'tag'; sky.append(t); return t; });
  const short = i => books[i][0].replace(/\s*[(:].*$/, '');

  function show(i) {
    now = i; const row = books[i], near = [2, 4, 6, 8].map(j => row[j]); input.value = row[0];
    if (swarm) {
      // turn the map so the chosen book comes round to the front
      const [x, y, z] = row.slice(10), turn = Math.atan2(-x, z) - swarm.st.yaw;
      Object.assign(swarm.st, { pick: i, near, goYaw: swarm.st.yaw + turn - Math.round(turn / (Math.PI * 2)) * Math.PI * 2, goPitch: Math.atan2(y, Math.hypot(x, z)) * .7 });
    }
    recs.replaceChildren(...near.map(n => {
      const li = document.createElement('li'), b = document.createElement('button'); b.type = 'button'; b.textContent = books[n][0]; b.title = books[n][1];
      b.addEventListener('click', () => { show(n); recs.querySelector('button').focus({ preventScroll: true }); }); li.append(b); return li;
    }));
  }
  // titles float beside the chosen book, its neighbours and the one under the pointer
  function label() {
    if (swarm.form !== 'galaxy' || now < 0) { tags.forEach(t => { t.style.opacity = 0; }); return; }
    const r = sky.getBoundingClientRect(), near = swarm.st.near, ids = [now, ...near, hover !== now && !near.includes(hover) ? hover : -1];
    const spots = ids.map((i, k) => { if (i < 0) return null; const [x, y] = swarm.screen(i); return { i, k, x: x - r.left, y: y - r.top }; });
    // stack the labels outward from the chosen book so they never cover each other
    const me = spots[0]; let up = me.y, down = me.y;
    spots.slice(1).filter(Boolean).sort((a, b) => Math.abs(a.y - me.y) - Math.abs(b.y - me.y)).forEach(p => { if (p.y < me.y) up = p.y = Math.min(p.y, up - 30); else down = p.y = Math.max(p.y, down + 30); });
    tags.forEach((t, k) => {
      const p = spots[k]; if (!p) { t.style.opacity = 0; return; }
      if (t.dataset.i !== String(p.i)) { t.dataset.i = p.i; t.textContent = short(p.i); }
      const left = p.x > r.width * .6; t.classList.toggle('left', left); t.classList.toggle('me', k === 0);
      t.style.transform = `translate(${p.x + (left ? -1 : 1) * (k ? 24 : 34)}px, ${p.y - 13}px)`; t.style.opacity = 1;
    });
  }
  if (swarm) {
    swarm.afterFrame = label;
    sky.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; moved = 0; swarm.st.goYaw = null; try { sky.setPointerCapture(e.pointerId); } catch {} });
    sky.addEventListener('pointermove', e => {
      if (!books.length) return;
      if (!drag) { hover = swarm.nearest(e.clientX, e.clientY); sky.style.cursor = hover >= 0 ? 'pointer' : ''; return; }
      const dx = e.clientX - drag[0], dy = e.clientY - drag[1]; moved += Math.abs(dx) + Math.abs(dy); drag = [e.clientX, e.clientY];
      swarm.st.yaw += dx * .006; if (e.pointerType === 'mouse') swarm.st.pitch = Math.max(-1.3, Math.min(1.3, swarm.st.pitch + dy * .006));
    });
    sky.addEventListener('pointerup', e => { if (drag && moved < 6 && books.length) { const i = swarm.nearest(e.clientX, e.clientY, 34); if (i >= 0) show(i); } drag = null; });
    sky.addEventListener('pointercancel', () => { drag = null; });
    sky.addEventListener('pointerleave', () => { hover = -1; });
  }

  function close() { menu.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); active = -1; }
  function mark(k) {
    active = k; [...menu.children].forEach((li, i) => li.setAttribute('aria-selected', i === k));
    if (menu.children[k]) { menu.children[k].scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', 'opt' + k); }
  }
  function search() {
    const q = input.value.trim().toLowerCase(); if (!q || !books.length) return close();
    found = []; for (let i = 0; i < books.length && found.length < 8; i++) if (books[i][0].toLowerCase().includes(q) || books[i][1].toLowerCase().includes(q)) found.push(i);
    if (found.length) menu.replaceChildren(...found.map((i, k) => {
      const li = document.createElement('li'), s = document.createElement('small'); li.id = 'opt' + k; li.setAttribute('role', 'option');
      li.textContent = books[i][0]; s.textContent = books[i][1]; li.append(s);
      li.addEventListener('pointerdown', e => { e.preventDefault(); show(i); close(); }); return li;
    }));
    else { const li = document.createElement('li'); li.textContent = 'That one isn’t in this galaxy. Try an author like Grisham.'; menu.replaceChildren(li); }
    menu.hidden = false; input.setAttribute('aria-expanded', 'true'); active = -1;
  }
  input.addEventListener('focus', () => input.select());
  input.addEventListener('input', search);
  input.addEventListener('blur', () => { close(); if (now >= 0) input.value = books[now][0]; });
  input.addEventListener('keydown', e => {
    if (e.key === 'Escape') close();
    if (menu.hidden || !found.length) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); mark((active + 1) % found.length); }
    if (e.key === 'ArrowUp') { e.preventDefault(); mark((active - 1 + found.length) % found.length); }
    if (e.key === 'Enter') { e.preventDefault(); show(found[Math.max(0, active)]); close(); }
  });
  fetch('data/books.json').then(r => { if (!r.ok) throw 0; return r.json(); })
    .then(d => {
      books = d; if (swarm) swarm.st.map = new Float32Array(d.flatMap(b => [b[10] / 100, b[11] / 100, b[12] / 100]));
      show(Math.max(0, d.findIndex(b => b[0].startsWith('The Hobbit'))));
    })
    .catch(() => { recs.textContent = 'The books didn’t load. Reload the page to try again.'; });
}

// ---------------------------------------------------------------- iCapture
export function recorderDemo(swarm) {
  const on = { cam: true, mic: true, sys: false }, note = $('#pipeNote');
  function draw() {
    if (swarm) Object.assign(swarm.st, on);
    note.textContent = `Recording ${list(['your screen', on.cam && 'your face in the corner', on.mic && 'your voice', on.sys && 'whatever’s playing'].filter(Boolean))}.`;
  }
  document.querySelectorAll('[data-src]').forEach(b => b.addEventListener('click', () => { const k = b.dataset.src; on[k] = !on[k]; b.setAttribute('aria-pressed', on[k]); draw(); }));
  draw();
}
