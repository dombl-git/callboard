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

/* ---------- Paper and ink ---------- */
// The colour of the paper is the kind of work: blush for stage, sage for screen and voice, ivory for the rest.
const STOCK = { theatre: 'blush', dance: 'blush', film: 'sage', tv: 'sage', commercial: 'sage', student: 'sage', voice: 'sage' };
const stock = (l) => STOCK[l.type] ?? '';
const SAYS = { yes: 'matches', ask: 'worth asking', no: 'doesn’t match' };
const INK = { yes: 'M4 13.5c2 1.7 3.6 3.6 5 6C11.5 13 15.5 7.5 20.5 4', ask: 'M7.5 8.2C7.6 5 10 3.4 12.5 3.6c2.7.2 4.5 2 4.3 4.4-.3 3.2-4.4 3.4-4.6 7.2M12 20.3l.1.1', no: 'M5 5.5C9.5 9.5 14 14 18.5 19.5M18 5C14 9 9.5 14.5 6 19.5' };
const mark = (state) => `<svg class="mark ${state}" viewBox="0 0 24 24" aria-hidden="true"><path d="${INK[state]}"/></svg>`;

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

const recompute = () => { ({ open, culled } = review(bundle.listings, bundle.profile, prefs, today())); };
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
const ASK = { age: 'ages', place: 'location', pay: 'pay', union: 'the union', part: 'the part', skills: 'skills' };
const and = (a) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
const but = (l) => { // what's left once the matches are counted
  const of = (state) => and(l.facts.filter((p) => p.state === state).map((p) => ASK[p.key]));
  return [of('no') && `but not ${of('no')}`, of('ask') && `ask about ${of('ask')}`].filter(Boolean).join(', ');
};
const matched = (l) => l.matched === 6 ? 'All 6 match' : `${l.matched} of 6 match`;
const heart = (l) => `<button class="heart" data-save="${esc(l.id)}" aria-pressed="${kept(l)}" aria-label="Save ${esc(l.title)}">${ICON.heart}</button>`;
const name = (l) => `<h3><button data-open="${esc(l.id)}">${esc(l.title)}</button>${isNew(l) ? '<span class="new">New</span>' : ''}</h3>`;
const fact = (l, key) => esc(l.facts.find((p) => p.key === key).text);

const COLS = { role: ['Role', 'Kind', 'Where', 'Pay', 'Closes', 'Match'], agent: ['Agency', 'Where', 'Union', 'Fees'] };
const cols = (kind) => `<div class="cols" aria-hidden="true">${COLS[kind].map((c) => `<span>${c}</span>`).join('')}</div>`;
const row = (l) => `<li class="row" data-id="${esc(l.id)}">
    <div class="what">${name(l)}<p class="part">${esc(l.part)}</p></div>
    ${l.kind === 'agent' ? '' : `<p class="cell kind">${TYPE[l.type]}</p>`}<p class="cell">${esc(l.place)}</p>
    ${l.kind === 'agent' ? `<p class="cell">${fact(l, 'union')}</p>` : ''}<p class="cell pay">${fact(l, 'pay')}</p>
    ${l.kind === 'agent' ? '' : `<p class="cell ${soon(l) ? 'soon' : ''}">${esc(due(l))}</p><p class="cell">${l.matched} of 6${but(l) && ` <small>${but(l)[0].toUpperCase() + but(l).slice(1)}</small>`}</p>`}${heart(l)}
  </li>`;
const tile = (l) => `<div class="tile ${l.deadline ? '' : 'any'}">${l.deadline ? `<span class="sr">Closes </span><span>${new Intl.DateTimeFormat('en-CA', { month: 'short' }).format(new Date(`${l.deadline}T12:00`)).replace('.', '')}</span><b>${+l.deadline.slice(8)}</b>` : 'Any time'}</div>`;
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
        <div class="feed paper">${cols('role')}<ul id="list">${list()}</ul></div>
        <div id="more">${more()}</div>
      </section>`;
  },

  saved() {
    const by = (s) => open.concat(culled.filter((l) => l.reason === 'Closed')).filter((l) => status(l) === s).sort((a, b) => (a.left ?? 999) - (b.left ?? 999));
    const saved = by('saved'), sent = by('sent');
    if (!saved.length && !sent.length) return `
      <div class="head"><h1>Nothing saved yet</h1></div>
      <div class="done paper"><p>Save a role and it waits here until you apply.</p><a class="btn main" href="#roles">Find roles</a></div>`;
    return `
      <div class="head"><div><h1>${saved.length ? `${saved.length} to apply for` : 'All sent'}</h1>${saved.length ? '<p>Soonest first. Tick each one off once you’ve applied.</p>' : ''}</div></div>
      <div class="lists ${saved.length && sent.length ? 'two' : ''}">${saved.length ? `<section>${sent.length ? '<h2>To send</h2>' : ''}<ul class="sheaf paper">${saved.map((l) => todo(l, false)).join('')}</ul></section>` : ''}
      ${sent.length ? `<section>${saved.length ? '<h2>Sent</h2>' : ''}<ul class="sheaf sent paper">${sent.map((l) => todo(l, true)).join('')}</ul></section>` : ''}</div>`;
  },

  agents() {
    const a = agents();
    return `
      <div class="head"><div><h1>${count(a.length, 'agency', 'agencies')} to try</h1><p>${esc(bundle.profile.agentNote || '')}</p></div></div>
      <div class="feed agents paper">${cols('agent')}<ul>${a.map(row).join('')}</ul></div>`;
  },
};
const pickTitle = (q) => q.length ? `${count(q.length, 'pick')} to review` : 'All caught up';
const ROOM = 6; // notices on the board at once; the next goes up when one comes down
const note = (q) => q.length ? `<p class="hand">best fit first, searched ${day(lastRun())}</p>` : '';
const picks = (q = queue()) => `
  <div class="head"><h1>${pickTitle(q)}</h1>${note(q)}</div>
  <ul class="board" id="board">${board(q)}</ul>`;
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

const notice = (l, i) => `
  <li class="notice paper ${stock(l)}" data-id="${esc(l.id)}" style="--i:${i}">
    <p class="meta-line"><span>${TYPE[l.type]}</span><span class="${soon(l) ? 'soon' : ''}">${esc(due(l))}</span></p>
    <h2><button data-open="${esc(l.id)}">${esc(l.title)}</button></h2><p class="byline">${esc(l.company)}</p>
    <p class="sum">${esc(l.summary)}</p>
    <dl class="bits">${['part', 'place', 'pay'].map((k) => `<div><dt>${k === 'place' ? 'Where' : k === 'pay' ? 'Pay' : 'Part'}</dt><dd>${fact(l, k)}</dd></div>`).join('')}</dl>
    <p class="hand fit">${matched(l)}${but(l) && `, ${but(l)}`}</p>
    <div class="acts"><button class="btn main" data-act="saved" data-for="${esc(l.id)}">${ICON.heart}Save</button><button class="btn" data-act="passed" data-for="${esc(l.id)}">Pass</button><button class="link" data-open="${esc(l.id)}">Read more</button></div>
  </li>`;
function board(q) {
  if (q.length) return q.slice(0, ROOM).map(notice).join('');
  const n = open.filter((l) => status(l) === 'saved').length;
  return `<li class="done paper"><p>${n ? `You have ${count(n, 'application')} to send. ` : ''}New picks go up here after the next search.</p>${n ? '<a class="btn main" href="#saved">Go to saved</a>' : ''}</li>`;
}
/** Brings the board up to date. Notices that stay glide to their new place, and new ones are put up. */
function repin(anchor) {
  const ul = $('#board'), q = queue(), want = q.slice(0, ROOM), y = anchor?.getBoundingClientRect().top;
  const was = new Map($$('.notice', ul).map((e) => [e.dataset.id, e.getBoundingClientRect()]));
  $('#picks h1').textContent = pickTitle(q);
  if (!want.length) { ul.innerHTML = board(q); $('#picks .head .hand')?.remove(); }
  else {
    for (const e of $$('.notice', ul)) if (!want.some((l) => l.id === e.dataset.id)) e.remove();
    want.forEach((l, i) => { const at = ul.children[i]; if (at?.dataset.id !== l.id) { at ? at.insertAdjacentHTML('beforebegin', notice(l, i)) : ul.insertAdjacentHTML('beforeend', notice(l, i)); } });
  }
  if (anchor) scrollBy({ top: anchor.getBoundingClientRect().top - y, behavior: 'instant' });
  if (calm.matches || anchor) return;
  for (const e of $$('.notice', ul)) {
    const a = was.get(e.dataset.id), b = e.getBoundingClientRect();
    if (!a) e.animate([{ opacity: 0, transform: 'translateY(-30px) rotate(3deg)' }, { opacity: 1, transform: 'none' }], { duration: 620, delay: 160, easing: SPRING, fill: 'backwards' });
    else if (Math.abs(a.left - b.left) + Math.abs(a.top - b.top) > 2) e.animate([{ transform: `translate(${a.left - b.left}px, ${a.top - b.top}px)` }, { transform: 'none' }], { duration: 560, easing: SETTLE });
  }
}

/* ---------- Navigation ---------- */
const TABS = ['roles', 'saved', 'agents'];
let tab = null;

function show(name, animate = true) {
  const dir = Math.sign(TABS.indexOf(name) - TABS.indexOf(tab)) || 1;
  tab = name;
  const view = $('#view'), y = scrollY;
  view.innerHTML = views[name]();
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

/* ---------- Taking a notice down ---------- */
async function act(id, s) {
  const el = $(`.notice[data-id="${id}"]`);
  if (!el || el.inert) return;
  el.inert = true; decide(id, s);
  if (!calm.matches) { // a copy leaves, so the board can close up at the same moment
    const r = el.getBoundingClientRect(), ghost = el.cloneNode(true);
    ghost.removeAttribute('data-id'); Object.assign(ghost.style, { position: 'absolute', left: `${r.left}px`, top: `${r.top}px`, width: `${el.offsetWidth}px`, height: `${el.offsetHeight}px`, margin: 0 });
    $('#bits').append(ghost);
    let go;
    if (s === 'saved') { // lifted off, then folded away into the Saved tab
      const t = $('.tabs a[data-tab=saved]').getBoundingClientRect();
      go = ghost.animate([{ transform: 'none' }, { transform: 'translateY(-14px) scale(1.03) rotate(1.5deg)', offset: .28, easing: 'cubic-bezier(.55,0,.35,1)' }, { opacity: 1, offset: .88 }, { transform: `translate(${t.left + t.width / 2 - r.left - r.width / 2}px, ${t.top + t.height / 2 - r.top - r.height / 2}px) rotate(9deg) scale(.05)`, opacity: 0 }], { duration: 780, fill: 'forwards' });
    } else { // the tape gives at one corner, and it drops
      ghost.style.transformOrigin = '18% 0';
      go = ghost.animate([{ transform: 'none' }, { transform: 'rotate(7deg)', offset: .3, easing: 'cubic-bezier(.45,0,.85,.55)' }, { opacity: 1, offset: .8 }, { transform: `translate(-60px, ${innerHeight - r.top + 80}px) rotate(24deg)`, opacity: .6 }], { duration: 720, fill: 'forwards' });
    }
    go.finished.then(() => { ghost.remove(); if (s === 'saved') bump($('.tabs a[data-tab=saved]'), 'bump'); });
  }
  repin(); relist(); $('#more').innerHTML = more();
  toast(s === 'saved' ? 'Saved' : 'Passed', 'Undo', () => { decide(id, null); if (tab === 'roles') { repin(); relist(); $('#more').innerHTML = more(); } else show(tab, false); });
}

/* ---------- Sent: a butterfly carries it off ---------- */
function flyOff(x, y) {
  if (calm.matches) return;
  $('#bits').insertAdjacentHTML('beforeend', '<i class="fly away"><b></b><b></b></i>');
  const el = $('#bits').lastElementChild, side = x < innerWidth / 2 ? 1 : -1, at = (dx, dy, turn, k = 1) => ({ transform: `translate(${x - 37 + dx * side}px, ${y - 16 + dy}px) rotate(${turn * side}deg) scale(${k})` });
  el.animate([{ ...at(0, 0, 0, .3), opacity: 0 }, { ...at(26, -46, 24), opacity: 1, offset: .16 }, { ...at(130, -84, 48), offset: .38 }, { ...at(190, -230, 12), offset: .62 }, { ...at(420, -y - 90, 40), opacity: 1 }], { duration: 2300, easing: 'ease-in-out', fill: 'both' }).finished.then(() => el.remove());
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
  return `<div class="letter ${stock(l)}">
    <button class="close" data-close aria-label="Close">${ICON.close}</button>
    <div class="scroll" tabindex="-1">
      <div class="top">${dueLine(l)}<h2 id="sheet-title">${esc(l.title)}</h2><p class="byline">${esc(l.company)}</p></div>
      <div class="side"><p class="hand">${matched(l)}</p><dl class="facts">${l.facts.map((p) => `<div>${mark(p.state)}<dt>${esc(p.label)}<span class="sr"> (${SAYS[p.state]})</span></dt><dd>${esc(p.text)}</dd></div>`).join('')}</dl></div>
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
    <button class="btn" data-lock>Lock the site</button></section></div></div>`;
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
  if (d.act) act(d.for, d.act);
  else if (d.open) openSheet(d.open, b.closest('.row,.notice'));
  else if (d.save) {
    const l = byId(d.save), on = kept(l);
    decide(l.id, on ? null : 'saved'); if (tab === 'roles') repin(b);
    b.setAttribute('aria-pressed', !on); bump(b, 'pop');
    if (!on) bump($('.tabs a[data-tab=saved]'), 'bump');
  } else if ('set' in d) {
    const prev = status(byId(d.for)), r = b.getBoundingClientRect();
    const go = () => { show(tab, false); $(`[data-for="${d.for}"]`)?.focus({ preventScroll: true }); toast(d.set === 'sent' ? 'Sent. Good luck!' : d.set ? 'Back on the list' : prev === 'saved' ? 'Removed' : 'Back in review', 'Undo', () => { decide(d.for, prev); show(tab, false); }); };
    decide(d.for, d.set || null);
    if (d.set === 'sent') { b.setAttribute('aria-checked', 'true'); flyOff(r.left + 16, r.top + 16); setTimeout(go, calm.matches ? 0 : 420); } else go();
  } else if (d.step) {
    const id = d.for, r = b.getBoundingClientRect();
    decide(id, d.step); show(tab, false);
    source = $(`[data-id="${id}"]`); b.outerHTML = nextStep(byId(id)); $('[data-step]')?.focus(); bump($('.tabs a[data-tab=saved]'), 'bump');
    if (d.step === 'sent') { toast('Sent. Good luck!'); flyOff(r.left + r.width / 2, r.top); }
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
/* ---------- The way in ---------- */
const lock = $('#lock-form'), body = document.body, pass = $('#pass'), msg = (t) => { $('#lock-msg').textContent = t; };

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
  $('#app').hidden = $('#tabs').hidden = false; route();
  if (quiet || calm.matches) { body.classList.remove('locked'); lock.remove(); return; }
  // One move: the page rises, the roses part and settle behind it, and the title travels up to its place.
  scrollTo(0, 0); void body.offsetWidth;
  body.classList.replace('locked', 'opening');
  await wait(2300);
  body.classList.remove('opening'); lock.remove();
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

Promise.race([Promise.all($$('.scene img').map((i) => i.decode().catch(() => {}))), wait(4000)]).then(() => $('.scene').classList.add('ready'));

try {
  vaultFile = await loadVault();
  const found = await recall();
  if (!bundle && !lock.classList.contains('trying') && found && found.salt === vaultFile.salt) await enter(found.key, true).catch(() => forget());
} catch { if (!vaultFile) msg(OFFLINE); }
if (!bundle && document.activeElement !== pass && matchMedia('(hover: hover)').matches) pass.focus();
