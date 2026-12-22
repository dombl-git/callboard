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

/* ---------- Pictures and petals ---------- */
const file = (n) => globalThis.CALLBOARD_IMG?.[n] ?? `img/${n}.webp`; // the one-file preview carries its own pictures
// Each kind of work and the objects that stand for it, all real things from museum collections.
const SHELF = { film: ['cine', 'kodak'], tv: ['tv'], commercial: ['tv', 'radio'], student: ['kodak', 'cine'], theatre: ['opera', 'fan', 'slippers2', 'parasol'], dance: ['greenshoes', 'slippers', 'slippers2'], voice: ['mic', 'radio'], background: ['parasol', 'case'], program: ['player', 'greenshoes', 'case'], agency: ['phone'] };
const prop = (l) => l.prop || SHELF[l.type][0];
const pic = (n) => `<img src="${file(n)}" alt="" draggable="false">`;

const PETAL = 'M0-9C-6-23-36-44-36-70-36-91-16-99-3-94Q0-93 3-94C16-99 36-91 36-70 36-44 6-23 0-9Z';
const ART = {
  yes: (tiny) => `<path class="yes" d="${PETAL}"/>${tiny ? '' : '<path class="vein" d="M0-32v24M-10-34C-15-44-19-50-20-59M10-34C15-44 19-50 20-59" transform="translate(0-22)"/>'}`,
  ask: () => '<path class="ask" d="M0-16C-6-28-33-46-33-70-33-88-15-96-3-91Q0-90 3-91C15-96 33-88 33-70 33-46 6-28 0-16Z"/>',
  no: () => '<path class="x" d="M-12-72 12-48M12-72-12-48"/>',
};
const SAYS = { yes: 'matches', ask: 'worth asking', no: 'doesn’t match' };
const bloom = (states, tiny = false) => `<svg class="bloom ${tiny ? 'tiny' : ''}" viewBox="-100 -100 200 200" aria-hidden="true">${states.map((s, i) => `<g style="--a:${i * 60}deg;--i:${i}">${ART[s](tiny)}</g>`).join('')}<circle r="${tiny ? 17 : 14}" fill="#f6dc97"/>${tiny ? '' : `<g fill="#e3b95e">${Array.from({ length: 12 }, (_, k) => `<circle cx="${(21 * Math.cos(k * Math.PI / 6)).toFixed(1)}" cy="${(21 * Math.sin(k * Math.PI / 6)).toFixed(1)}" r="2.3"/>`).join('')}</g>`}</svg>`;
// A loose petal, tilted and without the notch so it can't be mistaken for the Save heart.
const LOOSE = 'M0-4C-7-26-31-46-31-70-31-90-16-100 0-100 16-100 31-90 31-70 31-46 7-26 0-4Z';
const petal = (state) => `<svg class="petal" viewBox="-52 -104 104 104" aria-hidden="true">${state === 'no' ? ART.no() : `<path class="${state}" d="${LOOSE}" transform="rotate(38 0-52)"/>`}</svg>`;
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
  t.hidden = !n; t.innerHTML = `${n}<span class="sr"> waiting</span>`;
}

/* ---------- Pieces ---------- */
const dueLine = (l) => `<p class="due ${soon(l) ? 'soon' : ''}">${esc(due(l))}</p>`;
/** The six facts. In the round they sit beside their petals; otherwise each carries its own. */
const facts = (l, round = false) => `<dl class="facts ${round ? 'round' : ''}">${round ? `<div class="flower sewn">${bloom(states(l))}</div>` : ''}${l.petals.map((p) => `
  <div class="f-${p.key}">${petal(p.state)}<dt>${esc(p.label)}<span class="sr"> (${SAYS[p.state]})</span></dt><dd>${esc(p.text)}</dd></div>`).join('')}</dl>`;
const heart = (l) => `<button class="heart" data-save="${esc(l.id)}" aria-pressed="${kept(l)}" aria-label="Save ${esc(l.title)}">${ICON.heart}</button>`;
const name = (l) => `<h3><button data-open="${esc(l.id)}">${esc(l.title)}</button>${isNew(l) ? '<span class="new">New</span>' : ''}</h3>`;
const fact = (l, key) => esc(l.petals.find((p) => p.key === key).text);
const matched = (l) => `${l.matched} of 6 match${l.petals.some((p) => p.state === 'ask') ? `, ask about ${l.petals.filter((p) => p.state === 'ask').map((p) => p.label.toLowerCase()).join(', ')}` : ''}`;

const COLS = { role: ['Role', 'Kind', 'Where', 'Pay', 'Closes'], agent: ['Agency', 'Where', 'Union', 'Fees'] };
const cols = (kind) => `<div class="cols" aria-hidden="true"><span></span>${COLS[kind].map((c) => `<span>${c}</span>`).join('')}</div>`;
const row = (l) => `<li class="row" data-id="${esc(l.id)}">
    <div class="flower" title="${esc(matched(l))}">${bloom(states(l), true)}<span class="sr">${esc(matched(l))}</span></div>
    <div class="what">${name(l)}<p class="part">${esc(l.part)}</p></div>
    ${l.kind === 'agent' ? '' : `<p class="cell kind">${TYPE[l.type]}</p>`}<p class="cell">${esc(l.place)}</p>
    ${l.kind === 'agent' ? `<p class="cell">${fact(l, 'union')}</p>` : ''}<p class="cell pay">${fact(l, 'pay')}</p>
    ${l.kind === 'agent' ? '' : `<p class="cell ${soon(l) ? 'soon' : ''}">${esc(due(l))}</p>`}${heart(l)}
  </li>`;
const tile = (l) => `<div class="tile">${l.deadline ? `<span class="sr">Closes </span>${new Intl.DateTimeFormat('en-CA', { month: 'short' }).format(new Date(`${l.deadline}T12:00`)).replace('.', '')}<b>${+l.deadline.slice(8)}</b>` : 'Any time'}</div>`;
const todo = (l, sent) => `
  <li class="row" data-id="${esc(l.id)}">
    <button class="check" role="checkbox" aria-checked="${sent}" data-set="${sent ? 'saved' : 'sent'}" data-for="${esc(l.id)}" aria-label="Sent my application for ${esc(l.title)}"></button>
    ${sent ? '' : tile(l)}<div>${name(l)}<p class="part">${esc(l.part)}</p>${sent ? `<p class="when">Sent ${day((decisions[l.id] ?? bundle.decisions[l.id]).at)}</p>` : `<p class="${soon(l) ? 'soon' : ''}">${esc(l.place)}${l.dueText || soon(l) ? `. ${esc(due(l))}` : ''}</p>`}</div>
    ${sent ? '' : `<div class="acts"><a class="btn main" href="${esc(l.apply.url)}" target="_blank" rel="noopener noreferrer">Open listing</a><button class="link" data-set="" data-for="${esc(l.id)}">Remove</button></div>`}
  </li>`;
const drawn = new Set(); // which drawers are open, so redrawing the page doesn't shut them
const drawer = (id, title, items) => items.length ? `<details class="drawer" data-drawer="${id}" ${drawn.has(id) ? 'open' : ''}><summary>${title} (${items.length})</summary><ul>${items.join('')}</ul></details>` : '';

/* ---------- Views: find a role, apply for it, find an agent ---------- */
const views = {
  roles() {
    const kinds = [...new Set(roles().map((l) => l.type))];
    return `
      <section id="picks">${picks()}</section>
      <section class="rest">
        <div class="bar"><h2 class="sub">All open roles</h2><div class="tools">
          <label class="search">${ICON.find}<span class="sr">Search roles</span><input id="q" type="search" placeholder="Search" value="${esc(filter.q)}" autocomplete="off"></label>
          ${pick('type', 'Kind of work', [['', 'Any kind'], ...kinds.map((t) => [t, TYPE[t]])])}
          ${pick('where', 'Location', [['', 'Anywhere'], ['local', bundle.profile.areaLabel || 'Near home'], ['ontario', 'In Ontario'], ['remote', 'From home']])}
          ${pick('sort', 'Order', [['fit', 'Best fit'], ['soon', 'Closing soon'], ['new', 'Newest'], ['paid', 'Paid first']])}
        </div></div>
        <div class="feed">${cols('role')}<ul id="list">${list()}</ul></div>
        <div id="more">${more()}</div>
      </section>`;
  },

  saved() {
    const by = (s) => open.concat(culled.filter((l) => l.reason === 'Closed')).filter((l) => status(l) === s).sort((a, b) => (a.left ?? 999) - (b.left ?? 999));
    const saved = by('saved'), sent = by('sent');
    if (!saved.length && !sent.length) return `
      <div class="head"><h1>Nothing saved yet</h1></div>
      <div class="done"><div class="flower sewn">${bloom(Array(6).fill('ask'))}</div><p>Save a role and it waits here until you apply.</p><a class="btn main" href="#roles">Find roles</a></div>`;
    return `
      <div class="head"><div><h1>${saved.length ? `${saved.length} to apply for` : 'All sent'}</h1>${saved.length ? '<p>Soonest first. Tick each one off once you’ve applied.</p>' : ''}</div></div>
      <div class="lists ${saved.length && sent.length ? 'two' : ''}">${saved.length ? `<section>${sent.length ? '<h2>To send</h2>' : ''}<ul class="sheaf">${saved.map((l) => todo(l, false)).join('')}</ul></section>` : ''}
      ${sent.length ? `<section>${saved.length ? '<h2>Sent</h2>' : ''}<ul class="sheaf sent">${sent.map((l) => todo(l, true)).join('')}</ul></section>` : ''}</div>`;
  },

  agents() {
    const a = agents();
    return `
      <div class="head"><div><h1>${count(a.length, 'agency', 'agencies')} to try</h1><p>${esc(bundle.profile.agentNote || '')}</p></div>${key(a)}</div>
      <div class="feed agents">${cols('agent')}<ul>${a.map(row).join('')}</ul></div>`;
  },
};
const pickTitle = (q) => q.length ? `${count(q.length, 'pick')} to review` : 'All caught up';
const picks = (q = queue()) => `
  <div class="head"><div><h1>${pickTitle(q)}</h1>${q.length ? `<p>Best fit first, from the ${day(lastRun())} search</p>` : ''}</div>${key(roles())}</div>
  <div class="deck" id="deck">${deck(q)}</div>`;
/** What the petals mean. Only explains the ones on this page. */
const key = (ls) => `<div class="key"><span>${petal('yes')}Matches</span><span>${petal('ask')}Not stated, worth asking</span>${ls.some((l) => states(l).includes('no')) ? `<span>${petal('no')}Doesn’t match</span>` : ''}</div>`;
const more = () => `${bundle.watch?.length ? `<h2 class="sub">Coming up</h2><ul class="ahead">${bundle.watch.map((w) => `<li><a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.title)}</a><p>${esc(w.detail)}</p><p class="when">${esc(w.when)}</p></li>`).join('')}</ul>` : ''}${[
  drawer('passed', 'Passed', roles().filter((l) => status(l) === 'passed').map((l) => `<li><span>${esc(l.title)}</span><button class="btn" data-set="" data-for="${esc(l.id)}">Bring back</button></li>`)),
  drawer('out', 'Ruled out', culled.map((l) => `<li><span>${esc(l.title)}</span><span class="meta">${esc(l.reason)}${l.reasonText ? `. ${esc(l.reasonText)}` : ''}</span></li>`)),
].join('')}`;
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
  const items = roles().filter((l) => status(l) !== 'passed' && hit(l)).sort(order);
  return items.map(row).join('') || '<li class="none">No roles match. Try a wider search.</li>';
}

const card = (l, depth) => `
  <article class="card d${depth}" data-id="${esc(l.id)}" ${depth ? 'aria-hidden="true" inert' : ''}>
    <figure class="panel">${pic(prop(l))}<figcaption>${TYPE[l.type]}</figcaption></figure>
    <div class="post">
      ${dueLine(l)}<h2>${esc(l.title)}</h2><p class="byline">${esc(l.company)}</p>
      <p class="sum">${esc(l.summary)}</p>
      <div class="acts">
        <button class="btn main" data-act="saved">${ICON.heart}Save</button>
        <button class="btn" data-act="passed">Pass</button>
        <button class="btn" data-open="${esc(l.id)}">Read more</button>
      </div>
    </div>
    ${facts(l, true)}
    <span class="verdict save">Save</span><span class="verdict pass">Pass</span>
  </article>`;

function deck(q) {
  if (q.length) return q.slice(0, 3).map(card).reverse().join('');
  const n = open.filter((l) => status(l) === 'saved').length;
  return `<div class="done"><div class="flower sewn">${bloom(FULL)}</div><p>${n ? `You have ${count(n, 'application')} to send. ` : ''}New picks appear here after the next search.</p>${n ? '<a class="btn main" href="#saved">Go to saved</a>' : ''}</div>`;
}
/** Redraws the stack after a choice made elsewhere on the page, without moving what she's looking at. */
function repick(anchor) {
  const was = $('.card.d0')?.dataset.id, q = queue(), y = anchor.getBoundingClientRect().top;
  if (q[0]?.id === was) $('#picks h1').textContent = pickTitle(q); // the front card stays put
  if (q[0]?.id !== was || !q[0]) $('#picks').innerHTML = picks(q);
  else for (const [i, c] of [[1, $('.card.d1')], [2, $('.card.d2')]]) if (c?.dataset.id !== q[i]?.id) { c?.remove(); if (q[i]) $('#deck').insertAdjacentHTML('afterbegin', card(q[i], i)); }
  if (q[0]?.id !== was) wireDeck();
  scrollBy({ top: anchor.getBoundingClientRect().top - y, behavior: 'instant' });
}

/* ---------- Navigation ---------- */
const TABS = ['roles', 'saved', 'agents'];
let tab = null;

function show(name, animate = true) {
  const dir = Math.sign(TABS.indexOf(name) - TABS.indexOf(tab)) || 1;
  tab = name;
  const view = $('#view'), y = scrollY;
  view.innerHTML = views[name]();
  if (name === 'roles') wireDeck();
  tally();
  for (const a of $$('.tabs a')) { if (a.dataset.tab === name) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); }
  view.classList.remove('enter');
  if (!animate) scrollTo({ top: y, behavior: 'instant' }); // redrawn in place, so don't let the page jump
  else { view.style.setProperty('--dir', dir); void view.offsetWidth; view.classList.add('enter'); }
}
const route = () => {
  const to = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'roles';
  if (to === tab) return;
  const first = tab === null;
  show(to, !first);
  if (!first) scrollTo({ top: 0, behavior: 'instant' });
};
addEventListener('hashchange', () => bundle && route());

/* ---------- Deck ---------- */
function wireDeck() {
  const top = $('.card.d0');
  if (!top) return;
  let x0, y0, dx = 0, t0, live = false;
  const say = (v) => { $('.verdict.save', top).style.opacity = Math.max(0, Math.min(1, (v - 30) / 80)); $('.verdict.pass', top).style.opacity = Math.max(0, Math.min(1, (-v - 30) / 80)); };
  top.addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('button,a') || (e.pointerType === 'mouse' && !e.target.closest('.panel'))) return;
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
  $('#picks h1').textContent = pickTitle(rest);
  Object.assign(top.style, { position: 'absolute', left: 0, right: 0, top: 0, zIndex: 8 });
  if (d1) d1.className = d1.className.replace('d1', 'd0');
  if (d2) d2.className = d2.className.replace('d2', 'd1');
  if (d1 && !calm.matches) $('#deck').animate([{ height: `${h}px` }, { height: `${d1.offsetHeight}px` }], { duration: 420, easing: SETTLE });
  let fly;
  if (calm.matches) fly = top.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 1, fill: 'forwards' });
  else if (s === 'saved') { // a heart is pressed on, then the page is tucked into the Saved tab
    top.insertAdjacentHTML('beforeend', `<svg class="slap" viewBox="0 0 24 24"><path d="${HEART}" fill="#f093a9" stroke="#fffefb" stroke-width="2" paint-order="stroke"/></svg>`);
    $('.slap', top).animate([{ transform: 'scale(2.3) rotate(-24deg)', opacity: 0 }, { transform: 'scale(1) rotate(9deg)', opacity: 1 }], { duration: 260, easing: SPRING, fill: 'backwards' });
    shower(r.left + r.width / 2, r.top + Math.min(r.height * .4, innerHeight * .5), 10);
    const t = $('.tabs a[data-tab=saved]').getBoundingClientRect();
    const to = `translate(${t.left + t.width / 2 - r.left - r.width / 2}px, ${t.top + t.height / 2 - r.top - r.height / 2}px) rotate(7deg) scale(.04)`;
    fly = top.animate([{ transform: from }, { transform: `${from === 'none' ? '' : from} scale(.97) rotate(-1deg)`, offset: .34, easing: 'cubic-bezier(.55,0,.35,1)' }, { opacity: 1, offset: .9 }, { transform: to, opacity: 0 }], { duration: 760, fill: 'forwards' });
  } else { // peeled from one corner, then it flutters down
    top.style.transformOrigin = '0 0';
    fly = top.animate([{ transform: from }, { transform: `${from === 'none' ? '' : from} rotate(3deg)`, offset: .22, easing: 'cubic-bezier(.45,0,.85,.55)' }, { opacity: 1, offset: .75 }, { transform: `translate(${-innerWidth * .34}px, ${innerHeight * .95}px) rotate(-22deg)`, opacity: 0 }], { duration: 640, fill: 'forwards' });
  }
  await fly.finished;
  if (s === 'saved') bump($('.tabs a[data-tab=saved]'), 'bump');
  if (tab === 'roles') {
    top.remove();
    if (!rest.length) { $('#deck').innerHTML = deck(rest); $('#picks .head p')?.remove(); }
    else {
      const front = $('.card.d0');
      if (front) { front.inert = false; front.removeAttribute('aria-hidden'); }
      if (rest[2]) $('#deck').insertAdjacentHTML('afterbegin', card(rest[2], 2));
      wireDeck();
    }
    relist(); $('#more').innerHTML = more();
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

/* ---------- Falling petals ---------- */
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
    scrap(`<svg viewBox="-52 -106 104 104"><path d="${PETAL}" fill="${['#f4a9bb', '#f8cdd7', '#ec92a8'][i % 3]}"/></svg>`,
      [{ transform: at(x, y, 0, .2), opacity: 1, easing: 'cubic-bezier(.1,.7,.4,1)' }, { transform: at(x + dx, y + dy, turn * .5, k), opacity: 1, offset: .34, easing: 'cubic-bezier(.4,0,.8,.7)' }, { opacity: 1, offset: .8 }, { transform: at(x + dx * 1.4 + rand(-40, 40), y + dy + rand(240, 420), turn, k), opacity: 0 }],
      { duration: rand(1200, 1900), delay: 90 });
  }
}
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
  const agent = l.kind === 'agent';
  const dates = [['Auditions', l.auditions], [agent ? '' : 'Work dates', l.shoots], ['Languages', l.languages]].filter(([k, v]) => k && v);
  return `<div class="letter">
    <button class="close" data-close aria-label="Close">${ICON.close}</button>
    <div class="scroll" tabindex="-1">
      <div class="top">${dueLine(l)}<h2 id="sheet-title">${esc(l.title)}</h2><p class="byline">${esc(l.company)}</p></div>
      <div class="side">${pic(prop(l))}${facts(l)}</div>
      <div class="text">
        <p class="sum">${esc(l.summary)}</p>
        <h3>Why it fits</h3><p>${esc(l.why)}</p>
        <h3>How to apply</h3><p>${esc(l.apply.how)}</p>
        ${l.cautions?.length ? `<div class="first"><h3>Check first</h3><ul>${l.cautions.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></div>` : ''}
        ${dates.length ? `<h3>Dates and details</h3><dl class="plain">${dates.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
        ${l.deadline ? `<button class="link" data-ics="${esc(l.id)}">Add the deadline to your calendar</button>` : ''}
        ${l.pitch ? `<h3>A note you can send</h3><p class="note" id="pitch">${esc(l.pitch)}</p><button class="link" data-copy="pitch">Copy note</button>` : ''}
        <p class="fine">Leave your home address, phone number and SIN out of any application. Found on ${esc(l.source)}, last checked ${day(l.checked)}.</p>
      </div>
    </div>
    <div class="acts">${nextStep(l)}<a class="btn main" href="${esc(l.apply.url)}" target="_blank" rel="noopener noreferrer">${agent ? 'Open agency page' : 'Open listing'}</a></div></div>`;
}
// One next step at a time: save it, then send it.
const nextStep = (l) => { const s = status(l), to = s === 'saved' ? 'sent' : 'saved'; return `<button class="btn" data-step="${to}" data-for="${esc(l.id)}">${s === 'saved' ? 'Mark as sent' : s === 'sent' ? 'Not sent yet' : 'Save'}</button>`; };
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
const toggle = ([k, t]) => `<label class="switch-row"><span>${t}</span><input type="checkbox" class="switch" data-pref="${k}" ${prefs[k] ? 'checked' : ''}></label>`;
function goals() { // what Claude searches for; read from the vault, so it's private and always current
  const p = bundle.profile, r = p.rules, say = (v) => { const t = [v].flat().join(', '); return esc(t[0].toUpperCase() + t.slice(1)); };
  const lines = [['Actor', `${p.name}, ${p.age}, plays ${r.playsMin} to ${r.playsMax}`], ['Based in', p.base], ['Looking for', p.seeking], ['Where', r.location], ['Pay', r.unpaid], ['Union', r.union], ['Brings', p.skills], ['Never show', r.avoid]];
  return `<section class="goals"><h3>Search goals</h3><dl>${lines.map(([k, v]) => `<div><dt>${k}</dt><dd>${say(v)}</dd></div>`).join('')}</dl></section>`;
}
function openSettings() {
  $('#settings').innerHTML = `<div class="kit">
    <button class="close" data-close aria-label="Close">${ICON.close}</button>
    <h2 id="settings-title">Settings</h2>
    <div class="halves">${goals()}<section>
    <h3>Show me</h3>
    ${PREFS.map(toggle).join('')}
    <h3>Next search</h3>
    <p>Copy your choices, then paste them into Claude Code. It learns from them and searches again.</p>
    <button class="btn" data-brief>Copy my choices for Claude</button>
    <h3>Privacy</h3>
    <p>Your choices stay on this device.</p>
    <button class="btn" data-lock>Lock the diary</button></section></div></div>`;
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
  else if (d.open) openSheet(d.open, b.closest('.row,.card'));
  else if (d.save) {
    const l = byId(d.save), on = kept(l), r = b.getBoundingClientRect();
    decide(l.id, on ? null : 'saved'); if (tab === 'roles') repick(b);
    b.setAttribute('aria-pressed', !on); bump(b, 'pop');
    if (!on) { bump($('.tabs a[data-tab=saved]'), 'bump'); shower(r.left + r.width / 2, r.top + r.height / 2, 6); }
  } else if ('set' in d) {
    const prev = status(byId(d.for)), r = b.getBoundingClientRect();
    const go = () => { show(tab, false); $(`[data-for="${d.for}"]`)?.focus({ preventScroll: true }); toast(d.set === 'sent' ? 'Sent. Good luck!' : d.set ? 'Back on the list' : prev === 'saved' ? 'Removed' : 'Back in review', 'Undo', () => { decide(d.for, prev); show(tab, false); }); };
    decide(d.for, d.set || null);
    if (d.set === 'sent') { b.setAttribute('aria-checked', 'true'); shower(r.left + 16, r.top + 16, 12); setTimeout(go, calm.matches ? 0 : 420); } else go();
  } else if (d.step) {
    const id = d.for, r = b.getBoundingClientRect();
    decide(id, d.step); show(tab, false);
    source = $(`[data-id="${id}"]`); b.outerHTML = nextStep(byId(id)); $('[data-step]')?.focus(); bump($('.tabs a[data-tab=saved]'), 'bump');
    if (d.step === 'sent') toast('Sent. Good luck!');
    shower(r.left + r.width / 2, r.top, 8);
  } else if ('close' in d) shut(b.closest('dialog'));
  else if (d.copy) copy($(`#${d.copy}`).textContent.trim(), flash(b, 'Copy note'));
  else if (d.ics) calendar(byId(d.ics));
  else if ('brief' in d) copy(brief(), flash(b, 'Copy my choices for Claude'));
  else if ('lock' in d) forget().then(() => location.reload());
  else if (b.id === 'open-settings') openSettings();
});
document.addEventListener('toggle', (e) => { const k = e.target.dataset?.drawer; if (k) e.target.open ? drawn.add(k) : drawn.delete(k); }, true);
document.addEventListener('input', (e) => { if (e.target.id === 'q') { filter.q = e.target.value; relist(); } });
document.addEventListener('change', (e) => {
  const { filter: f, pref: p } = e.target.dataset;
  if (f) { filter[f] = e.target.value; relist(); }
  if (p) { prefs = { ...prefs, [p]: e.target.checked }; store.set('prefs', prefs); recompute(); show(tab, false); }
});
document.addEventListener('keydown', (e) => {
  if (tab !== 'roles' || $('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input,select')) return;
  if (e.key === 'ArrowRight') act('saved');
  if (e.key === 'ArrowLeft') act('passed');
});

/* ---------- The diary ---------- */
const lock = $('#lock'), pass = $('#pass'), msg = (t) => { $('#lock-msg').textContent = t; };

// Starts downloading straight away. Unlocking waits for it, and a failed download is tried again next time.
let loading;
const loadVault = () => loading ??= (async () => {
  if (globalThis.CALLBOARD_VAULT) return globalThis.CALLBOARD_VAULT;
  const r = await fetch('vault.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error(`vault.json: ${r.status}`);
  return r.json();
})().catch((e) => { loading = null; throw e; });
const OFFLINE = 'Couldn’t reach the listings. Check your connection and try again.';

async function enter(key, quiet) {
  bundle = await openVault(vaultFile, key);
  recompute();
  $('#whose').textContent = `${bundle.profile.name}’s `;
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
  lock.classList.remove('nope'); lock.classList.add('trying');
  try { vaultFile = await loadVault(); } catch { lock.classList.remove('trying'); return msg(OFFLINE); }
  if (bundle) return;
  try {
    const key = await deriveKey(pass.value, vaultFile), stay = $('#stay').checked;
    await enter(key);
    if (stay) remember(key, vaultFile.salt);
  } catch (err) {
    const wrong = err?.name === 'OperationError';
    if (!wrong) console.error(err);
    lock.classList.remove('trying'); bump(lock, 'nope');
    msg(wrong ? 'That password didn’t work' : 'Something went wrong opening the listings');
    pass.select();
  }
});

try {
  vaultFile = await loadVault();
  const found = await recall();
  if (!bundle && !lock.classList.contains('trying') && found && found.salt === vaultFile.salt) await enter(found.key, true).catch(() => forget());
} catch { if (!vaultFile) msg(OFFLINE); }
if (!bundle && document.activeElement !== pass && matchMedia('(hover: hover)').matches) pass.focus();
