// The culling engine. Pure functions, no DOM: the site and the tools both run this file.
//
// Claude does the research and records plain facts about each listing. Everything
// judgemental (does it fit, is it still open, should it be hidden) is decided here,
// in the browser, against the actor's own rules.

const DAY = 86400000;

/** Today as YYYY-MM-DD in local time. */
export function today(d = new Date()) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
}

const noon = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d, 12); };

/** Whole days from `now` until `date`; negative once it has passed. */
export function daysUntil(date, now = today()) {
  return date ? Math.round((noon(date) - noon(now)) / DAY) : null;
}

const NEAR = { local: 3, ontario: 2, canada: 1, remote: 3, abroad: 0 };

/** An age limit that isn't stated is open, so it never rules anyone out. */
const overlaps = (a, r) => (a.min ?? 0) <= r.playsMax && (a.max ?? Infinity) >= r.playsMin;

/**
 * Hard rules. The first one that fails is the reason shown to the actor.
 * Returns null when the listing survives.
 */
export function cull(l, profile, prefs, now = today()) {
  const r = profile.rules;
  const left = daysUntil(l.deadline, now);
  if (left !== null && left < 0) return 'Closed';
  const f = l.flags || [];
  if (f.includes('adult')) return 'Explicit content';
  if (f.includes('intimate')) return 'Needs an intimacy coordinator';
  if (f.includes('social')) return 'Social media work';
  if (f.includes('vague')) return 'Too little information';
  if (f.includes('suspicious')) return 'Looks suspicious';
  if (l.fees?.kind === 'audition') return 'Charges a fee to audition';
  if (l.union === 'union') return 'Union only';
  if (l.gender && !['any', r.gender].includes(l.gender)) return 'Casting a different gender';
  if (l.ethnicity && !['open', r.ethnicity].includes(l.ethnicity)) return 'Casting a different background';
  if (l.age?.performerMin > profile.age) return `Performers must be ${l.age.performerMin} or older`;
  if (l.age && !overlaps(l.age, r)) return 'Outside your playing age';
  if (l.region === 'abroad' && l.travelPaid !== true) return 'Abroad, travel not covered';
  if (l.kind === 'role' && l.pay?.status === 'unpaid') {
    const near = l.nearby && l.type === 'student' && r.nearbyStudentFilms; // the actor's own exception
    if (!near && !['local', 'ontario', 'remote'].includes(l.region)) return 'Unpaid and outside Ontario';
    if (!prefs.unpaid) return 'Unpaid, hidden by your settings';
  }
  if (l.type === 'theatre' && !prefs.stage) return 'Stage work, hidden by your settings';
  if (l.type === 'program' && !prefs.programs) return 'Programs, hidden by your settings';
  if (l.union === 'unknown' && l.kind === 'role' && !prefs.unstatedUnion) return 'Union status not stated';
  return null;
}

/**
 * The six facts that decide a fit. Each is 'yes', 'ask' (not stated, worth asking) or 'no'.
 * They're shown in this order.
 */
export function facts(l, profile) {
  const r = profile.rules;
  const agent = l.kind === 'agent';
  const out = [];

  const a = l.age;
  out.push(!a || a.min == null
    ? { key: 'age', label: 'Age', state: 'ask', text: a?.text || 'Not stated' }
    : { key: 'age', label: 'Age', state: overlaps(a, r) ? 'yes' : 'no', text: a.text || (a.max == null ? `${a.min} and up` : `${a.min} to ${a.max}`) });

  out.push({
    key: 'place', label: 'Where',
    // An agency elsewhere has to say it takes talent from here; a role far away with weekly rehearsals is a real cost.
    state: (agent ? l.region === 'local' || l.reach : !l.commute && (l.region !== 'canada' || l.travelPaid)) ? 'yes' : 'ask',
    text: l.place,
  });

  if (agent) {
    out.push({ key: 'pay', label: 'Fees', state: l.fees?.kind === 'none' ? 'yes' : l.fees?.kind === 'optional' ? 'yes' : 'ask', text: l.fees?.text || 'Not stated, ask before signing' });
  } else {
    const fee = l.fees && !['none', 'unknown'].includes(l.fees.kind) ? l.fees.text : '';
    const state = fee ? 'ask' : { paid: 'yes', unpaid: 'ask', unknown: 'ask' }[l.pay?.status] || 'ask';
    const base = l.pay?.text || { paid: 'Paid', unpaid: 'Unpaid', unknown: 'Pay not stated' }[l.pay?.status] || 'Pay not stated';
    out.push({ key: 'pay', label: 'Pay', state, text: fee ? `${base}. ${fee}` : base });
  }

  const u = { non: ['yes', 'Non-union'], both: ['yes', 'Union and non-union'], none: ['yes', 'No union involved'], unknown: ['ask', 'Not stated'], union: ['no', 'Union only'] }[l.union] || ['ask', 'Not stated'];
  out.push({ key: 'union', label: 'Union', state: u[0], text: l.unionText || u[1] });

  const themes = (l.themes || []).filter((t) => r.themes.includes(t));
  out.push({ key: 'part', label: agent ? 'Works in' : 'Part', state: themes.length || (agent && l.part) ? 'yes' : 'ask', text: l.part || 'Several parts' });

  const skills = (l.skills || []).filter((s) => profile.skills.includes(s));
  const missing = (l.requires || []).filter((s) => !profile.skills.includes(s));
  out.push({
    key: 'skills', label: 'You bring', state: missing.length ? 'no' : skills.length ? 'yes' : 'ask',
    text: l.skillsText || (skills.length ? sentence(skills) : 'Nothing special asked for'),
  });
  return out;
}

const sentence = (list) => {
  const s = list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list.at(-1)}` : list[0];
  return s[0].toUpperCase() + s.slice(1);
};

/** Around 0 to 110. Used for ordering only; the actor sees the facts, not a number. */
export function score(l, ps, profile, now = today()) {
  const weight = { age: 22, place: 18, pay: 14, union: 12, part: 20, skills: 14 };
  let s = 0;
  for (const p of ps) s += weight[p.key] * { yes: 1, ask: 0.45, no: 0 }[p.state];
  s += (NEAR[l.region] ?? 0) * 1.5;
  if (['film', 'tv', 'commercial', 'student'].includes(l.type)) s += 12; // screen work is the goal, so it comes up first
  if (l.type === 'program') s -= 10; // training is worth knowing about, but it isn't a part
  if (l.commute) s -= 14;
  if (ps.some((p) => p.key === 'skills' && p.state === 'no')) s -= 4;
  s += { high: 4, medium: 0, low: -8 }[l.confidence] ?? 0;
  s -= Math.min(6, (l.cautions || []).length * 2);
  const left = daysUntil(l.deadline, now);
  if (left !== null && left <= 2) s -= 4; // little time to prepare
  return Math.max(0, Math.round(s));
}

/** Runs everything and returns { open, culled }, best fit first. */
export function review(listings, profile, prefs, now = today()) {
  const open = [], culled = [];
  for (const l of listings) {
    const reason = cull(l, profile, prefs, now);
    const ps = facts(l, profile);
    const item = { ...l, facts: ps, matched: ps.filter((p) => p.state === 'yes').length, score: score(l, ps, profile, now), left: daysUntil(l.deadline, now) };
    if (reason) culled.push({ ...item, reason }); else open.push(item);
  }
  open.sort((a, b) => b.score - a.score || (a.left ?? 999) - (b.left ?? 999));
  return { open, culled };
}

export const defaultPrefs = { unpaid: true, stage: true, programs: true, unstatedUnion: true };
