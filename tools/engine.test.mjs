// node --test "tools/*.test.mjs"
import test from 'node:test';
import assert from 'node:assert/strict';
import { cull, facts, review, daysUntil, defaultPrefs, score } from '../docs/engine.js';

const NOW = '2027-01-10';
// A made-up actor. Never copy the real profile here: this file is public.
const profile = { age: 15, skills: ['dance', 'juggling'], rules: { gender: 'g1', ethnicity: 'e1', playsMin: 13, playsMax: 19, themes: ['best friend', 'teen'] } };
const base = { id: 'a', kind: 'role', type: 'film', title: 'T', place: 'Home', region: 'local', age: { min: 14, max: 18 }, gender: 'g1', ethnicity: 'open', union: 'non', pay: { status: 'paid' }, fees: { kind: 'none' }, themes: ['teen'], skills: ['dance'], deadline: '2027-01-20' };
const why = (o, prefs = {}) => cull({ ...base, ...o }, profile, { ...defaultPrefs, ...prefs }, NOW);

test('a good match survives', () => assert.equal(why({}), null));
test('closing today is still open, yesterday is not', () => {
  assert.equal(why({ deadline: NOW }), null);
  assert.equal(why({ deadline: '2027-01-09' }), 'Closed');
  assert.equal(why({ deadline: null }), null);
});
test('days are whole across a daylight-saving change', () => assert.equal(daysUntil('2027-03-15', '2027-03-13'), 2));
test('hard rules', () => {
  assert.equal(why({ union: 'union' }), 'Union only');
  assert.equal(why({ fees: { kind: 'audition' } }), 'Charges a fee to audition');
  assert.equal(why({ gender: 'g2' }), 'Casting a different gender');
  assert.equal(why({ gender: 'any' }), null);
  assert.equal(why({ ethnicity: 'e2' }), 'Casting a different background');
  for (const [flag, reason] of [['adult', 'Explicit content'], ['intimate', 'Needs an intimacy coordinator'], ['social', 'Social media work'], ['vague', 'Too little information'], ['suspicious', 'Looks suspicious']]) assert.equal(why({ flags: [flag] }), reason);
});
test('age: characters 13 to 19 fit, adults-only performers do not', () => {
  assert.equal(why({ age: { min: 19, max: 25 } }), null);
  assert.equal(why({ age: { min: 20, max: 30 } }), 'Outside your playing age');
  assert.equal(why({ age: { min: 6, max: 12 } }), 'Outside your playing age');
  assert.equal(why({ age: { min: 16, max: 22, performerMin: 18 } }), 'Performers must be 18 or older');
  assert.equal(why({ age: null }), null);
});
test('an age limit that is not stated never rules anyone out', () => {
  const state = (age) => facts({ ...base, age }, profile)[0].state;
  assert.equal(why({ age: { min: null, max: null, text: 'Not stated' } }), null);
  assert.equal(why({ age: { min: 16, max: null } }), null);
  assert.equal(why({ age: { min: 20, max: null } }), 'Outside your playing age');
  assert.equal(why({ age: { min: null, max: 12 } }), 'Outside your playing age');
  assert.equal(state({ min: 16, max: null }), 'yes');
  assert.equal(state({ min: null, max: null }), 'ask');
});
test('unpaid work only in Ontario; abroad only when travel is covered', () => {
  const unpaid = { pay: { status: 'unpaid' } };
  assert.equal(why({ ...unpaid, region: 'ontario' }), null);
  assert.equal(why({ ...unpaid, region: 'canada' }), 'Unpaid and outside Ontario');
  assert.equal(why({ ...unpaid }, { unpaid: false }), 'Unpaid, hidden by your settings');
  const film = { ...base, ...unpaid, region: 'canada', type: 'student', nearby: true };
  const allowed = { ...profile, rules: { ...profile.rules, nearbyStudentFilms: true } };
  assert.equal(cull(film, profile, defaultPrefs, NOW), 'Unpaid and outside Ontario');
  assert.equal(cull(film, allowed, defaultPrefs, NOW), null);
  assert.equal(cull({ ...film, nearby: false }, allowed, defaultPrefs, NOW), 'Unpaid and outside Ontario');
  assert.equal(cull({ ...film, type: 'theatre' }, allowed, defaultPrefs, NOW), 'Unpaid and outside Ontario');
  assert.equal(why({ region: 'abroad' }), 'Abroad, travel not covered');
  assert.equal(why({ region: 'abroad', travelPaid: true }), null);
});
test('six facts, and unknowns ask instead of passing', () => {
  const ps = facts({ ...base, age: null, union: 'unknown', pay: { status: 'unknown' } }, profile);
  assert.equal(ps.length, 6);
  assert.deepEqual(ps.map((p) => p.state), ['ask', 'yes', 'ask', 'ask', 'yes', 'yes']);
});
test('weekly rehearsals far away are flagged and sort lower', () => {
  const far = { ...base, region: 'ontario', commute: true };
  assert.equal(facts(far, profile)[1].state, 'ask');
  assert.ok(score(far, facts(far, profile), profile, NOW) < score(base, facts(base, profile), profile, NOW) - 14);
});
test('an agency elsewhere must say it takes talent from here', () => {
  const agent = { ...base, kind: 'agent', type: 'agency', region: 'ontario' };
  assert.equal(facts(agent, profile)[1].state, 'ask');
  assert.equal(facts({ ...agent, reach: true }, profile)[1].state, 'yes');
});
test('a required skill the actor does not list is a miss, not a question', () => {
  assert.equal(facts({ ...base, requires: ['volleyball'] }, profile)[5].state, 'no');
  assert.equal(facts({ ...base, requires: ['dance'] }, profile)[5].state, 'yes');
});
test('better matches sort first', () => {
  const { open } = review([{ ...base, id: 'weak', union: 'unknown', themes: [], skills: [] }, { ...base, id: 'strong' }], profile, defaultPrefs, NOW);
  assert.deepEqual(open.map((l) => l.id), ['strong', 'weak']);
  // No ceiling: two strong matches must not tie just because both are near the top.
  const rate = (l) => score(l, facts(l, profile), profile, NOW);
  assert.ok(rate({ ...base, confidence: 'high' }) > rate(base));
  assert.ok(rate(base) > rate({ ...base, type: 'theatre' }));
});
