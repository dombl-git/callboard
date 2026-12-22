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
const SAYS = { yes: 'matches', ask: 'to check', no: 'no match' };

// One small drawing for each fact and each kind of work, the same everywhere it appears.
const DRAW = {
  age: 'M5 20h14v-6.500q0-1.500-1.500-1.500h-11Q5 12 5 13.500ZM5 16q2.300 1.800 4.700 0 2.300 1.800 4.600 0 2.400 1.800 4.700 0M12 12V8.500M12 6.300q-1.300-1.400 0-3.300 1.300 1.900 0 3.300Z',
  place: 'M12 21q-6.500-6.600-6.500-11a6.500 6.500 0 0 1 13 0q0 4.400-6.500 11ZM12 12.300a2.300 2.300 0 1 0 0-4.600 2.300 2.300 0 0 0 0 4.600Z',
  pay: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM15 9q-.8-1.700-3-1.700-2.900 0-2.900 2.200 0 1.900 2.900 2.400 3.100.5 3.100 2.500 0 2.300-3.100 2.300-2.300 0-3.200-1.800M12 5.600v12.800',
  union: 'M3.500 6h17v12.500h-17ZM8.500 12.200a1.900 1.900 0 1 0 0-3.800 1.900 1.900 0 0 0 0 3.800ZM5.700 16q.4-2.300 2.800-2.300t2.800 2.300M14 10h4M14 13.500h4',
  part: 'M5 4.500q7 2.600 14 0 1.500 16-7 16.500-8.500-.5-7-16.500ZM8.200 10q1.200-1.300 2.500 0M13.300 10q1.300-1.300 2.500 0M8.700 14q3.300 3.600 6.600 0',
  skills: 'm12 3 2.700 5.900 6.300.7-4.700 4.300 1.300 6.300-5.600-3.200-5.600 3.200 1.300-6.300L3 9.600l6.300-.7Z',
  theatre: 'M2.500 4h19M4 4v16h4.500q.2-4.800-1.800-8Q10.600 9.800 11 4M20 4v16h-4.500q-.2-4.800 1.800-8Q13.400 9.800 13 4',
  when: 'M4 6h16v14H4ZM4 10.500h16M8.500 3.500v4M15.500 3.500v4',
  dance: 'M9 18V6l10-2v11.500M9 18a2.600 2.600 0 1 1-5.200 0 2.600 2.600 0 0 1 5.200 0ZM19 15.500a2.600 2.600 0 1 1-5.200 0 2.600 2.600 0 0 1 5.200 0Z',
  film: 'M3.500 11h11.500v8.500H3.500ZM15 14l5.500-2.800v8L15 16.500M6.500 11a2.900 2.900 0 1 1 .1 0M12.200 11a2.200 2.200 0 1 1 .1 0',
  tv: 'M3.500 7.500h17V19h-17ZM8.500 3.500 12 7.200l3.500-3.700M7.500 21.500 8 19M16.500 21.500 16 19',
  student: 'M4 10.500h16V20H4ZM4 10.500 3.300 7.300 19 4l.7 3.200ZM8 6.300l2.500 2.800M13 5.200l2.500 2.900',
  commercial: 'M3.500 10v4.500h3.300L16.500 19V5.500L6.800 10ZM7.500 14.500 9 20h2.500L10.300 16M19.500 9.500q1.500 2.700 0 5.500',
  voice: 'M12 14.500a3.500 3.500 0 0 0 3.500-3.500V6.500a3.500 3.500 0 0 0-7 0V11a3.500 3.500 0 0 0 3.500 3.500ZM5.500 11q0 6.500 6.500 6.500t6.500-6.500M12 17.500V21M8.500 21h7',
  background: 'M8.500 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6ZM2.500 19.500q.5-5.500 6-5.500t6 5.500M16 11.500a2.500 2.500 0 1 0-.8-4.800M17 14q4 .5 4.500 5',
  program: 'M12 6.500Q8 3.700 3.500 5v13.500Q8 17.200 12 20q4-2.800 8.500-1.500V5Q16 3.700 12 6.500ZM12 6.500V20',
  agency: 'M3.500 8h17v11.500h-17ZM8.500 8V4.500h7V8M3.500 12.500q8.500 4 17 0',
};
const glyph = (k) => `<svg class="glyph" viewBox="0 0 24 24" aria-hidden="true"><path d="${DRAW[k]}"/></svg>`;

const HEART = 'M12 21C5.500 16.500 2.600 12.700 3.100 9 3.700 5 8.800 4 12 8.200 15.200 4 20.300 5 20.900 9 21.400 12.700 18.500 16.500 12 21Z';
const ICON = {
  heart: `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${HEART}"/></svg>`,
  close: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg>',
  find: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.500" cy="10.500" r="6"/><path d="m15 15 5 5"/></svg>',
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
const ASK = { age: 'ages', place: 'location', pay: 'pay', union: 'union', part: 'part', skills: 'skills' };
const and = (a) => a.length < 2 ? a.join('') : `${a.slice(0, -1).join(', ')} and ${a.at(-1)}`;
const but = (l) => { // what's left once the matches are counted
  const of = (state) => and(l.facts.filter((p) => p.state === state).map((p) => ASK[p.key]));
  return [of('no') && `no match on ${of('no')}`, of('ask') && `check ${of('ask')}`].filter(Boolean).join(', ');
};
const matched = (l) => l.matched === 6 ? 'All 6 match' : `${l.matched} of 6 match`;
/** The flower. Each petal is one fact, always in the same place, so its shape can be read at a glance. */
const bloom = (l, marks = true) => `<span class="bloom" role="img" aria-label="${matched(l)}${but(l) && `, ${but(l)}`}">${l.facts.map((p, n) => `<i class="petal ${p.state}" style="--n:${n}">${marks && p.state !== 'no' ? glyph(p.key) : ''}</i>`).join('')}<b></b></span>`;
const KEY = `<ul class="key">${Object.entries(SAYS).map(([k, t]) => `<li><i class="petal ${k}"></i>${t}</li>`).join('')}</ul>`;

const heart = (l) => `<button class="heart" data-save="${esc(l.id)}" aria-pressed="${kept(l)}" aria-label="Save ${esc(l.title)}">${ICON.heart}</button>`;
const name = (l) => `<h3><button data-open="${esc(l.id)}">${esc(l.title)}</button>${isNew(l) ? '<span class="new">New</span>' : ''}</h3>`;
const fact = (l, key) => esc(l.facts.find((p) => p.key === key).text);
const kind = (l) => `<p class="kind">${glyph(l.type)}${TYPE[l.type]}</p>`;
/** Pay in a word or two: the amount if there is one. The full wording is on the card. */
const pay = (l) => { const t = l.facts.find((p) => p.key === 'pay').text; return esc((l.pay?.status === 'paid' && t.match(/(?:US)?\$[\d,.]*\d/)?.[0]) || t.split(/[,.](?:\s|$)/)[0]); };
const month = (iso) => new Intl.DateTimeFormat('en-CA', { month: 'short' }).format(new Date(`${iso}T12:00`)).replace('.', '');
const shortDue = (l) => (l.deadline ? `${month(l.deadline)} ${+l.deadline.slice(8)}` : 'Any time');
const tile = (l) => `<div class="tile ${l.deadline ? '' : 'any'}"><p class="sr">${esc(due(l))}</p>${l.deadline ? `<span aria-hidden="true">${month(l.deadline)}</span><b aria-hidden="true">${+l.deadline.slice(8)}</b>` : '<i aria-hidden="true">Any time</i>'}</div>`;
const when = (l) => `<div class="when">${tile(l)}<span aria-hidden="true">${!l.deadline ? '' : l.left <= 14 ? ['today', 'tomorrow'][l.left] ?? `${l.left} days` : /^Audition/.test(l.dueText) ? 'auditions' : 'closes'}</span></div>`;

const COLS = { role: ['', 'Role', 'Where', 'Pay', 'Closes', 'Match', ''], agent: ['', 'Agency', 'Where', 'Union', 'Fees', 'Match', ''] };
const cols = (k) => `<div class="cols" aria-hidden="true">${COLS[k].map((c) => `<span>${c}</span>`).join('')}</div>`;
const cell = (key, text, cls = '') => `<p class="cell ${cls}">${glyph(key)}<span>${text}</span></p>`;
const row = (l) => `<li class="row" data-id="${esc(l.id)}">
    <span class="dot ${stock(l)}" title="${TYPE[l.type]}">${glyph(l.type)}</span>
    <div class="what">${name(l)}<p class="part">${esc(l.part)}</p></div>
    ${cell('place', esc(l.place))}${l.kind === 'agent' ? cell('union', fact(l, 'union')) + cell('pay', fact(l, 'pay')) : `${cell('pay', pay(l), 'pay')}${cell('when', shortDue(l), `closes ${soon(l) ? 'soon' : ''}`)}${tile(l)}`}
    ${bloom(l, false)}${heart(l)}
  </li>`;
const todo = (l, sent) => `
  <li class="row" data-id="${esc(l.id)}">
    <button class="check" role="checkbox" aria-checked="${sent}" data-set="${sent ? 'saved' : 'sent'}" data-for="${esc(l.id)}" aria-label="Sent my application for ${esc(l.title)}"></button>
    ${sent ? '' : tile(l)}<div>${name(l)}<p class="part">${esc(l.part)}</p>${sent ? `<p class="date">Sent ${day((decisions[l.id] ?? bundle.decisions[l.id]).at)}</p>` : `<p class="${soon(l) ? 'soon' : ''}">${esc(l.place)}${l.dueText || soon(l) ? `. ${esc(due(l))}` : ''}</p>`}</div>
    ${sent ? '<i class="sent-plane"></i>' : `<div class="acts"><a class="btn main" href="${esc(l.apply.url)}" target="_blank" rel="noopener noreferrer">Open listing</a><button class="link" data-set="" data-for="${esc(l.id)}">Remove</button></div>`}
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
        <div class="bar"><div><h2 class="sub">All open roles</h2><p class="hand">searched ${day(lastRun())}</p></div><div class="tools">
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
      <div class="head"><div><h1>${count(a.length, 'agency', 'agencies')} to try</h1><p>${esc(bundle.profile.agentNote || '')}</p></div>${KEY}</div>
      <div class="feed agents paper">${cols('agent')}<ul>${a.map(row).join('')}</ul></div>`;
  },
};
const pickTitle = (q) => q.length ? `${count(q.length, 'pick')} to review` : 'All caught up';
const ROOM = 6; // notices on the board at once; the next goes up when one comes down
const picks = (q = queue()) => `
  <div class="head"><h1>${pickTitle(q)}</h1>${q.length ? KEY : ''}</div>
  <ul class="board" id="board">${board(q)}</ul>`;
const more = () => `${bundle.watch?.length ? `<h2 class="sub">Coming up</h2><ul class="ahead">${bundle.watch.map((w) => `<li><a href="${esc(w.url)}" target="_blank" rel="noopener noreferrer">${esc(w.title)}</a><p>${esc(w.detail)}</p><p class="date">${esc(w.when)}</p></li>`).join('')}</ul>` : ''}${[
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
    <div class="top"><div>${kind(l)}<h2><button data-open="${esc(l.id)}">${esc(l.title)}</button></h2><p class="byline">${esc(l.part)}</p></div>${when(l)}</div>
    <div class="fit blooming">${bloom(l)}<ul class="bits">${['place', 'pay'].map((k) => `<li>${glyph(k)}<span>${fact(l, k)}</span></li>`).join('')}<li class="hand">${but(l) || 'all six match!'}</li></ul></div>
    <div class="acts">${stick('passed', l)}<button class="link" data-open="${esc(l.id)}">Read more</button>${stick('saved', l)}</div>
  </li>`;
const stick = (s, l) => `<button class="stick" data-act="${s}" data-for="${esc(l.id)}" aria-label="${s === 'saved' ? 'Save' : 'Pass on'} ${esc(l.title)}"><i class="${LOOK[s]}"></i>${s === 'saved' ? 'Save' : 'Pass'}</button>`;
const LOOK = { saved: 'love', passed: 'cross', sent: 'sent-plane' }; // the sticker for each choice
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
  if (!want.length) { ul.innerHTML = board(q); $('#picks .key')?.remove(); }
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
const sticker = (s, slap) => `<i class="stuck ${LOOK[s]} ${slap ? 'slap' : ''}"></i>`;
async function act(id, s) {
  const el = $(`.notice[data-id="${id}"]`);
  if (!el || el.inert) return;
  el.inert = true; decide(id, s);
  if (!calm.matches) { // the sticker goes on, then a copy leaves so the board can close up at the same moment
    el.insertAdjacentHTML('beforeend', sticker(s, true));
    await wait(430);
    const r = el.getBoundingClientRect(), ghost = el.cloneNode(true);
    ghost.removeAttribute('data-id'); Object.assign(ghost.style, { position: 'absolute', left: `${r.left}px`, top: `${r.top}px`, width: `${el.offsetWidth}px`, height: `${el.offsetHeight}px`, margin: 0, gridTemplateRows: 'auto 1fr auto' });
    $('.slap', ghost).classList.remove('slap'); $('.blooming', ghost)?.classList.remove('blooming');
    $('#bits').append(ghost);
    let go;
    if (s === 'saved') { // folded away into the Saved tab
      const t = $('.tabs a[data-tab=saved]').getBoundingClientRect();
      go = ghost.animate([{ transform: 'none' }, { transform: 'translateY(-12px) scale(1.02) rotate(1.500deg)', offset: .22, easing: 'cubic-bezier(.55,0,.35,1)' }, { opacity: 1, offset: .88 }, { transform: `translate(${t.left + t.width / 2 - r.left - r.width / 2}px, ${t.top + t.height / 2 - r.top - r.height / 2}px) rotate(9deg) scale(.05)`, opacity: 0 }], { duration: 720, fill: 'forwards' });
    } else { // the tape gives at one corner, and it drops
      ghost.style.transformOrigin = '18% 0';
      go = ghost.animate([{ transform: 'none' }, { transform: 'rotate(7deg)', offset: .3, easing: 'cubic-bezier(.45,0,.85,.55)' }, { opacity: 1, offset: .8 }, { transform: `translate(-60px, ${innerHeight - r.top + 80}px) rotate(24deg)`, opacity: .6 }], { duration: 700, fill: 'forwards' });
    }
    go.finished.then(() => { ghost.remove(); if (s === 'saved') bump($('.tabs a[data-tab=saved]'), 'bump'); });
  }
  if (tab !== 'roles') return;
  repin(); relist(); $('#more').innerHTML = more();
  toast(s === 'saved' ? 'Saved' : 'Passed', 'Undo', () => { decide(id, null); if (tab === 'roles') { repin(); relist(); $('#more').innerHTML = more(); } else show(tab, false); });
}

/* ---------- Sent: folded into a plane, and away ---------- */
function flyOff(x, y, host = $('#bits')) {
  if (calm.matches) return;
  host.insertAdjacentHTML('beforeend', '<i class="sent-plane flying"></i>');
  const el = host.lastElementChild, at = (dx, dy, turn, k = 1) => ({ transform: `translate(${x - 46 + dx}px, ${y - 38 + dy}px) rotate(${turn}deg) scale(${k})` });
  el.animate([{ ...at(0, 0, 0, .2), opacity: 0 }, { ...at(0, -8, -6, 1.1), opacity: 1, offset: .16 }, { ...at(-46, 10, 2), offset: .34, easing: 'cubic-bezier(.5,0,.8,.6)' }, { ...at(innerWidth - x + 120, -y * .8 - 60, -14, .9), opacity: 1 }], { duration: 1500, easing: 'ease-in-out', fill: 'both' }).finished.then(() => el.remove());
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

/* ---------- The deck: open any role and go through the rest like cards ---------- */
const deck = $('#deck'), rail = $('#rail');
let hand = [], at = 0, busy = false, agentsOnly = false; // the ids being gone through, and which one is on top
const cards = new Map(); // position -> element; only the card on top and two either side exist

const fold = (title, body) => `<details class="drawer"><summary>${title}</summary><div>${body}</div></details>`;
function card(l) {
  const dates = [['Auditions', l.auditions], [l.kind === 'agent' ? '' : 'Work dates', l.shoots], ['Languages', l.languages]].filter(([k, v]) => k && v);
  const [first, ...rest] = l.cautions ?? [];
  return `<div class="scroll" tabindex="-1">
    <div class="top"><div>${kind(l)}<h2 id="card-${esc(l.id)}">${esc(l.title)}</h2><p class="byline">${esc(l.company)}</p></div>${l.kind === 'agent' ? '' : when(l)}</div>
    <div class="face">${bloom(l)}<p class="hand">${but(l) || 'all six match!'}</p>
      <dl class="facts">${l.facts.map((p) => `<div><i class="petal ${p.state}">${p.state === 'no' ? '' : glyph(p.key)}</i><dt>${esc(p.label)}<span class="sr"> (${SAYS[p.state]})</span></dt><dd>${esc(p.text)}</dd></div>`).join('')}</dl></div>
    <div class="text">
      <p class="sum">${esc(l.summary)}</p>
      <div class="apply">${apply(l)}</div>
      ${first ? `<div class="first"><h3>Check first</h3><ul><li>${esc(first)}</li></ul>${rest.length ? `<details><summary>${rest.length} more to check</summary><ul>${rest.map((c) => `<li>${esc(c)}</li>`).join('')}</ul></details>` : ''}</div>` : ''}
      ${fold('Why it fits', `<p>${esc(l.why)}</p>`)}
      ${fold('How to apply', `<p>${esc(l.apply.how)}</p>${l.deadline ? `<button class="link" data-ics="${esc(l.id)}">Add the deadline to your calendar</button>` : ''}<p class="fine">Leave your home address, phone number and SIN out of any application. Found on ${esc(l.source)}, last checked ${day(l.checked)}.</p>`)}
      ${dates.length ? fold('Dates and details', `<dl class="plain">${dates.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>`) : ''}
      ${l.pitch ? fold('A note you can send', `<p class="note">${esc(l.pitch)}</p><button class="link" data-copy>Copy note</button>`) : ''}
    </div>
  </div>`;
}
// Once it's saved, the next step appears beside the listing: mark it as sent.
const apply = (l) => { const s = status(l); return `<a class="btn main" href="${esc(l.apply.url)}" target="_blank" rel="noopener noreferrer">${l.kind === 'agent' ? 'Open agency page' : 'Open listing'}</a>${s === 'saved' ? `<button class="btn" data-step="sent" data-for="${esc(l.id)}"><i class="sent-plane"></i>Mark as sent</button>` : s === 'sent' ? `<button class="btn" data-step="saved" data-for="${esc(l.id)}">Not sent yet</button>` : ''}`; };
function endCard() {
  const n = open.filter((l) => status(l) === 'saved').length;
  return `<i class="love"></i><h2>That’s all of them</h2><p>${n ? `You have ${count(n, 'application')} ready to send.` : 'Nothing saved yet. You can go back through them any time.'}</p><div class="acts">${n && tab !== 'saved' ? '<button class="btn main" data-leave="saved">Go to saved</button>' : ''}<button class="btn" data-close>Back to the page</button></div>`;
}
const top = () => byId(hand[at]); // undefined on the end card

function make(i) {
  const l = byId(hand[i]), el = document.createElement('article');
  el.className = l ? `card paper ${stock(l)}` : 'card paper end';
  el.innerHTML = l ? card(l) : endCard();
  if (l) { el.setAttribute('aria-labelledby', `card-${l.id}`); dress(el, l); }
  return el;
}
/** Puts the sticker for the current choice on a card, or takes it off. */
function dress(el, l, slap) {
  const s = status(l) ?? '';
  if ((el.dataset.status ?? '') !== s) {
    el.dataset.status = s; $('.stuck', el)?.remove();
    if (s) el.insertAdjacentHTML('beforeend', sticker(s, slap));
  }
  $('.apply', el).innerHTML = apply(l);
}
const lay = (el, o) => { el.style.setProperty('--o', o); el.style.setProperty('--a', Math.min(1, Math.abs(o))); };

/** Lays out the cards around the one on top. */
function deal() {
  for (let i = at - 2; i <= at + 2; i++) if (i >= 0 && i <= hand.length && !cards.has(i)) { const el = make(i); cards.set(i, el); lay(el, i - at); rail.append(el); }
  for (const [i, el] of cards) {
    if (Math.abs(i - at) > 2) { el.remove(); cards.delete(i); continue; }
    el.inert = i !== at; el.style.zIndex = 5 - Math.abs(i - at); lay(el, i - at);
  }
  const l = top();
  $('#count').innerHTML = l ? `${at + 1} of ${hand.length}<span class="sr">, ${esc(l.title)}</span>` : '';
  $('.prev', deck).disabled = at === 0; $('.next', deck).disabled = !l;
  buttons();
}
function buttons() {
  const l = top(), s = l && status(l);
  for (const b of $$('[data-choose]', deck)) {
    const mine = b.dataset.choose, on = s === mine;
    b.hidden = agentsOnly && mine === 'passed'; b.style.visibility = !l || s === 'sent' ? 'hidden' : '';
    b.setAttribute('aria-pressed', on);
    $('span', b).textContent = mine === 'saved' ? (on ? 'Saved' : 'Save') : on ? 'Passed' : 'Pass';
  }
}
function go(to) {
  to = Math.max(0, Math.min(hand.length, to));
  if (to === at) return deal();
  at = to;
  if (at === hand.length && cards.has(at)) $('.end', rail).innerHTML = endCard(); // the count may have changed since it was made
  deal();
  const f = document.activeElement;
  if (!f || f === document.body || rail.contains(f) || f.disabled) (($('.scroll', cards.get(at)) ?? $('.btn', cards.get(at)))).focus({ preventScroll: true });
}
/** Save or pass: the sticker goes on, then the next card comes up. Pressing it again takes the sticker off. */
async function choose(s) {
  const l = top();
  if (!l || busy) return;
  const off = status(l) === s;
  decide(l.id, off ? null : s); dress(cards.get(at), l, true); buttons();
  if (off) return;
  busy = true; await wait(calm.matches ? 150 : 560); busy = false;
  if (deck.open && top() === l) go(at + 1);
}

function openDeck(id, from) {
  const near = from?.closest('ul');
  hand = near?.id === 'board' ? queue().map((l) => l.id) : [...near?.children ?? []].map((e) => e.dataset.id).filter(Boolean);
  if (!hand.includes(id)) hand = [id];
  at = hand.indexOf(id); agentsOnly = byId(id).kind === 'agent';
  rail.replaceChildren(); cards.clear(); deal();
  deck.showModal(); $('.scroll', cards.get(at)).focus({ preventScroll: true });
  history.pushState({ deck: 1 }, ''); // so the phone's back gesture puts the cards away instead of leaving the site
  if (calm.matches || !from) return;
  const el = cards.get(at), a = from.getBoundingClientRect(), b = el.getBoundingClientRect(), k = Math.min(1, a.width / b.width);
  el.animate([{ transform: `translate(${a.left + a.width / 2 - b.left - b.width / 2}px, ${a.top + Math.min(a.height, b.height * k) / 2 - b.top - b.height / 2}px) scale(${k})`, opacity: .2 }, { opacity: 1, offset: .35 }, { transform: 'none' }], { duration: 560, easing: SETTLE });
  $('.face', el).classList.add('blooming');
  for (const [i, c] of cards) if (i !== at) c.animate([{ opacity: 0, translate: `calc(-50% + ${(i - at) * 160}px) calc(-50% + 4px)` }, { opacity: 1 }], { duration: 620, delay: 120, easing: SETTLE, fill: 'backwards' });
}
async function closeDeck(gone) {
  if (!deck.open || deck.classList.contains('shut')) return;
  deck.classList.add('shut');
  const id = hand[Math.min(at, hand.length - 1)], el = cards.get(at);
  show(tab, false); // the page underneath catches up with what was decided
  const home = $(`.notice[data-id="${id}"]`) ?? $(`.row[data-id="${id}"]`);
  home?.scrollIntoView({ block: 'nearest', behavior: 'instant' });
  if (!calm.matches) {
    deck.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
    el.animate([{ transform: 'none' }, { transform: 'translateY(40px) scale(.94)' }], { duration: 260, easing: 'ease-in', fill: 'forwards' });
    await wait(250);
  }
  deck.close(); deck.classList.remove('shut'); for (const a of deck.getAnimations()) a.cancel();
  $('[data-open]', home ?? $('#view'))?.focus({ preventScroll: true });
  if (!gone && history.state?.deck) await Promise.race([new Promise((r) => { addEventListener('popstate', r, { once: true }); history.back(); }), wait(400)]);
}
if (history.state?.deck) history.replaceState(null, ''); // left over from a reload
addEventListener('popstate', () => closeDeck(true));
deck.addEventListener('cancel', (e) => { e.preventDefault(); closeDeck(); });
document.addEventListener('keydown', (e) => {
  if (!deck.open || e.altKey || e.ctrlKey || e.metaKey) return;
  const by = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (by) { e.preventDefault(); if (!busy) go(at + by); }
});

// Swiping: the cards follow the finger, then carry on or fall back.
let drag = null, dragged = false;
const step = () => rail.firstElementChild.offsetWidth + 34;
rail.addEventListener('pointerdown', (e) => {
  dragged = false;
  if (busy || !e.isPrimary || e.button || e.target.closest('a, button, summary, .note')) return;
  drag = { x: e.clientX, y: e.clientY, t: e.timeStamp, id: e.pointerId, on: false };
});
rail.addEventListener('pointermove', (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const dx = e.clientX - drag.x;
  if (!drag.on) {
    if (Math.abs(e.clientY - drag.y) > 10 && Math.abs(e.clientY - drag.y) > Math.abs(dx)) { drag = null; return; }
    if (Math.abs(dx) < 9) return;
    drag.on = dragged = true; rail.setPointerCapture(e.pointerId); rail.classList.add('held'); getSelection()?.removeAllRanges();
  }
  const past = (dx > 0 && at === 0) || (dx < 0 && at === hand.length), o = dx / step() * (past ? .25 : 1);
  for (const [i, el] of cards) lay(el, i - at + o);
});
const drop = (e) => {
  if (!drag || e.pointerId !== drag.id) return;
  const { x, t, on } = drag, dx = e.clientX - x, fast = Math.abs(dx) / Math.max(1, e.timeStamp - t) > .45;
  drag = null;
  if (!on) return;
  rail.classList.remove('held');
  go(e.type === 'pointerup' && (Math.abs(dx) > step() * .22 || (fast && Math.abs(dx) > 30)) ? at - Math.sign(dx) : at);
};
for (const t of ['pointerup', 'pointercancel']) rail.addEventListener(t, drop);
rail.addEventListener('dragstart', (e) => e.preventDefault());
rail.addEventListener('click', (e) => { // the neighbours can't be reached directly, so a click beside the top card brings the next one in
  if (dragged) { e.preventDefault(); e.stopPropagation(); dragged = false; return; }
  if (e.target === rail && !busy) go(at + (e.clientX > innerWidth / 2 ? 1 : -1));
}, true);
let slid = 0, rested = 0; // two fingers sideways on a trackpad
deck.addEventListener('wheel', (e) => {
  if (Math.abs(e.deltaX) <= Math.abs(e.deltaY)) return;
  e.preventDefault();
  if (e.timeStamp - rested > 180) slid = 0; // a new swipe, not the tail of the last one
  rested = e.timeStamp;
  if (slid === null || busy) return;
  slid += e.deltaX;
  if (Math.abs(slid) > 70) { go(at + Math.sign(slid)); slid = null; }
}, { passive: false });

async function shut(d) {
  if (d === deck) return closeDeck();
  if (!d.open || d.classList.contains('shut')) return;
  if (!calm.matches) { d.classList.add('shut'); await wait(230); }
  d.close(); d.classList.remove('shut');
}
$('#settings').addEventListener('cancel', (e) => { e.preventDefault(); shut(e.currentTarget); });
$('#settings').addEventListener('click', (e) => { if (e.target === e.currentTarget) shut(e.currentTarget); });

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
  if (!bundle) return;
  const b = e.target.closest('button'), on = e.target.closest('.notice, .feed .row');
  if (!b) { if (on && !e.target.closest('a')) openDeck(on.dataset.id, on); return; } // the whole notice opens, not just its title
  const d = b.dataset;
  if (d.act) act(d.for, d.act);
  else if (d.open) openDeck(d.open, b.closest('.row, .notice'));
  else if (d.go) { if (!busy) go(at + +d.go); }
  else if (d.choose) choose(d.choose);
  else if (d.leave) closeDeck().then(() => { location.hash = d.leave; });
  else if (d.save) {
    const l = byId(d.save), was = kept(l);
    decide(l.id, was ? null : 'saved'); if (tab === 'roles') repin(b);
    b.setAttribute('aria-pressed', !was); bump(b, 'pop');
    if (!was) bump($('.tabs a[data-tab=saved]'), 'bump');
  } else if ('set' in d) {
    const prev = status(byId(d.for)), r = b.getBoundingClientRect();
    const go = () => { show(tab, false); $(`[data-for="${d.for}"]`)?.focus({ preventScroll: true }); toast(d.set === 'sent' ? 'Sent. Good luck!' : d.set ? 'Back on the list' : prev === 'saved' ? 'Removed' : 'Back in review', 'Undo', () => { decide(d.for, prev); show(tab, false); }); };
    decide(d.for, d.set || null);
    if (d.set === 'sent') { b.setAttribute('aria-checked', 'true'); flyOff(r.left + 16, r.top + 16); setTimeout(go, calm.matches ? 0 : 420); } else go();
  } else if (d.step) {
    const l = byId(d.for), r = b.getBoundingClientRect();
    decide(l.id, d.step); dress(cards.get(at), l, true); buttons(); $('[data-step]', cards.get(at))?.focus({ preventScroll: true });
    if (d.step === 'sent') flyOff(r.left + 40, r.top + 10, deck);
  } else if ('close' in d) shut(b.closest('dialog'));
  else if ('copy' in d) copy(b.previousElementSibling.textContent.trim(), flash(b, 'Copy note'));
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

Promise.race([Promise.all($$('.abc img').map((i) => i.decode().catch(() => {}))), wait(4000)]).then(() => $('.abc').classList.add('ready'));

try {
  vaultFile = await loadVault();
  const found = await recall();
  if (!bundle && !lock.classList.contains('trying') && found && found.salt === vaultFile.salt) await enter(found.key, true).catch(() => forget());
} catch { if (!vaultFile) msg(OFFLINE); }
if (!bundle && document.activeElement !== pass && matchMedia('(hover: hover)').matches) pass.focus();
