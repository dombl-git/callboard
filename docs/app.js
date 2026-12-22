import { review, daysUntil, defaultPrefs, today } from './engine.js';
import { deriveKey, openVault, remember, recall, forget } from './lock.js';

const $ = (s, el = document) => el.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const css = getComputedStyle(document.documentElement);
const SPRING = css.getPropertyValue('--spring'), SETTLE = css.getPropertyValue('--settle');

const store = {
  get(k, d) { try { return JSON.parse(localStorage.getItem(`callboard.${k}`)) ?? d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(`callboard.${k}`, JSON.stringify(v)); } catch { /* private mode: keep going in memory */ } },
};

/* ---------- Bloom ---------- */
const PETAL = 'M0 0C-30-14-40-52-26-78C-18-93 18-93 26-78C40-52 30-14 0 0Z';
const ANGLES = [0, 60, 120, 180, -120, -60];
const bloom = (states) => `<svg class="bloom" viewBox="-100 -100 200 200" aria-hidden="true">${states.map((s, i) => `<path class="${s}" style="--a:${ANGLES[i]}deg" d="${PETAL}"/>`).join('')}<circle/></svg>`;
const leaf = (state, i) => `<svg class="leaf" viewBox="-60 -60 120 120" aria-hidden="true"><path class="${state}" style="--a:${ANGLES[i]}deg" d="${PETAL}" transform-origin="0 0"/></svg>`;
const FULL = Array(6).fill('yes');

const ICON = {
  save: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5h10a1 1 0 0 1 1 1V20l-6-4.2L6 20V5.5a1 1 0 0 1 1-1Z"/></svg>',
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  out: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 16 16.5 7.5M9.5 7h7.5v7.5"/></svg>',
  find: '<svg viewBox="0 0 24 24" aria-hidden="true" class="icon"><circle cx="11" cy="11" r="6"/><path d="m15.5 15.5 4 4"/></svg>',
};

/* ---------- State ---------- */
let bundle, vaultFile, open = [], culled = [];
let prefs = { ...defaultPrefs, ...store.get('prefs', {}) };
let decisions = store.get('decisions', {});
const filter = { q: '', type: '', where: '', sort: 'fit' };

const TYPE = { film: 'Film', tv: 'Television', commercial: 'Commercial', student: 'Student film', theatre: 'Theatre', dance: 'Dance', voice: 'Voice', background: 'Background', program: 'Program', agency: 'Agency' };
const day = (d) => new Intl.DateTimeFormat('en-CA', { day: 'numeric', month: 'long' }).format(new Date(`${d}T12:00`));
const status = (l) => decisions[l.id]?.s ?? bundle.decisions[l.id]?.s ?? null;
const lastRun = () => bundle.runs.at(-1).date;
const isNew = (l) => bundle.runs.length > 1 && l.found === lastRun() && !status(l); // everything is new on the first run
const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function due(l) {
  if (l.left === null) return l.dueText || (l.kind === 'agent' ? 'Open all year' : 'No closing date given');
  if (l.left === 0) return 'Closes today';
  if (l.left === 1) return 'Closes tomorrow';
  return l.left <= 14 ? `${l.left} days left` : l.dueText || `Closes ${day(l.deadline)}`;
}

function recompute() {
  ({ open, culled } = review(bundle.listings, bundle.profile, prefs, today()));
}
const roles = () => open.filter((l) => l.kind === 'role');
const agents = () => open.filter((l) => l.kind === 'agent');
const queue = () => roles().filter((l) => !status(l) && l.score >= (bundle.profile.reviewFrom ?? 0));
const byId = (id) => open.find((l) => l.id === id) || culled.find((l) => l.id === id);

function decide(id, s) {
  decisions = { ...decisions, [id]: { s, at: today() } };
  store.set('decisions', decisions);
}

/* ---------- Pieces ---------- */
const poster = (l, cls = '') => `
  <div class="poster ${cls}">
    <p class="by">${esc(l.company)}</p>
    <h2 ${cls ? 'id="sheet-title"' : ''}>${esc(l.title)}</h2>
    ${cls ? '' : `<p class="pickwhy">${esc(l.why)}</p>`}
    <p class="due">${esc(due(l))}</p>
    <div class="flower">${bloom(l.petals.map((p) => p.state))}</div>
  </div>`;

const facts = (l) => `<dl class="facts">${l.petals.map((p, i) => `
  <div>${leaf(p.state, i)}<dt>${esc(p.label)}</dt><dd>${esc(p.text)}</dd></div>`).join('')}</dl>`;

const row = (l, end) => `
  <li class="row" data-id="${esc(l.id)}">
    <div class="flower">${bloom(l.petals.map((p) => p.state))}</div>
    <div><h3><button data-open="${esc(l.id)}">${esc(l.title)}</button>${isNew(l) ? '<i class="new" title="New"></i><span class="sr">New</span>' : ''}</h3><p>${esc(l.part)}</p></div>
    <div class="where"><p class="meta">${esc(l.place)}</p>
    <p class="${l.left !== null && l.left <= 7 ? 'soon' : ''}">${esc(l.kind === 'agent' ? (l.union === 'both' ? 'Takes non-union actors' : 'Ask about non-union') : due(l))}</p></div>
    ${end}
  </li>`;

const saveBtn = (l) => {
  const on = ['saved', 'sent'].includes(status(l));
  return `<button class="round mark-btn" data-save="${esc(l.id)}" aria-pressed="${on}" aria-label="Save ${esc(l.title)}">${ICON.save}</button>`;
};

/* ---------- Views ---------- */
const views = {
  review() {
    const q = queue();
    return `
      <div class="head"><h1>${q.length ? `${count(q.length, 'pick')} to review` : 'All reviewed'}</h1>${q.length ? `<p>Best fit first, from the ${day(lastRun())} search</p>` : ''}</div>
      <div class="deck" id="deck">${deck(q)}</div>
      ${q.length ? key(q) : ''}`;
  },

  all() {
    const types = [...new Set(roles().map((l) => l.type))];
    return `
      <div class="head"><h1>All roles</h1></div>
      <div class="tools">
        <label class="search">${ICON.find}<span class="sr">Search roles</span><input id="q" type="search" placeholder="Search" value="${esc(filter.q)}" autocomplete="off"></label>
        ${pick('type', 'Kind of work', [['', 'Any kind'], ...types.map((t) => [t, TYPE[t]])])}
        ${pick('where', 'Location', [['', 'Anywhere'], ['local', bundle.profile.areaLabel || 'Near home'], ['ontario', 'In Ontario'], ['remote', 'From home']])}
        ${pick('sort', 'Order', [['fit', 'Best fit'], ['soon', 'Closing soon'], ['new', 'Newest'], ['paid', 'Paid first']])}
      </div>
      <div><ul class="group" id="list">${list()}</ul>
      ${bundle.watch?.length ? `<h2 class="sub">Coming up, not open yet</h2><ul class="group watch">${bundle.watch.map((w) => `<li><a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.title)}</a><span>${esc(w.detail)}</span><span>${esc(w.when)}</span></li>`).join('')}</ul>` : ''}
      ${culled.length ? `<details class="culled"><summary>${count(culled.length, 'listing')} ruled out</summary><ul class="group">${culled.map((l) => `<li><span>${esc(l.title)}</span><span>${esc(l.reason)}${l.reasonText ? `. ${esc(l.reasonText)}` : ''}</span></li>`).join('')}</ul></details>` : ''}</div>`;
  },

  saved() {
    const by = (s) => open.concat(culled.filter((l) => l.reason === 'Closed')).filter((l) => status(l) === s);
    const saved = by('saved').sort((a, b) => (a.left ?? 999) - (b.left ?? 999)), sent = by('sent'), passed = by('passed');
    const next = saved.find((l) => l.left !== null && l.left >= 0);
    if (!saved.length && !sent.length && !passed.length) return `
      <div class="done"><div class="flower unfurl">${bloom(Array(6).fill('ask'))}</div><h2>Nothing saved yet</h2><p>Save a role while reviewing and it waits here until you apply.</p><a class="btn main" href="#review">Review roles</a></div>`;
    const section = (title, items, end) => items.length ? `<section>${title ? `<h2 class="sub">${title}</h2>` : ''}<ul class="group">${items.map((l) => row(l, end(l))).join('')}</ul></section>` : '';
    return `
      <div class="head"><h1>${saved.length ? `${saved.length} to apply for` : 'Nothing waiting'}</h1>${next ? `<p>Next deadline is ${esc(next.title)}, ${day(next.deadline)}</p>` : ''}</div>
      <div>
      ${section('', saved, (l) => `<button class="btn" data-set="sent" data-for="${esc(l.id)}">Mark as sent</button>`)}
      ${section('Sent', sent, (l) => `<button class="btn" data-set="saved" data-for="${esc(l.id)}">Not sent</button>`)}
      ${section('Passed', passed, (l) => `<button class="btn" data-set="" data-for="${esc(l.id)}">Bring back</button>`)}
      </div>`;
  },

  agents() {
    const a = agents();
    return `
      <div class="head"><h1>${count(a.length, 'agency', 'agencies')} open to new talent</h1><p>${esc(bundle.profile.agentNote || '')}</p></div>
      <div><ul class="group">${a.map((l) => row(l, saveBtn(l))).join('')}</ul></div>`;
  },
};

const key = (q) => `<div class="key"><span>${leaf('yes', 0)}Meets your requirement</span><span>${leaf('ask', 0)}Not stated or worth checking</span>${q.some((l) => l.petals.some((p) => p.state === 'no')) ? `<span>${leaf('no', 0)}Doesn’t match</span>` : ''}</div>`;

const pick = (name, label, opts) => `<label class="pick"><span class="sr">${label}</span><select data-filter="${name}">${opts.map(([v, t]) => `<option value="${v}" ${filter[name] === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>`;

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
  return items.map((l) => row(l, saveBtn(l))).join('') || '<li class="none">No roles match. Try a wider search.</li>';
}

const card = (l, depth) => `
  <article class="card d${depth} f-${l.type} ${depth ? '' : 'unfurl'}" data-id="${esc(l.id)}" ${depth ? 'aria-hidden="true" inert' : ''}>
    ${poster(l)}
    <span class="verdict save">Save</span><span class="verdict pass">Pass</span>
    <div class="info">
      <p class="sum">${esc(l.summary)}</p>
      ${facts(l)}
      <div class="acts">
        <button class="btn" data-act="passed">Pass</button>
        <button class="btn main grow" data-act="saved">Save</button>
        <button class="btn" data-open="${esc(l.id)}">Details</button>
      </div>
    </div>
  </article>`;

function deck(q) {
  if (!q.length) {
    const n = roles().filter((l) => status(l) === 'saved').length;
    return `<div class="done"><div class="flower unfurl">${bloom(FULL)}</div><h2>${n ? `You kept ${count(n, 'role')}` : 'You’ve seen every pick'}</h2><p>New picks appear here after the next search.</p><a class="btn main" href="${n ? '#saved' : '#all'}">${n ? 'Go to saved' : 'Browse all roles'}</a></div>`;
  }
  return q.slice(0, 3).map((l, i) => card(l, i)).reverse().join('');
}

/* ---------- Navigation ---------- */
const TABS = ['review', 'all', 'saved', 'agents'];
let tab = null;

function show(name, animate = true) {
  const dir = Math.sign(TABS.indexOf(name) - TABS.indexOf(tab)) || 1;
  tab = name;
  const view = $('#view');
  view.innerHTML = views[name]();
  if (name === 'review') wireDeck();
  for (const a of document.querySelectorAll('.tabs a')) a.toggleAttribute('aria-current', a.dataset.tab === name), a.dataset.tab === name && a.setAttribute('aria-current', 'page');
  thumb();
  view.classList.remove('enter');
  if (animate) { view.style.setProperty('--dir', dir); void view.offsetWidth; view.classList.add('enter'); }
}
function thumb() {
  const a = $('.tabs a[aria-current]'), t = $('.thumb');
  if (a) { t.style.setProperty('--x', `${a.offsetLeft}px`); t.style.setProperty('--w', `${a.offsetWidth}px`); }
}
const route = () => {
  const name = TABS.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'review';
  if (name !== tab) { show(name); scrollTo({ top: 0 }); }
};
addEventListener('hashchange', () => bundle && route());
addEventListener('resize', thumb);

/* ---------- Deck ---------- */
function wireDeck() {
  const top = $('.card.d0');
  if (!top) return;
  let x0, y0, dx = 0, t0, live = false;
  const say = (v) => { $('.verdict.save', top).style.opacity = Math.max(0, Math.min(1, (v - 30) / 80)); $('.verdict.pass', top).style.opacity = Math.max(0, Math.min(1, (-v - 30) / 80)); };
  top.addEventListener('pointerdown', (e) => {
    if (e.button || e.target.closest('button,a') || (e.pointerType === 'mouse' && !e.target.closest('.poster'))) return;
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
  // The next card is already coming forward while this one leaves.
  const rest = queue(), d1 = $('.card.d1'), d2 = $('.card.d2');
  top.style.zIndex = 3;
  if (d1) d1.className = d1.className.replace('d1', 'd0');
  if (d2) d2.className = d2.className.replace('d2', 'd1');
  $('.head h1').textContent = rest.length ? `${count(rest.length, 'pick')} to review` : 'All reviewed';
  const from = top.style.transform || 'none', r = top.getBoundingClientRect();
  let to;
  if (s === 'saved') {
    const t = $('.tabs a[data-tab=saved]').getBoundingClientRect();
    to = `translate(${t.left + t.width / 2 - r.left - r.width / 2}px, ${t.top + t.height / 2 - r.bottom}px) scale(.05)`;
  } else to = `translate(${-innerWidth}px, 40px) rotate(-14deg)`;
  const fly = top.animate([{ transform: from, opacity: 1 }, { opacity: 1, offset: 0.7 }, { transform: to, opacity: 0 }], { duration: calm.matches ? 1 : 460, easing: s === 'saved' ? 'cubic-bezier(.5,0,.3,1)' : 'cubic-bezier(.4,0,.8,.6)', fill: 'forwards' });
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
  }
  busy = false;
  toast(s === 'saved' ? 'Saved' : 'Passed', 'Undo', () => { decide(l.id, null); recompute(); show(tab, false); const c = $('.card.d0'); if (c && !calm.matches) c.animate([{ transform: s === 'saved' ? 'translateY(-60px) scale(.9)' : 'translateX(-60vw) rotate(-10deg)', opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 650, easing: SPRING }); });
}
const bump = (el, cls) => { el.classList.remove(cls); void el.offsetWidth; el.classList.add(cls); };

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

/* ---------- Detail sheet ---------- */
const sheet = $('#sheet');
let source = null;

function sheetHtml(l) {
  const s = status(l), agent = l.kind === 'agent';
  const dates = [['Auditions', l.auditions], [agent ? '' : 'Work dates', l.shoots], ['Languages', l.languages]].filter(([k, v]) => k && v);
  return `
    ${poster(l, 'unfurl')}
    <button class="close" data-close aria-label="Close">${ICON.close}</button>
    <div class="scroll" tabindex="-1">
      <p class="sum">${esc(l.summary)}</p>
      ${facts(l)}
      <h3>${agent ? 'Why them' : 'Why this one'}</h3><p>${esc(l.why)}</p>
      ${l.cautions?.length ? `<h3>Check first</h3><ul class="cautions">${l.cautions.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
      ${dates.length ? `<h3>Dates and details</h3><dl class="facts plain">${dates.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>` : ''}
      <h3>How to apply</h3><p>${esc(l.apply.how)}</p>
      ${l.deadline ? `<button class="link" data-ics="${esc(l.id)}">Add the deadline to your calendar</button>` : ''}
      ${l.pitch ? `<h3>A note you can send</h3><p class="note" id="pitch">${esc(l.pitch)}\n\n</p><button class="link" data-copy="pitch">Copy note</button>` : ''}
      <p class="fine">Leave your home address, phone number and SIN out of any application. Found on ${esc(l.source)}, last checked ${day(l.checked)}.</p>
      <div class="acts">
        <a class="btn main grow" href="${esc(l.apply.url)}" target="_blank" rel="noopener noreferrer">${agent ? 'Open agency page' : 'Open listing'}${ICON.out}</a>
        <button class="btn" data-sheet-save="${esc(l.id)}">${s === 'saved' || s === 'sent' ? 'Remove' : 'Save'}</button>
      </div>
    </div>`;
}

const tag = (el, on) => { if (el) el.style.viewTransitionName = on ? 'card' : ''; };
async function morph(from, change, to) {
  if (!document.startViewTransition || calm.matches) { change(); return; }
  tag(from, true);
  const vt = document.startViewTransition(() => { tag(from, false); change(); tag(to(), true); });
  vt.ready.catch(() => {}); // a resize mid-transition skips it
  try { await vt.finished; } catch { /* skipped */ }
  tag(from, false); tag(to(), false);
}
function openSheet(id, el) {
  const l = byId(id);
  source = el;
  sheet.className = `f-${l.type}`;
  morph(el, () => { sheet.innerHTML = sheetHtml(l); sheet.showModal(); }, () => sheet);
}
function closeSheet() {
  const back = source?.isConnected ? source : null;
  morph(sheet, () => { sheet.close(); }, () => back);
}
for (const d of [sheet, $('#settings')]) {
  for (const t of ['wheel', 'touchmove']) d.addEventListener(t, (e) => { if (e.target === d) e.preventDefault(); }, { passive: false }); // keep the page behind still
  d.addEventListener('cancel', (e) => { e.preventDefault(); d === sheet ? closeSheet() : d.close(); });
  d.addEventListener('click', (e) => { if (e.target === d) { const r = d.getBoundingClientRect(); if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) d === sheet ? closeSheet() : d.close(); } });
}

/* ---------- Settings ---------- */
const PREFS = [['unpaid', 'Unpaid and student work in Ontario'], ['stage', 'Stage work'], ['programs', 'Training and programs'], ['unstatedUnion', 'Roles that don’t state union status']];
function openSettings() {
  $('#settings').innerHTML = `
    <button class="close" data-close-settings aria-label="Close">${ICON.close}</button>
    <h2 id="settings-title">Settings</h2>
    <h3>Show</h3>
    <div class="group">${PREFS.map(([k, t]) => `<label class="switch-row"><span>${t}</span><input type="checkbox" class="switch" data-pref="${k}" ${prefs[k] ? 'checked' : ''}></label>`).join('')}</div>
    <h3>Next search</h3>
    <div class="group"><button data-brief>Copy my choices for Claude</button></div>
    <p>Paste this into Claude Code. It records what you saved, sent and passed on, then searches again with that in mind.</p>
    <h3>Privacy</h3>
    <div class="group"><button data-lock>Lock now</button></div>
    <p>Your choices are kept on this device only. Listings and your profile are encrypted until you unlock them.</p>`;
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
  t.classList.add('on');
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
document.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b || !bundle) return;
  const d = b.dataset;
  if (d.act) act(d.act);
  else if (d.open) openSheet(d.open, b.closest('.row,.card'));
  else if (d.save) {
    const l = byId(d.save), on = ['saved', 'sent'].includes(status(l));
    decide(l.id, on ? null : 'saved');
    b.setAttribute('aria-pressed', !on); bump(b, 'pop'); if (!on) bump($('.tabs a[data-tab=saved]'), 'bump');
  } else if ('set' in d) { const prev = status(byId(d.for)); decide(d.for, d.set || null); show(tab, false); toast(d.set === 'sent' ? 'Marked as sent. Good luck!' : 'Moved', 'Undo', () => { decide(d.for, prev); show(tab, false); }); }
  else if (d.sheetSave) { const on = ['saved', 'sent'].includes(status(byId(d.sheetSave))); decide(d.sheetSave, on ? null : 'saved'); const id = d.sheetSave; show(tab, false); source = $(`.row[data-id="${id}"],.card[data-id="${id}"]`); b.textContent = on ? 'Save' : 'Remove'; bump($('.tabs a[data-tab=saved]'), 'bump'); }
  else if ('close' in d) closeSheet();
  else if ('closeSettings' in d) $('#settings').close();
  else if (d.copy) copy($(`#${d.copy}`).textContent.trim(), (m) => { b.textContent = m; setTimeout(() => { b.textContent = 'Copy note'; }, 1800); });
  else if (d.ics) calendar(byId(d.ics));
  else if ('brief' in d) copy(brief(), (m) => { b.textContent = m; setTimeout(() => { b.textContent = 'Copy my choices for Claude'; }, 1800); });
  else if ('lock' in d) forget().then(() => location.reload());
  else if (b.id === 'open-settings') openSettings();
});
document.addEventListener('input', (e) => { if (e.target.id === 'q') { filter.q = e.target.value; relist(); } });
document.addEventListener('change', (e) => {
  const { filter: f, pref: p } = e.target.dataset;
  if (f) { filter[f] = e.target.value; relist(); }
  if (p) { prefs = { ...prefs, [p]: e.target.checked }; store.set('prefs', prefs); recompute(); show(tab, false); }
});
document.addEventListener('keydown', (e) => {
  if (tab !== 'review' || document.querySelector('dialog[open]') || e.metaKey || e.ctrlKey || e.altKey || e.target.closest('input,select')) return;
  if (e.key === 'ArrowRight') act('saved');
  if (e.key === 'ArrowLeft') act('passed');
});

/* ---------- Unlock ---------- */
const lockBloom = $('#lock-bloom'), pass = $('#pass');
const openness = (o) => { $('.bloom', lockBloom).style.setProperty('--o', o); };

async function enter(key, quiet) {
  bundle = await openVault(vaultFile, key);
  recompute();
  $('#mark').innerHTML = bloom(FULL);
  if (!quiet) { lockBloom.classList.remove('work', 'idle'); openness(1); await wait(calm.matches ? 0 : 620); }
  const swap = () => {
    $('#lock').remove(); $('#app').hidden = false; route(); thumb();
    $('#mark').style.viewTransitionName = 'bloom';
  };
  if (quiet || !document.startViewTransition || calm.matches) swap();
  else {
    lockBloom.style.viewTransitionName = 'bloom'; // the open flower becomes the mark in the corner
    const vt = document.startViewTransition(swap);
    vt.ready.catch(() => {});
    try { await vt.finished; } catch { /* skipped */ }
  }
  $('#mark').style.viewTransitionName = '';
}

pass.addEventListener('input', () => {
  $('#lock-msg').textContent = '';
  lockBloom.classList.toggle('idle', !pass.value);
  openness(pass.value ? Math.min(0.72, 0.36 + pass.value.length * 0.014) : '');
});

$('#lock-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!pass.value || lockBloom.classList.contains('work')) return;
  if (!vaultFile) { $('#lock-msg').textContent = 'Could not reach the listings. Check your connection and reload.'; return; }
  lockBloom.classList.remove('no', 'idle'); lockBloom.classList.add('work');
  try {
    const key = await deriveKey(pass.value, vaultFile), stay = $('#stay').checked;
    await enter(key);
    if (stay) remember(key, vaultFile.salt);
  } catch (err) {
    if (err?.name !== 'OperationError') console.error(err);
    lockBloom.classList.remove('work'); bump(lockBloom, 'no'); openness('');
    $('#lock-msg').textContent = err?.name === 'OperationError' ? 'That passphrase didn’t work' : 'Something went wrong opening the listings';
    pass.select();
  }
});

lockBloom.innerHTML = bloom(FULL);
lockBloom.classList.add('idle');
try {
  vaultFile = globalThis.CALLBOARD_VAULT ?? await (await fetch('vault.json', { cache: 'no-cache' })).json();
  const kept = await recall();
  if (kept && kept.salt === vaultFile.salt) await enter(kept.key, true).catch(() => forget());
} catch { if (!vaultFile) $('#lock-msg').textContent = 'Could not reach the listings. Check your connection and reload.'; }
if (!bundle && matchMedia('(hover: hover)').matches) pass.focus();
