import { review, daysUntil, defaultPrefs, today } from './engine.js';
import { deriveKey, openVault, remember, recall, forget } from './lock.js';

const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const css = getComputedStyle(document.documentElement);
const SPRING = css.getPropertyValue('--spring'), SETTLE = css.getPropertyValue('--settle');
const bump = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(`callboard.${k}`)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`callboard.${k}`, JSON.stringify(v)); } catch { /* private mode: keep going in memory */ } },
};
let look = { wall: 'mint', sparkle: false, ...store.get('look', {}) };
document.documentElement.dataset.wall = look.wall;

/* ---------- Paper goods ---------- */
const file = (n) => globalThis.CALLBOARD_IMG?.[n] ?? `img/${n}.webp`; // the one-file preview carries its own pictures
// Each prop, and the patterned paper it stands out against.
const PROPS = { kodak: 'gg', tv: 'by', megaphone: 'dg', clapper: 'gp', opera: 'dp', fan: 'sg', parasol: 'dg', slippers: 'gg', slippers2: 'dp', greenshoes: 'gp', mic: 'gg', radio: 'dg', player: 'gp', case: 'dp', phone: 'dg', envelope: 'dg' };
const SHELF = { film: ['kodak', 'clapper'], tv: ['tv'], commercial: ['megaphone', 'tv'], student: ['clapper', 'kodak'], theatre: ['opera', 'slippers', 'fan', 'parasol'], dance: ['slippers2', 'greenshoes', 'slippers'], voice: ['mic', 'radio'], background: ['parasol', 'case'], program: ['player', 'greenshoes', 'case'], agency: ['phone'] };
const prop = (l) => l.prop || SHELF[l.type][0];
const pic = (n, cls = '') => `<img class="${cls}" src="${file(n)}" alt="" draggable="false">`;

const PETAL = 'M0-7C-33-21-45-55-32-79-21-99 21-99 32-79 45-55 33-21 0-7Z', SEAM = 'M0-19C-24-31-35-57-25-75-16-90 16-90 25-75 35-57 24-31 0-19Z';
const ANGLES = [0, 60, 120, 180, -120, -60];
const EDGE = ['#d9708b', '#6d9b61', '#d9708b', '#6d9b61', '#d0607e', '#6d9b61'];
const SOLID = ['#f0a0b3', '#a3c896', '#f0a0b3', '#a3c896', '#f0a0b3', '#a3c896']; // patterns turn to mush when tiny
const onePetal = (s, i, small) => `<g style="--a:${ANGLES[i]}deg;--i:${i}"><path class="${s}" style="--p:${small ? SOLID[i] : `url(#p${i})`};--e:${EDGE[i]}" d="${PETAL}"/>${s === 'yes' && !small ? `<path class="sew" d="${SEAM}"/>` : ''}${s === 'no' ? '<path class="x" d="M-9-66 9-48M9-66-9-48"/>' : ''}</g>`;
const bloom = (states, small = false) => `<svg class="bloom" viewBox="-100 -100 200 200" aria-hidden="true">${states.map((s, i) => onePetal(s, i, small)).join('')}${small ? '<circle class="mid" r="19" fill="#fbe39a" stroke="#d6b45b" stroke-width="3"/>' : `<image class="mid" href="${file('button')}" x="-24" y="-24" width="48" height="48"/>`}</svg>`;
const petal = (state, i) => `<svg class="petal" viewBox="-52 -106 104 104" aria-hidden="true">${onePetal(state, i).replace(/--a:[^;]+;/, '--a:0deg;')}</svg>`;
const states = (l) => l.petals.map((p) => p.state);
const FULL = Array(6).fill('yes');

const HEART = 'M12 21C5.5 16.5 2.6 12.7 3.1 9 3.7 5 8.8 4 12 8.2 15.2 4 20.3 5 20.9 9 21.4 12.7 18.5 16.5 12 21Z';
const ICON = {
  heart: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${HEART}"/></svg>`,
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  find: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/></svg>',
};

/* ---------- State ---------- */
let bundle, vaultFile, open = [], culled = [];
let prefs = { ...defaultPrefs, ...store.get('prefs', {}) };
let decisions = store.get('decisions', {});
const filter = { q: '', type: '', where: '', sort: 'fit' };

const TYPE = { film: 'Film', tv: 'Television', commercial: 'Commercial', student: 'Student film', theatre: 'Theatre', dance: 'Dance', voice: 'Voice', background: 'Background', program: 'Program', agency: 'Agency' };
const day = (d, month = 'long') => new Intl.DateTimeFormat('en-CA', { day: 'numeric', month }).format(new Date(`${d}T12:00`));
const status = (l) => decisions[l.id]?.s ?? bundle.decisions[l.id]?.s ?? null;
const lastRun = () => bundle.runs.at(-1).date;
const isNew = (l) => bundle.runs.length > 1 && l.found === lastRun() && !status(l); // everything is new on the first run
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const soon = (l) => l.left !== null && l.left <= 7;

function due(l) {
  if (l.left === null) return l.dueText || (l.kind === 'agent' ? 'Open all year' : 'No closing date given');
  if (l.left < 0) return 'Closed';
  if (l.left === 0) return 'Closes today';
  if (l.left === 1) return 'Closes tomorrow';
  return l.left <= 14 ? `${l.left} days left` : l.dueText || `Closes ${day(l.deadline)}`;
}

function recompute() {
  ({ open, culled } = review(bundle.listings, bundle.profile, prefs, today()));
  const nth = {}; // walk each shelf in order so neighbours rarely share a prop
  for (const l of open.concat(culled)) { const shelf = SHELF[l.type]; l.prop = shelf[(nth[l.type] = (nth[l.type] ?? -1) + 1) % shelf.length]; }
}
const roles = () => open.filter((l) => l.kind === 'role');
const agents = () => open.filter((l) => l.kind === 'agent');
const queue = () => roles().filter((l) => !status(l) && l.score >= (bundle.profile.reviewFrom ?? 0));
const byId = (id) => open.find((l) => l.id === id) || culled.find((l) => l.id === id);
const kept = (l) => ['saved', 'sent'].includes(status(l));

function decide(id, s) {
  decisions = { ...decisions, [id]: { s, at: today() } };
  store.set('decisions', decisions);
  tally();
}
function tally() {
  const n = open.filter((l) => status(l) === 'saved').length, t = $('#tally');
  t.hidden = !n; t.textContent = n;
  t.setAttribute('aria-label', `${n} waiting`);
}

/* ---------- Pieces ---------- */
const stamp = (l) => `<p class="stamp ${soon(l) ? 'soon' : ''}">${esc(due(l))}</p>`;
const facts = (l) => `<dl class="facts">${l.petals.map((p, i) => `
  <div>${petal(p.state, i)}<dt>${esc(p.label)}</dt><dd>${esc(p.text)}</dd></div>`).join('')}</dl>`;
const thumb = (l) => `<div class="thumb"><i class="${PROPS[prop(l)]}">${pic(prop(l))}</i></div>`;
const heart = (l) => `<button class="heart" data-save="${esc(l.id)}" aria-pressed="${kept(l)}" aria-label="Save ${esc(l.title)}">${ICON.heart}</button>`;
const name = (l) => `<h3><button data-open="${esc(l.id)}">${esc(l.title)}</button>${isNew(l) ? '<span class="new">New</span>' : ''}</h3>`;

const row = (l, { start = '', end = heart(l), picture = true } = {}) => `
  <li class="row" data-id="${esc(l.id)}">
    ${start}${picture ? thumb(l) : ''}
    <div>${name(l)}<p>${esc(l.part)}</p><p class="meta">${esc(l.place)}<br><b class="${soon(l) ? 'soon' : ''}">${esc(due(l))}</b></p></div>
    <div class="flower">${bloom(states(l), true)}</div>
    ${end}
  </li>`;

const contact = (l) => `
  <li class="contact" data-id="${esc(l.id)}">
    <div>${name(l)}<p>${esc(l.part)}</p></div><div class="flower">${bloom(states(l), true)}</div>
    <p class="meta">${esc(l.place)}<br><b>${l.union === 'both' || l.union === 'non' ? 'Takes non-union actors' : 'Ask about non-union'}</b></p>${heart(l)}
  </li>`;

/* ---------- Views ---------- */
const views = {
  review() {
    const q = queue();
    return `
      <div class="head"><h1>${pickTitle(q)}</h1>${q.length ? `<p>Best fit first, from the ${day(lastRun())} search</p>` : ''}${pic('strawberry', 'stick mini')}</div>
      <div class="deck" id="deck">${deck(q)}</div>
      ${q.length ? key(q) : ''}
      <div id="pile">${pile(q)}</div>`;
  },

  all() {
    const n = {}; for (const l of roles()) n[l.type] = (n[l.type] || 0) + 1;
    return `
      <div class="head"><h1>All roles</h1><p>Everything open that passed the rules</p>${pic('opera', 'stick')}</div>
      <div>
      <div class="tools">
        <label class="search">${ICON.find}<span class="sr">Search roles</span><input id="q" type="search" placeholder="Search" value="${esc(filter.q)}" autocomplete="off"></label>
        ${pick('where', 'Location', [['', 'Anywhere'], ['local', bundle.profile.areaLabel || 'Near home'], ['ontario', 'In Ontario'], ['remote', 'From home']])}
        ${pick('sort', 'Order', [['fit', 'Best fit'], ['soon', 'Closing soon'], ['new', 'Newest'], ['paid', 'Paid first']])}
      </div>
      <div class="tags" role="group" aria-label="Kind of work">${[['', 'Everything'], ...Object.keys(n).map((t) => [t, `${TYPE[t]} (${n[t]})`])].map(([v, t]) => `<button class="tag" data-type="${v}" aria-pressed="${filter.type === v}">${t}</button>`).join('')}</div>
      <ul class="feed" id="list">${list()}</ul>
      ${culled.length ? `<details class="culled"><summary>${count(culled.length, 'listing')} ruled out, and why</summary><ul>${culled.map((l) => `<li><span>${esc(l.title)}</span><span>${esc(l.reason)}${l.reasonText ? `. ${esc(l.reasonText)}` : ''}</span></li>`).join('')}</ul></details>` : ''}</div>`;
  },

  saved() {
    const by = (s) => open.concat(culled.filter((l) => l.reason === 'Closed')).filter((l) => status(l) === s);
    const saved = by('saved').sort((a, b) => (a.left ?? 999) - (b.left ?? 999)), sent = by('sent'), passed = by('passed');
    if (!saved.length && !sent.length && !passed.length) return `
      <div class="done">${pic('bow')}<div class="flower sewn">${bloom(Array(6).fill('ask'))}</div><h2>Nothing saved yet</h2><p>Save a role while reviewing and it waits here until you apply.</p><a class="btn main" href="#review">Review roles</a></div>`;
    const id = (l) => esc(l.id);
    const tick = (l, on) => `<button class="check" role="checkbox" aria-checked="${on}" data-set="${on ? 'saved' : 'sent'}" data-for="${id(l)}" aria-label="Sent my application for ${esc(l.title)}"></button>`;
    return `
      <div class="head"><h1>${saved.length ? `${saved.length} to apply for` : 'Nothing waiting'}</h1><p>${saved.length ? 'Tick one off once you’ve sent it' : 'Everything you saved has been sent'}</p>${pic('envelope', 'stick')}</div>
      <div>
      ${saved.length ? `<ul class="notebook">${saved.map((l) => row(l, { start: tick(l, false), picture: false, end: `<div class="ends"><button class="btn small" data-set="" data-for="${id(l)}">Remove</button></div>` })).join('')}</ul>` : ''}
      ${sent.length ? `<h2 class="sub">Sent</h2><ul class="notebook">${sent.map((l) => row(l, { start: tick(l, true), picture: false, end: '<div class="ends"><span class="sentstamp">SENT</span></div>' })).join('')}</ul>` : ''}
      ${passed.length ? `<div class="passed"><h2 class="sub">Passed</h2><ul>${passed.map((l) => row(l, { picture: false, end: `<div class="ends"><button class="btn small" data-set="" data-for="${id(l)}">Bring back</button></div>` })).join('')}</ul></div>` : ''}
      </div>`;
  },

  agents() {
    const a = agents();
    return `
      <div class="head"><h1>Address book</h1><p>${count(a.length, 'agency', 'agencies')} open to new talent. ${esc(bundle.profile.agentNote || '')}</p>${pic('phone', 'stick')}</div>
      <ul class="book">${a.map(contact).join('')}</ul>`;
  },
};
const pickTitle = (q) => q.length ? `${count(q.length, 'pick')} to review` : 'All reviewed';
const key = (q) => `<div class="key"><span>${petal('yes', 0)}Meets your requirement</span><span>${petal('ask', 0)}Not stated, worth asking</span>${q.some((l) => l.petals.some((p) => p.state === 'no')) ? `<span>${petal('no', 0)}Doesn’t match</span>` : ''}</div>`;
// The picks waiting underneath, as polaroids. Opening one doesn't take it out of the stack.
const pile = (q) => q.length < 2 ? '' : `<h2 class="sub">Also in the pile</h2><ul class="snaps">${q.slice(1, 7).map((l) => `<li data-id="${esc(l.id)}"><button class="pola" data-open="${esc(l.id)}"><span class="art ${PROPS[prop(l)]}">${pic(prop(l), 'stick')}</span><span class="cap">${esc(l.title)}</span></button></li>`).join('')}</ul>`;
const pick = (name, label, opts) => `<label><span class="sr">${label}</span><select data-filter="${name}">${opts.map(([v, t]) => `<option value="${v}" ${filter[name] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;

function list() {
  const q = filter.q.trim().toLowerCase();
  const hit = (l) => (!filter.type || l.type === filter.type)
    && (!filter.where || l.region === filter.where || (filter.where === 'ontario' && l.region === 'local'))
    && (!q || [l.title, l.part, l.company, l.place, l.summary, TYPE[l.type]].join(' ').toLowerCase().includes(q));
  const order = {
    fit: (a, b) => b.score - a.score,
    soon: (a, b) => (a.left ?? 9999) - (b.left ?? 9999),
    new: (a, b) => (b.posted || b.found).localeCompare(a.posted || a.found),
    paid: (a, b) => (b.pay?.status === 'paid') - (a.pay?.status === 'paid') || b.score - a.score,
  }[filter.sort];
  const items = roles().filter(hit).sort(order);
  return items.map((l) => row(l)).join('') || '<li class="none">No roles match. Try a wider search.</li>';
}

const card = (l, depth) => `
  <article class="card d${depth}" data-id="${esc(l.id)}" ${depth ? 'aria-hidden="true" inert' : ''}>
    <div class="cut">
      <figure class="pola taped"><div class="art ${PROPS[prop(l)]}">${pic(prop(l), 'stick')}</div><figcaption>${TYPE[l.type]}</figcaption></figure>
      <div class="flower ${depth ? '' : 'sewn'}">${bloom(states(l))}</div>
    </div>
    <div class="post">
      ${stamp(l)}
      <div><h2>${esc(l.title)}</h2><p class="byline">${esc(l.company)}</p></div>
      <p class="sum">${esc(l.summary)}</p>
      ${facts(l)}
      <div class="acts">
        <button class="btn" data-act="passed">Pass</button>
        <button class="btn main grow" data-act="saved">${ICON.heart}Save</button>
        <button class="btn" data-open="${esc(l.id)}">Read more</button>
      </div>
    </div>
    <span class="verdict save">Save</span><span class="verdict pass">Pass</span>
  </article>`;

function deck(q) {
  if (!q.length) {
    const n = roles().filter((l) => status(l) === 'saved').length;
    return `<div class="done">${pic('bow')}<div class="flower sewn">${bloom(FULL)}</div><h2>${n ? `You kept ${count(n, 'role')}` : 'You’ve seen every pick'}</h2><p>New picks appear here after the next search.</p><a class="btn main" href="${n ? '#saved' : '#all'}">${n ? 'Go to saved' : 'Browse all roles'}</a></div>`;
  }
  return q.slice(0, 3).map((l, i) => card(l, i)).reverse().join('');
}

/* ---------- Sidebar and footer ---------- */
function sidebar() {
  const p = bundle.profile, next = open.filter((l) => status(l) === 'saved' && l.left !== null).sort((a, b) => a.left - b.left)[0]
    || roles().filter((l) => l.left !== null && status(l) !== 'passed' && status(l) !== 'sent').sort((a, b) => a.left - b.left)[0];
  const parts = [
    next && `<section class="widget"><h2>${status(next) === 'saved' ? 'Next to send' : 'Closing next'}</h2><button class="tear" data-open="${esc(next.id)}"><span class="mon">${esc(new Intl.DateTimeFormat('en-CA', { month: 'long' }).format(new Date(`${next.deadline}T12:00`)))}</span><span class="num">${+next.deadline.slice(8)}</span><span class="what">${esc(next.title)}</span></button></section>`,
    `<section class="widget about taped"><div class="face">${pic('camellia')}</div><h2>${esc(p.name)}</h2><p class="type">Plays ${p.rules.playsMin} to ${p.rules.playsMax}<br>${esc(p.base)}</p><p>Looking for ${esc(p.seeking[0])}. Rules out ${esc(p.rules.avoid[0])}, fees and anything vague.</p></section>`,
    bundle.watch?.length && `<section class="widget"><h2>Coming up</h2><ul class="upcoming">${bundle.watch.map((w) => `<li><a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.title)}</a><span>${esc(w.detail)}</span><span class="meta">${esc(w.when)}</span></li>`).join('')}</ul></section>`,
    `<section class="widget"><h2>Six petals</h2><ul class="legend">${[['Age', 'you can play it'], ['Where', 'close, or travel is paid'], ['Pay', 'paid, no fees'], ['Union', 'open to non-union'], ['Part', 'your kind of role'], ['Skills', 'something you do']].map(([a, b], i) => `<li>${petal('yes', i)}<span>${a}: ${b}</span></li>`).join('')}</ul></section>`,
  ].filter(Boolean);
  $('#side').innerHTML = parts.map((h, i) => h.replace('class="widget', `style="--n:${i}" class="widget`)).join('');
  $('#foot').innerHTML = `<span>Last search: ${day(lastRun())}</span><span>${count(bundle.listings.length, 'listing')} read, ${culled.length} ruled out</span>`;
}

/* ---------- Navigation ---------- */
const TABS = ['review', 'all', 'saved', 'agents'];
let tab = null;

function show(name, animate = true) {
  const dir = Math.sign(TABS.indexOf(name) - TABS.indexOf(tab)) || 1;
  tab = name;
  const view = $('#view'), y = scrollY;
  view.innerHTML = views[name]();
  if (name === 'review') wireDeck();
  sidebar(); tally();
  for (const a of $$('.tabs a')) { if (a.dataset.tab === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  view.classList.remove('enter');
  if (!animate) scrollTo({ top: y, behavior: 'instant' }); // redrawn in place, so don't let the page jump
  else { view.style.setProperty('--dir', dir); void view.offsetWidth; view.classList.add('enter'); }
}
const route = () => {
  const to = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'review';
  if (to === tab) return;
  const first = tab === null;
  show(to, !first);
  if (first) return;
  // Stay at the masthead if it's showing; otherwise line the new page up under the tabs.
  const y = $('.blog').offsetTop - 12;
  if (scrollY > y) scrollTo({ top: innerWidth > 700 ? y : 0, behavior: 'instant' });
};
addEventListener('hashchange', () => bundle && route());

/* ---------- Deck ---------- */
function wireDeck() {
  const top = $('.card.d0');
  if (!top) return;
  let x0, y0, dx = 0, t0, live = false;
  const say = (v) => { $('.verdict.save', top).style.opacity = Math.max(0, Math.min(1, (v - 30) / 80)); $('.verdict.pass', top).style.opacity = Math.max(0, Math.min(1, (-v - 30) / 80)); };
  top.addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('button,a') || (e.pointerType === 'mouse' && !e.target.closest('.cut'))) return;
    x0 = e.clientX; y0 = e.clientY; t0 = e.timeStamp; dx = 0; live = true;
  });
  top.addEventListener('pointermove', (e) => {
    if (!live) return;
    dx = e.clientX - x0;
    if (!top.classList.contains('drag')) {
      if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(e.clientY - y0)) return;
      top.classList.add('drag'); top.setPointerCapture(e.pointerId);
    }
    top.style.transform = `translateX(${dx}px) rotate(${dx / 45}deg)`;
    say(dx);
  });
  const end = (e) => {
    if (!live) return;
    live = false;
    const was = top.classList.contains('drag'), speed = dx / Math.max(1, e.timeStamp - t0);
    top.classList.remove('drag');
    if (was && e.type === 'pointerup' && (Math.abs(dx) > 130 || Math.abs(speed) > 0.65)) return act(dx > 0 ? 'saved' : 'passed');
    top.style.transform = ''; say(0);
  };
  top.addEventListener('pointerup', end);
  top.addEventListener('pointercancel', end);
}

let busy = false;
async function act(s) {
  const top = $('.card.d0');
  if (!top || busy) return;
  busy = true;
  const l = byId(top.dataset.id);
  decide(l.id, s);
  // The next page is already coming forward while this one leaves.
  const rest = queue(), d1 = $('.card.d1'), d2 = $('.card.d2'), h = top.offsetHeight;
  const from = top.style.transform || 'none', r = top.getBoundingClientRect();
  $('.head h1').textContent = pickTitle(rest);
  Object.assign(top.style, { position: 'absolute', left: 0, right: 0, top: 0, zIndex: 8 });
  if (d1) d1.className = d1.className.replace('d1', 'd0');
  if (d2) d2.className = d2.className.replace('d2', 'd1');
  if (d1 && !calm.matches) $('#deck').animate([{ height: `${h}px` }, { height: `${d1.offsetHeight}px` }], { duration: 420, easing: SETTLE });
  let fly;
  if (calm.matches) fly = top.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1, fill: 'forwards' });
  else if (s === 'saved') { // a heart is pressed on, then the page is tucked into the Saved tab
    top.insertAdjacentHTML('beforeend', `<svg class="slap" viewBox="0 0 24 24"><path d="${HEART}" fill="url(#hp)" stroke="#fffdf8" stroke-width="2.6" paint-order="stroke"/></svg>`);
    $('.slap', top).animate([{ transform: 'scale(2.3) rotate(-24deg)', opacity: 0 }, { transform: 'scale(1) rotate(9deg)', opacity: 1 }], { duration: 260, easing: SPRING, fill: 'backwards' });
    shower(r.left + r.width / 2, r.top + Math.min(r.height * .4, innerHeight * .5), 16);
    const t = $('.tabs a[data-tab=saved]').getBoundingClientRect();
    const to = `translate(${t.left + t.width / 2 - r.left - r.width / 2}px, ${t.top + t.height / 2 - r.top - r.height / 2}px) rotate(7deg) scale(.04)`;
    fly = top.animate([{ transform: from }, { transform: `${from === 'none' ? '' : from} scale(.97) rotate(-1deg)`, offset: .34, easing: 'cubic-bezier(.55,0,.35,1)' }, { opacity: 1, offset: .9 }, { transform: to, opacity: 0 }], { duration: 760, fill: 'forwards' });
  } else { // peeled from one corner, then it flutters down
    top.style.transformOrigin = '0 0';
    fly = top.animate([{ transform: from }, { transform: `${from === 'none' ? '' : from} rotate(7deg)`, offset: .26, easing: 'cubic-bezier(.45,0,.85,.55)' }, { opacity: 1, offset: .75 }, { transform: `translate(${-innerWidth * .34}px, ${innerHeight * .95}px) rotate(-22deg)`, opacity: 0 }], { duration: 640, fill: 'forwards' });
  }
  await fly.finished;
  if (s === 'saved') bump($('.tabs a[data-tab=saved]'), 'bump');
  if (tab === 'review') {
    top.remove();
    if (!rest.length) { $('#deck').innerHTML = deck(rest); $('.key')?.remove(); $('.head p')?.remove(); }
    else {
      const front = $('.card.d0');
      if (front) { front.inert = false; front.removeAttribute('aria-hidden'); }
      if (rest[2]) $('#deck').insertAdjacentHTML('afterbegin', card(rest[2], 2));
      wireDeck();
    }
    $('#pile').innerHTML = pile(rest);
    sidebar();
    const y = $('#deck').getBoundingClientRect().top; // bring the top of the next page back into view
    if (y < 0) scrollBy({ top: y - 18, behavior: calm.matches ? 'instant' : 'smooth' });
  }
  busy = false;
  toast(s === 'saved' ? 'Saved' : 'Passed', 'Undo', () => {
    decide(l.id, null); recompute(); show(tab, false);
    const c = $('.card.d0');
    if (c && !calm.matches) c.animate([{ transform: s === 'saved' ? 'translateY(-40px) scale(.8) rotate(6deg)' : 'translate(-40vw, 30vh) rotate(-16deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 650, easing: SPRING });
  });
}

/* ---------- Petals and sparkles ---------- */
const scrap = (html, frames, opts) => {
  $('#bits').insertAdjacentHTML('beforeend', html);
  const el = $('#bits').lastElementChild;
  el.animate(frames, { fill: 'both', ...opts }).finished.then(() => el.remove(), () => el.remove());
};
const rand = (a, b) => a + Math.random() * (b - a);
function shower(x, y, n) {
  if (calm.matches) return;
  for (let i = 0; i < n; i++) {
    const a = rand(-Math.PI, 0), d = rand(70, 210), dx = Math.cos(a) * d, dy = Math.sin(a) * d * .8, turn = rand(-260, 260), k = rand(.5, 1.05);
    const at = (px, py, r, s) => `translate(${px - 13}px, ${py - 13}px) rotate(${r}deg) scale(${s})`;
    scrap(`<svg viewBox="-52 -106 104 104"><path d="${PETAL}" fill="${SOLID[i % 6]}" stroke="${EDGE[i % 6]}" stroke-width="3"/></svg>`,
      [{ transform: at(x, y, 0, .2), opacity: 1, easing: 'cubic-bezier(.1,.7,.4,1)' }, { transform: at(x + dx, y + dy, turn * .5, k), opacity: 1, offset: .34, easing: 'cubic-bezier(.4,0,.8,.7)' }, { opacity: 1, offset: .8 }, { transform: at(x + dx * 1.4 + rand(-40, 40), y + dy + rand(240, 420), turn, k), opacity: 0 }],
      { duration: rand(1200, 1900), delay: 90 });
  }
}
let last = [0, 0];
addEventListener('pointermove', (e) => {
  if (!look.sparkle || calm.matches || e.pointerType !== 'mouse' || Math.hypot(e.clientX - last[0], e.clientY - last[1]) < 34) return;
  last = [e.clientX, e.clientY];
  const c = ['#e2809a', '#8fbb84', '#f2c95c'][Math.floor(rand(0, 3))], x = e.clientX - 13 + rand(-8, 8), y = e.clientY - 13 + rand(-4, 12);
  scrap(`<svg viewBox="0 0 24 24"><path d="M12 3 14 10 21 12 14 14 12 21 10 14 3 12 10 10Z" fill="${c}" stroke="#fffdf8" stroke-width="1.5"/></svg>`, [{ transform: `translate(${x}px, ${y}px) scale(.2)`, opacity: 1 }, { transform: `translate(${x}px, ${y + 8}px) scale(.75) rotate(40deg)`, opacity: 1, offset: .3 }, { transform: `translate(${x}px, ${y + 34}px) scale(.2) rotate(90deg)`, opacity: 0 }], { duration: 760 });
}, { passive: true });

/* ---------- List motion: rows glide to their new place ---------- */
function relist() {
  const ul = $('#list'), was = new Map([...ul.children].map((e) => [e.dataset.id, e.getBoundingClientRect().top]));
  const h = ul.offsetHeight;
  ul.innerHTML = list();
  if (calm.matches) return;
  ul.animate([{ height: `${h}px` }, { height: `${ul.offsetHeight}px` }], { duration: 480, easing: SETTLE });
  for (const el of ul.children) {
    const y = was.get(el.dataset.id);
    if (y === undefined) el.animate([{ opacity: 0, transform: 'scale(.97)' }, { opacity: 1, transform: 'none' }], { duration: 420, easing: SETTLE });
    else {
      const d = y - el.getBoundingClientRect().top;
      if (d) el.animate([{ transform: `translateY(${d}px)` }, { transform: 'none' }], { duration: 620, easing: SPRING });
    }
  }
}

/* ---------- Detail ---------- */
const sheet = $('#sheet');
let source = null;

function sheetHtml(l) {
  const agent = l.kind === 'agent', p = prop(l);
  const dates = [['Auditions', l.auditions], [agent ? '' : 'Work dates', l.shoots], ['Languages', l.languages]].filter(([k, v]) => k && v);
  return `<div class="letter">
    <div class="banner"><i class="bg ${PROPS[p]}"></i>${pic(p)}<div class="label"><h2 id="sheet-title">${esc(l.title)}</h2><p class="byline">${esc(l.company)}</p>${stamp(l)}</div></div>
    <button class="close" data-close aria-label="Close">${ICON.close}</button>
    <div class="scroll" tabindex="-1">
      <div class="lead"><p class="sum">${esc(l.summary)}</p><div class="flower sewn">${bloom(states(l))}</div></div>
      ${facts(l)}
      <p class="why taped">${esc(l.why)}</p>
      ${l.cautions?.length ? `<div class="sticky taped"><h3>Check first</h3><ul>${l.cautions.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}
      <h3>How to apply</h3><p>${esc(l.apply.how)}</p>
      ${dates.length ? `<h3>Dates and details</h3><dl class="facts plain">${dates.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
      ${l.deadline ? `<button class="link" data-ics="${esc(l.id)}">Add the deadline to your calendar</button>` : ''}
      ${l.pitch ? `<h3>A note you can send</h3><p class="note" id="pitch">${esc(l.pitch)}</p><button class="link" data-copy="pitch">Copy note</button>` : ''}
      <p class="fine">Leave your home address, phone number and SIN out of any application. Found on ${esc(l.source)}, last checked ${day(l.checked)}.</p>
    </div>
    <div class="acts">
      <a class="btn main grow" href="${esc(l.apply.url)}" target="_blank" rel="noopener noreferrer">${agent ? 'Open agency page' : 'Open listing'}</a>
      <button class="btn" data-sheet-save="${esc(l.id)}">${kept(l) ? 'Remove' : 'Save'}</button>
    </div></div>`;
}
function openSheet(id, el) {
  source = el;
  sheet.innerHTML = sheetHtml(byId(id));
  sheet.showModal();
}
async function shut(d) {
  if (!d.open || d.classList.contains('shut')) return;
  if (!calm.matches) { d.classList.add('shut'); await wait(230); }
  d.close(); d.classList.remove('shut');
  if (d === sheet) source?.isConnected && $('[data-open]', source)?.focus({ preventScroll: true });
}
for (const d of [sheet, $('#settings')]) {
  for (const t of ['wheel', 'touchmove']) d.addEventListener(t, (e) => { if (e.target === d) e.preventDefault(); }, { passive: false }); // keep the page behind still
  d.addEventListener('cancel', (e) => { e.preventDefault(); shut(d); });
  d.addEventListener('click', (e) => { if (e.target === d) shut(d); });
}

/* ---------- Settings ---------- */
const PREFS = [['unpaid', 'Unpaid and student work in Ontario'], ['stage', 'Stage work'], ['programs', 'Training and programs'], ['unstatedUnion', 'Roles that don’t state union status']];
const WALLS = [['mint', 'Mint roses'], ['pink', 'Pink roses'], ['gingham', 'Gingham'], ['dots', 'Polka dots']];
const toggle = (t, attr, on) => `<label class="switch-row"><span>${t}</span><input type="checkbox" class="switch" ${attr} ${on ? 'checked' : ''}></label>`;
function openSettings() {
  $('#settings').innerHTML = `<div class="kit">
    <button class="close" data-close aria-label="Close">${ICON.close}</button>
    <h2 id="settings-title">Settings</h2>
    <h3>Wallpaper</h3>
    <div class="swatches">${WALLS.map(([k, t]) => `<button class="swatch" data-wallpaper="${k}" aria-pressed="${look.wall === k}"><i data-p="${k}"></i>${t}</button>`).join('')}</div>
    <h3>Show me</h3>
    ${PREFS.map(([k, t]) => toggle(t, `data-pref="${k}"`, prefs[k])).join('')}
    <h3>Extras</h3>
    ${toggle('Sparkles that follow the mouse', 'data-sparkle', look.sparkle)}
    <h3>Next search</h3>
    <button class="btn" data-brief>Copy my choices for Claude</button>
    <p>Paste this into Claude Code. It records what you saved, sent and passed on, then searches again with that in mind.</p>
    <h3>Privacy</h3>
    <button class="btn" data-lock>Lock the diary</button>
    <p>Your choices stay on this device. Listings and your profile are encrypted until you unlock them.</p></div>`;
  $('#settings').showModal();
}
function brief() {
  const all = { ...bundle.decisions, ...decisions };
  const line = (s, t) => { const ids = Object.entries(all).filter(([, d]) => d.s === s).map(([id]) => id); return ids.length ? `${t}: ${ids.join(', ')}` : null; };
  return ['Update the callboard. Record these choices, learn from them, then run a new search and publish.', line('saved', 'Saved'), line('sent', 'Applied'), line('passed', 'Passed')].filter(Boolean).join('\n');
}

/* ---------- Toast, clipboard, calendar ---------- */
let toastTimer;
function toast(text, action, fn) {
  const t = $('#toast');
  t.innerHTML = `<span>${esc(text)}</span>${action ? `<button>${esc(action)}</button>` : ''}`;
  if (action) $('button', t).onclick = () => { t.classList.remove('on'); fn(); };
  bump(t, 'on');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('on'), action ? 5000 : 2600);
}
async function copy(text, done) {
  try { await navigator.clipboard.writeText(text); done('Copied'); } catch { done('Copying was blocked by the browser'); }
}
function calendar(l) {
  const d = l.deadline.replaceAll('-', ''), n = new Date(`${l.deadline}T12:00`); n.setDate(n.getDate() + 1);
  const safe = (s) => s.replace(/[\\;,]/g, '\\$&').replace(/\n/g, '\\n');
  const text = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Callboard//EN', 'BEGIN:VEVENT', `UID:${l.id}@callboard`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, `DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${today(n).replaceAll('-', '')}`, `SUMMARY:${safe(`Apply: ${l.title}`)}`, `DESCRIPTION:${safe(l.apply.url)}`, 'BEGIN:VALARM', 'TRIGGER:-P2D', 'ACTION:DISPLAY', 'DESCRIPTION:Apply in two days', 'END:VALARM', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type: 'text/calendar' })), download: `${l.id}.ics` });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}

/* ---------- Events ---------- */
const flash = (b, back) => (m) => { b.textContent = m; setTimeout(() => { b.textContent = back; }, 1800); };
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !bundle) return;
  const d = b.dataset;
  if (d.act) act(d.act);
  else if (d.open) openSheet(d.open, b.closest('.row,.card,.contact,.widget,.snaps li'));
  else if (d.save) {
    const l = byId(d.save), on = kept(l), r = b.getBoundingClientRect();
    decide(l.id, on ? null : 'saved'); sidebar();
    b.setAttribute('aria-pressed', !on); bump(b, 'pop');
    if (!on) { bump($('.tabs a[data-tab=saved]'), 'bump'); shower(r.left + r.width / 2, r.top + r.height / 2, 7); }
  } else if ('set' in d) {
    const prev = status(byId(d.for)), r = b.getBoundingClientRect();
    const go = () => { show(tab, false); $(`[data-for="${d.for}"]`)?.focus({ preventScroll: true }); toast(d.set === 'sent' ? 'Sent. Good luck!' : d.set ? 'Back on the list' : prev === 'saved' ? 'Removed' : 'Back in review', 'Undo', () => { decide(d.for, prev); show(tab, false); }); };
    decide(d.for, d.set || null);
    if (d.set === 'sent') { b.setAttribute('aria-checked', 'true'); shower(r.left + 16, r.top + 16, 12); setTimeout(go, calm.matches ? 0 : 420); } else go();
  } else if (d.sheetSave) {
    const id = d.sheetSave, on = kept(byId(id));
    decide(id, on ? null : 'saved'); show(tab, false);
    source = $(`[data-id="${id}"]`); b.textContent = on ? 'Save' : 'Remove'; bump($('.tabs a[data-tab=saved]'), 'bump');
    if (!on) { const r = b.getBoundingClientRect(); toast('Saved'); shower(r.left + r.width / 2, r.top, 9); }
  } else if ('close' in d) shut(b.closest('dialog'));
  else if ('type' in d) { filter.type = d.type; for (const t of $$('.tag')) t.setAttribute('aria-pressed', t === b); relist(); }
  else if (d.wallpaper) { setLook({ wall: d.wallpaper }); for (const w of $$('.swatch')) w.setAttribute('aria-pressed', w === b); }
  else if (d.copy) copy($(`#${d.copy}`).textContent.trim(), flash(b, 'Copy note'));
  else if (d.ics) calendar(byId(d.ics));
  else if ('brief' in d) copy(brief(), flash(b, 'Copy my choices for Claude'));
  else if ('lock' in d) forget().then(() => location.reload());
  else if (b.id === 'open-settings') openSettings();
});
function setLook(v) { look = { ...look, ...v }; store.set('look', look); document.documentElement.dataset.wall = look.wall; }
document.addEventListener('input', (e) => { if (e.target.id === 'q') { filter.q = e.target.value; relist(); } });
document.addEventListener('change', (e) => {
  const { filter: f, pref: p } = e.target.dataset;
  if (f) { filter[f] = e.target.value; relist(); }
  if (p) { prefs = { ...prefs, [p]: e.target.checked }; store.set('prefs', prefs); recompute(); show(tab, false); }
  if ('sparkle' in e.target.dataset) setLook({ sparkle: e.target.checked });
});
document.addEventListener('keydown', (e) => {
  if (tab !== 'review' || $('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input,select')) return;
  if (e.key === 'ArrowRight') act('saved');
  if (e.key === 'ArrowLeft') act('passed');
});

/* ---------- The diary ---------- */
const lock = $('#lock'), pass = $('#pass'), msg = (t) => { $('#lock-msg').textContent = t; };

function bunting() { // three swags across the top, each flag cut from a different paper
  const w = Math.max(innerWidth, 320), small = w <= 700, n = small ? 2 : Math.max(3, Math.round(w / 440)), span = w / n, dip = small ? 13 : 30, step = small ? 32 : 52, fw = small ? 24 : 40, fh = small ? 29 : 47;
  let line = 'M0 2', flags = '', k = 0;
  for (let s = 0; s < n; s++) {
    line += `Q${span * (s + .5)} ${dip * 2} ${span * (s + 1)} 2`;
    const m = Math.floor((span - step * .5) / step);
    for (let i = 0; i < m; i++) { const t = (i + .5 + (span / step - m) / 2) / (span / step), x = span * (s + t), y = 2 + 4 * (dip - 1) * t * (1 - t), tilt = Math.atan((4 * dip * (1 - 2 * t)) / span) * 57; flags += `<g transform="translate(${x} ${y}) rotate(${tilt})"><g class="flag" style="--i:${k % 3}"><path class="shade" d="M${-fw / 2 - 1} 3H${fw / 2 + 2.5}L2 ${fh + 4}Z"/><path d="M${-fw / 2} 0H${fw / 2}L0 ${fh}Z" fill="url(#p${k++ % 6})" stroke="#fffdf8" stroke-width="2"/></g></g>`; }
  }
  const b = $('.bunting'); b.setAttribute('viewBox', `0 0 ${w} ${small ? 52 : 92}`); b.setAttribute('preserveAspectRatio', 'none');
  b.innerHTML = `${flags}<path d="${line}" fill="none" stroke="#7ba66f" stroke-width="${small ? 3 : 4}"/>`;
}
let wide = innerWidth;
addEventListener('resize', () => { if (innerWidth !== wide) { wide = innerWidth; bunting(); } });

async function enter(key, quiet) {
  bundle = await openVault(vaultFile, key);
  recompute(); bunting();
  $('#whose').textContent = `${bundle.profile.name}’s`;
  $('#belongs').innerHTML = `This diary belongs to<b>${esc(bundle.profile.name)}</b>`;
  const app = $('#app');
  if (quiet || calm.matches) { app.hidden = false; route(); lock.remove(); return; }
  lock.classList.remove('trying'); lock.classList.add('opened'); // padlock drops, strap slides back, cover swings open
  await wait(1180);
  app.hidden = false; app.classList.add('arrive'); route(); lock.classList.add('gone');
  setTimeout(() => lock.remove(), 520);
  setTimeout(() => app.classList.remove('arrive'), 2400);
}

pass.addEventListener('input', () => msg(''));
$('#lock-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!pass.value || lock.classList.contains('trying') || bundle) return;
  if (!vaultFile) return msg('Couldn’t reach the listings. Check your connection and reload.');
  lock.classList.remove('nope'); lock.classList.add('trying');
  try {
    const key = await deriveKey(pass.value, vaultFile), stay = $('#stay').checked;
    await enter(key);
    if (stay) remember(key, vaultFile.salt);
  } catch (err) {
    const wrong = err?.name === 'OperationError';
    if (!wrong) console.error(err);
    lock.classList.remove('trying'); bump(lock, 'nope');
    msg(wrong ? 'That passphrase didn’t work' : 'Something went wrong opening the listings');
    pass.select();
  }
});

try {
  vaultFile = globalThis.CALLBOARD_VAULT ?? await (await fetch('vault.json', { cache: 'no-cache' })).json();
  const found = await recall();
  if (found && found.salt === vaultFile.salt) await enter(found.key, true).catch(() => forget());
} catch { if (!vaultFile) msg('Couldn’t reach the listings. Check your connection and reload.'); }
if (!bundle && matchMedia('(hover: hover)').matches) pass.focus();
