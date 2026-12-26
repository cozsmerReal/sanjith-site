import { categories, items, social, photosReady } from './data.js';

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const $ = (s, el = document) => el.querySelector(s);
const clamp01 = (x) => Math.min(1, Math.max(0, x));
let graph = null;

/* ---------- photos: only the ones listed in photosReady are requested ---------- */
function photoFigure(item, cls = '') {
  const fig = document.createElement('figure');
  fig.className = `photo ${cls}`.trim();
  fig.hidden = true;
  if (photosReady.includes(item.photo)) {
    const img = new Image();
    img.alt = item.title;
    img.decoding = 'async';
    img.onload = () => { fig.append(img); fig.hidden = false; };
    img.src = `assets/photos/${item.photo}`;
  }
  return fig;
}

/* ---------- timeline: one card per planet, born in order ---------- */
const T = items.filter((i) => typeof i.year === 'number').sort((a, b) => a.year - b.year);
const timelineEl = $('#timeline');
timelineEl.style.setProperty('--n', T.length);
const cards = [];
const ticks = [];
// where each moment sits along the progress line (matches scrollToTimeline)
const tickAt = (i) => clamp01((i + 0.3) / T.length);
T.forEach((it, i) => {
  const school = it.kind === 'school';
  const li = document.createElement('li');
  li.className = `tl-card${school ? ' is-school' : ''}${it.award ? ' is-award' : ''}${it.now ? ' is-now' : ''}`;
  li.id = `tl-${it.id}`;
  const year = document.createElement('p');
  year.className = 'tl-year';
  year.textContent = String(Math.floor(it.year));
  const h3 = document.createElement('h3');
  h3.textContent = school ? `Joined ${it.title}` : it.title;
  const meta = document.createElement('p');
  meta.className = 'tl-meta';
  const res = document.createElement('span');
  res.className = 'tl-result';
  res.textContent = it.result;
  const when = document.createElement('span');
  when.className = 'tl-when';
  when.textContent = it.when;
  const cat = document.createElement('span');
  cat.className = 'tl-when';
  cat.textContent = school ? 'School' : categories[it.cat].label;
  meta.append(res, when, cat);
  const text = document.createElement('p');
  text.className = 'tl-text';
  text.textContent = it.text;
  li.append(year, h3, meta, text);
  if (photosReady.includes(it.photo)) li.append(photoFigure(it, 'tl-photo'));
  $('#tlCards').appendChild(li);
  cards.push(li);

  const tli = document.createElement('li');
  tli.style.left = `${(tickAt(i) * 100).toFixed(2)}%`;
  const b = document.createElement('button');
  b.type = 'button';
  if (it.award) b.className = 'is-award';
  b.setAttribute('aria-label', `${Math.floor(it.year)}, ${school ? 'joined ' + it.title : it.title}`);
  b.addEventListener('click', () => scrollToTimeline(i));
  tli.appendChild(b);
  $('#tlTicks').appendChild(tli);
  ticks.push(b);
});
// The timeline section starts with the thread (THREAD_VH of scroll), then one stretch per moment: tp = p * N + 0.3
let THREAD_VH = 2.6;
function scrollToTimeline(i) {
  const top = timelineEl.getBoundingClientRect().top + window.scrollY;
  const threadPx = THREAD_VH * window.innerHeight;
  const span = timelineEl.offsetHeight - window.innerHeight - threadPx;
  const p = tickAt(i);
  window.scrollTo({ top: top + threadPx + p * span + 2, behavior: reduced ? 'auto' : 'smooth' });
}
let activeCard = -1;
const tlLine = $('#tlLine');
const tlHead = $('#tlHead');
function setActiveCard(i) {
  if (i === activeCard) return;
  activeCard = i;
  cards.forEach((c, k) => {
    c.classList.toggle('is-active', k === i);
    c.classList.toggle('is-past', k < i);
  });
  ticks.forEach((b, k) => {
    b.classList.toggle('is-done', k <= i);
    if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
  });
  tlHead.textContent = i >= 0 ? String(Math.floor(T[i].year)) : '';
}

/* ---------- index: categories as huge words, Mosaert style ---------- */
const idxList = $('#idxList');
const usedCats = Object.keys(categories).filter((k) => items.some((i) => i.cat === k));
const idxRows = [];
let idxOn = null;
function setIndexFocus(cat) {
  idxOn = cat;
  idxRows.forEach((li) => {
    li.classList.toggle('is-on', li.dataset.cat === cat);
    li.firstChild.setAttribute('aria-expanded', String(li.dataset.cat === cat));
    li.lastChild.inert = li.dataset.cat !== cat;
  });
  if (graph) graph.focusCategory(cat);
}
for (const cat of usedCats) {
  const members = items.filter((i) => i.cat === cat);
  const li = document.createElement('li');
  li.dataset.cat = cat;
  const word = document.createElement('button');
  word.type = 'button';
  word.className = 'idx-word';
  word.setAttribute('aria-expanded', 'false');
  word.innerHTML = '<span></span><sup></sup>';
  word.firstChild.textContent = categories[cat].label;
  word.lastChild.textContent = String(members.length).padStart(2, '0');
  const sub = document.createElement('div');
  sub.className = 'idx-items';
  sub.inert = true; // closed rows stay out of the tab order
  const inner = document.createElement('ul');
  for (const m of members) {
    const mi = document.createElement('li');
    const mb = document.createElement('button');
    mb.type = 'button';
    mb.textContent = m.title + (m.when ? ` · ${String(m.when).replace(' · now', '')}` : '');
    if (m.award) mb.classList.add('is-award');
    mb.addEventListener('click', () => select(m.id));
    mi.appendChild(mb);
    inner.appendChild(mi);
  }
  sub.appendChild(inner);
  li.append(word, sub);
  // hover only brightens the word (CSS); a click opens it, and it stays open until you click again
  word.addEventListener('click', () => setIndexFocus(idxOn === cat ? null : cat));
  idxList.appendChild(li);
  idxRows.push(li);
}

/* ---------- detail panel ---------- */
const panel = $('#panel');
// without the 3D scene the panel still opens, straight from the data
function select(id) {
  if (graph) graph.select(id);
  else openPanel(id ? { ...items.find((i) => i.id === id), links: [] } : null);
}
function openPanel(n) {
  if (!n) { panel.hidden = true; if (location.hash.startsWith('#node-')) history.replaceState(null, '', location.pathname); return; }
  history.replaceState(null, '', `#node-${n.id}`);
  $('#panelTitle').textContent = n.title;
  const res = $('#panelResult');
  res.textContent = n.result || '';
  res.hidden = !n.result;
  res.classList.toggle('is-award', !!n.award);
  $('#panelWhen').textContent = [n.when, categories[n.cat]?.label].filter(Boolean).join(' · ');
  const ph = $('#panelPhoto');
  const next = photoFigure(n, 'panel-photo');
  next.id = 'panelPhoto';
  ph.replaceWith(next);
  $('#panelText').textContent = n.text || '';
  const ul = $('#panelLinks');
  ul.textContent = '';
  for (const id of n.links) {
    const other = graph.nodes.find((x) => x.id === id);
    if (!other || other.kind === 'home') continue;
    const li = document.createElement('li');
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = other.kind === 'hub' ? `All ${other.title}` : other.title + (other.when && other.kind === 'achievement' ? ` · ${String(other.when).replace(' · now', '')}` : '');
    b.addEventListener('click', () => { if (other.kind === 'hub') graph.focusCategory(other.cat); else graph.select(other.id); });
    li.appendChild(b);
    ul.appendChild(li);
  }
  $('.panel-links').hidden = !ul.children.length;
  panel.hidden = false;
  panel.style.animation = 'none'; void panel.offsetWidth; panel.style.animation = '';
}
$('#panelClose').addEventListener('click', () => select(null));
window.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !panel.hidden) select(null); });

/* ---------- scenes: scroll position decides what the 3D web is doing ---------- */
const SCENES = [
  { id: 'top', name: 'intro' },
  { id: 'welcome', name: 'welcome' },
  { id: 'web', name: 'web' },
  { id: 'index', name: 'index' },
  { id: 'timeline', name: 'timeline' },
  { id: 'contact', name: 'home' },
].map((s) => ({ ...s, el: document.getElementById(s.id) }));
const heroEl = $('#top');
const welcomeEl = $('#welcome');
const webEl = $('#web');
const threadLine = $('#threadLine');
const navLinks = [...document.querySelectorAll('.frame-nav a')];
const NAV_FOR = { top: null, welcome: null, web: '#web-full', index: '#index', timeline: '#timeline', contact: '#contact' };
const stickyProgress = (el) => {
  const r = el.getBoundingClientRect();
  const span = r.height - window.innerHeight;
  return span > 0 ? clamp01(-r.top / span) : 0;
};
const textFor = {
  web: () => [],
  thread: () => [threadLine],
  timeline: () => [cards[activeCard], tlLine],
  index: () => [idxList],
  home: () => [$('#closeBig'), $('#closeRow')],
};
let current = null;
function update() {
  const vh = window.innerHeight;
  let active = SCENES[0];
  for (const s of SCENES) if (s.el.getBoundingClientRect().top <= vh * 0.5) active = s;

  // the name: scrolling flies the camera through it
  const hp = stickyProgress(heroEl);
  heroEl.style.setProperty('--p', hp.toFixed(4));
  const wp = stickyProgress(welcomeEl);
  welcomeEl.style.setProperty('--p', wp.toFixed(3));
  const webP = stickyProgress(webEl);
  webEl.style.setProperty('--p', webP.toFixed(3));

  // the timeline section: first the thread, then the moments
  const tr = timelineEl.getBoundingClientRect();
  const threadPx = THREAD_VH * vh;
  const scrolled = -tr.top;
  const inThread = scrolled < threadPx;
  const threadP = clamp01(scrolled / threadPx);
  const tprog = clamp01((scrolled - threadPx) / (tr.height - vh - threadPx));
  timelineEl.style.setProperty('--tp', threadP.toFixed(3));
  tlLine.style.setProperty('--prog', tprog.toFixed(4));
  tlLine.style.setProperty('--in', clamp01((threadP - 0.88) / 0.1).toFixed(3));
  const tp = tprog * T.length + 0.3;
  setActiveCard(inThread ? -1 : Math.min(T.length - 1, Math.max(0, Math.ceil(tp) - 1)));

  const name = active.name === 'timeline' && inThread ? 'thread' : active.name;
  const p = name === 'intro' ? hp : name === 'welcome' ? wp : name === 'web' ? webP : name === 'thread' ? threadP : name === 'timeline' ? tp : 0;
  if (graph) graph.setScene(name, p, (textFor[name] || (() => []))());
  if (current !== active) {
    current = active;
    document.body.dataset.scene = active.name;
    navLinks.forEach((a) => { if (a.getAttribute('href') === NAV_FOR[active.id]) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current'); });
    if (active.name !== 'index' && idxOn) setIndexFocus(null);
  }
  // the bar's shade comes in gradually over the first stretch of scrolling
  document.body.style.setProperty('--bar', clamp01(window.scrollY / (vh * 0.8)).toFixed(3));
}
let queued = false;
const schedule = () => { if (queued) return; queued = true; requestAnimationFrame(() => { queued = false; update(); }); };
window.addEventListener('scroll', schedule, { passive: true });
window.addEventListener('resize', schedule);
update();

/* ---------- graph ---------- */
function hasWebGL() {
  try { const c = document.createElement('canvas'); return !!(c.getContext('webgl2') || c.getContext('webgl')); } catch { return false; }
}
// no 3D available: skip the stretches of scroll that only exist for it
function flat() {
  graph = null;
  THREAD_VH = 0.01;
  document.documentElement.classList.remove('has-beads');
  document.documentElement.classList.add('no-webgl');
  update();
  const m = location.hash.match(/^#node-([\w-]+)$/);
  if (m && items.some((i) => i.id === m[1])) select(m[1]);
}
if (hasWebGL()) {
  import('./graph.js').then(({ initGraph }) => {
    graph = initGraph({ canvas: $('#graph'), labelLayer: $('#labels'), reducedMotion: reduced, onSelect: openPanel });
    document.documentElement.classList.add('has-beads');
    if (idxOn) graph.focusCategory(idxOn);
    // Shareable links: #node-<id> opens that achievement, e.g. #node-fll23
    const openFromHash = () => {
      const m = location.hash.match(/^#node-([\w-]+)$/);
      if (m && graph.nodes.some((n) => n.id === m[1])) {
        // planets are hidden on the name screen, so a shared link opens on the full web
        const full = document.getElementById('web-full');
        window.scrollTo({ top: full.getBoundingClientRect().top + window.scrollY, behavior: 'instant' });
        update(); // settle on the web scene first, so the scene change doesn't close the panel
        setTimeout(() => graph.select(m[1]), 60);
      }
    };
    window.addEventListener('hashchange', openFromHash);
    openFromHash();
    update();
  }).catch((err) => { console.error(err); flat(); });
} else flat();

/* ---------- intro: the name is lit from the first frame, then space fades in behind it ---------- */
if (document.body.classList.contains('is-intro')) {
  const end = () => document.body.classList.remove('is-intro');
  setTimeout(end, 1300);
  // any intent to move on ends it early
  ['wheel', 'keydown', 'touchstart', 'scroll'].forEach((ev) => window.addEventListener(ev, end, { once: true, passive: true }));
}

/* ---------- cursor: a small glass plus that trails the pointer ---------- */
if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
  const cur = $('#cursor');
  const canvas = $('#graph');
  document.documentElement.classList.add('has-cursor');
  let x = -100, y = -100, cx = -100, cy = -100;
  const HOT = 'a, button';
  window.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse') return;
    x = e.clientX; y = e.clientY;
    cur.classList.add('is-on');
    const hot = e.target.closest?.(HOT) || (e.target === canvas && canvas.style.cursor === 'pointer');
    cur.classList.toggle('is-hot', !!hot);
  }, { passive: true });
  document.addEventListener('pointerleave', () => cur.classList.remove('is-on'));
  window.addEventListener('pointerdown', () => cur.classList.add('is-down'));
  window.addEventListener('pointerup', () => cur.classList.remove('is-down'));
  (function follow() {
    requestAnimationFrame(follow);
    const k = reduced ? 1 : 0.24;
    cx += (x - cx) * k; cy += (y - cy) * k;
    cur.style.transform = `translate3d(${cx.toFixed(1)}px, ${cy.toFixed(1)}px, 0)`;
  })();
}

/* ---------- social links: shown only once they have an address in data.js ---------- */
let anySocial = false;
document.querySelectorAll('[data-social]').forEach((li) => {
  const url = social[li.dataset.social];
  if (!url) return;
  li.querySelector('a').href = url;
  li.hidden = false;
  anySocial = true;
});
$('#closeRow').hidden = !anySocial;
$('#navContact').hidden = !anySocial;
