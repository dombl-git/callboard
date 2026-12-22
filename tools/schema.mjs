// What a listing must contain before it can be published. Facts only: scoring happens in docs/engine.js.
export const TYPES = ['film', 'tv', 'commercial', 'student', 'theatre', 'dance', 'voice', 'background', 'program', 'agency'];
export const REGIONS = ['local', 'ontario', 'canada', 'remote', 'abroad'];
const UNION = ['non', 'both', 'none', 'unknown', 'union'];
const FEES = ['none', 'optional', 'membership', 'tuition', 'audition', 'unknown'];
const FLAGS = ['adult', 'intimate', 'social', 'vague', 'suspicious'];
const date = (s) => /^\d{4}-\d\d-\d\d$/.test(s) && !Number.isNaN(Date.parse(s));

export function validate({ profile, listings, runs, rejected, decisions, watch, sources }) {
  const out = [];
  const bad = (l, m) => out.push(`${l.id || l.title || '?'}: ${m}`);
  if (!profile?.rules || !Array.isArray(profile.skills)) out.push('profile.json needs rules and skills');
  if (!Array.isArray(runs) || !runs.length || !runs.every((r) => date(r.date))) out.push('runs.json needs at least one dated run');
  if (!Array.isArray(rejected)) out.push('rejected.json must be a list');
  if (!Array.isArray(watch) || !watch.every((w) => w.title && w.detail && w.when && /^https:/.test(w.url || ''))) out.push('watch.json entries need title, detail, when and url');
  if (typeof decisions !== 'object') out.push('decisions.json must be an object');
  if (typeof sources !== 'string') out.push('sources.md is missing');
  const ids = new Set();
  for (const l of listings) {
    if (!/^[a-z0-9-]+$/.test(l.id || '')) bad(l, 'id must be lower-case words joined by hyphens');
    if (ids.has(l.id)) bad(l, 'duplicate id'); ids.add(l.id);
    for (const k of ['title', 'part', 'company', 'place', 'summary', 'why', 'source']) if (!l[k]) bad(l, `${k} is required`);
    if (!['role', 'agent'].includes(l.kind)) bad(l, 'kind must be role or agent');
    if (!TYPES.includes(l.type)) bad(l, `type must be one of ${TYPES}`);
    if (!REGIONS.includes(l.region)) bad(l, `region must be one of ${REGIONS}`);
    if (!UNION.includes(l.union)) bad(l, `union must be one of ${UNION}`);
    if (l.fees && !FEES.includes(l.fees.kind)) bad(l, `fees.kind must be one of ${FEES}`);
    if (l.kind === 'role' && !['paid', 'unpaid', 'unknown'].includes(l.pay?.status)) bad(l, 'pay.status must be paid, unpaid or unknown');
    for (const f of l.flags || []) if (!FLAGS.includes(f)) bad(l, `unknown flag ${f}`);
    for (const k of ['deadline', 'posted']) if (l[k] && !date(l[k])) bad(l, `${k} must be YYYY-MM-DD`);
    for (const k of ['found', 'checked']) if (!date(l[k] || '')) bad(l, `${k} date is required`);
    if (!/^https:\/\//.test(l.apply?.url || '')) bad(l, 'apply.url must be an https link to the listing itself');
    if (!l.apply?.how) bad(l, 'apply.how is required');
    if (!l.evidence) bad(l, 'evidence is required: quote the line that shows it is open');
  }
  return out;
}
